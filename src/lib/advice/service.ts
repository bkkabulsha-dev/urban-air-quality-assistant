/**
 * Recommendation engine: one AI call, checked with Zod and the number
 * guardrail; one retry with feedback; then rules-based backup advice.
 */
import { LlmError, PROVIDER_NAMES, type LlmClient } from "../llm";
import type { HouseholdProfile } from "../profile/schema";
import { allowedNumbers, placeNames, type AdviceFacts } from "./facts";
import { findUngroundedNumbers } from "./guard";
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompt";
import { baselineVerdicts, rulesRecommendation, VERDICT_ADVICE } from "./rules";
import {
  recommendationSchema,
  stricterVerdict,
  type AdviceResult,
  type Recommendation,
  type VerdictItem,
} from "./schema";

/**
 * Safety net on the AI's verdicts: never looser than the NAQI baseline for
 * that group, no verdicts for groups the household does not have, and one
 * verdict for every group it does have.
 */
export function enforceVerdicts(
  rec: Recommendation,
  baseline: VerdictItem[],
): Recommendation {
  const minimum = new Map(baseline.map((b) => [b.group_type, b]));
  const seen = new Set<string>();
  const verdicts: VerdictItem[] = [];

  for (const v of rec.verdicts) {
    const base = minimum.get(v.group_type);
    if (!base) continue; // a group this household does not have
    seen.add(v.group_type);
    const verdict = stricterVerdict(v.verdict, base.verdict);
    verdicts.push(
      verdict === v.verdict
        ? v
        : { ...v, verdict, advice: VERDICT_ADVICE[verdict] },
    );
  }
  for (const base of baseline) {
    if (!seen.has(base.group_type)) verdicts.push(base);
  }
  return { ...rec, verdicts: verdicts.slice(0, 6) };
}

const FALLBACK_MESSAGES = {
  busy: "The AI assistant is busy right now, so here is basic advice based on today's reading. Try again shortly for personalised advice.",
  "not-configured":
    "The AI assistant is not set up yet, so here is basic advice based on today's reading.",
  invalid:
    "The AI assistant gave an answer we could not check, so here is basic advice based on today's reading.",
  unavailable:
    "The AI assistant could not be reached, so here is basic advice based on today's reading.",
} as const;

async function attempt(
  llm: LlmClient,
  prompt: string,
  allowed: Set<number>,
  places: string[],
): Promise<Recommendation> {
  const rec = await llm.generate({
    system: SYSTEM_PROMPT,
    prompt,
    schema: recommendationSchema,
    temperature: 0.4,
  });
  const bad = findUngroundedNumbers(rec, allowed, places);
  if (bad.length > 0) {
    throw new LlmError(
      "bad-response",
      `It stated air-quality numbers that are not in the facts: ${bad.join(", ")}`,
    );
  }
  return rec;
}

export async function getRecommendation(
  facts: AdviceFacts,
  profile: HouseholdProfile,
  llm: LlmClient,
): Promise<AdviceResult> {
  const prompt = buildUserPrompt(facts, profile);
  const allowed = allowedNumbers(facts);
  const places = placeNames(facts);
  const fallback = (reason: keyof typeof FALLBACK_MESSAGES): AdviceResult => ({
    source: "rules",
    reason,
    message: FALLBACK_MESSAGES[reason],
    recommendation: rulesRecommendation(facts, profile),
  });
  const baseline = baselineVerdicts(facts.aqi, profile);
  const ai = (recommendation: Recommendation): AdviceResult => ({
    source: "ai",
    provider: PROVIDER_NAMES[llm.provider],
    model: llm.model,
    recommendation: enforceVerdicts(recommendation, baseline),
  });

  try {
    return ai(await attempt(llm, prompt, allowed, places));
  } catch (first) {
    if (!(first instanceof LlmError)) throw first;
    // Safe to log: LlmError messages never contain keys or prompt text.
    console.warn(`[advice] attempt 1 failed (${first.kind}): ${first.message}`);
    if (first.kind === "rate-limited") return fallback("busy");
    if (first.kind === "not-configured") return fallback("not-configured");

    // One retry. For a bad reply, tell the model exactly what was wrong.
    const retryPrompt =
      first.kind === "bad-response"
        ? `${prompt}\n\nYour previous reply was rejected: ${first.message}. Follow every rule and the JSON format exactly.`
        : prompt;
    try {
      return ai(await attempt(llm, retryPrompt, allowed, places));
    } catch (second) {
      if (!(second instanceof LlmError)) throw second;
      console.warn(
        `[advice] attempt 2 failed (${second.kind}): ${second.message}; using rules`,
      );
      if (second.kind === "rate-limited") return fallback("busy");
      if (second.kind === "not-configured") return fallback("not-configured");
      return fallback(
        second.kind === "bad-response" ? "invalid" : "unavailable",
      );
    }
  }
}
