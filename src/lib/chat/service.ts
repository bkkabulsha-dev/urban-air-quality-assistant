/**
 * Chat answers: one AI call, checked with Zod and the number guardrail,
 * one retry with feedback, then a friendly fallback message.
 */
import { allowedNumbers, placeNames, type AdviceFacts } from "../advice/facts";
import { ungroundedNumbersIn } from "../advice/guard";
import { LlmError, type LlmClient } from "../llm";
import type { HouseholdProfile } from "../profile/schema";
import { chatSystemPrompt } from "./prompt";
import { chatReplySchema, type ChatAnswer, type ChatTurn } from "./schema";

export const CHAT_FALLBACKS = {
  busy: "I'm a bit busy right now. Please try again in a minute. Meanwhile, the advice cards above use the same live reading.",
  "not-configured":
    "The chat assistant is not set up yet. The advice cards above use the same live reading.",
  invalid:
    "Sorry, I couldn't give a reliable answer to that. Please try asking in a different way.",
  unavailable:
    "Sorry, I couldn't reach the AI assistant just now. Please try again in a minute.",
} as const;

export async function answerQuestion(
  facts: AdviceFacts,
  profile: HouseholdProfile,
  messages: ChatTurn[],
  llm: LlmClient,
): Promise<ChatAnswer> {
  const system = chatSystemPrompt(facts, profile);
  const allowed = allowedNumbers(facts);
  const fallback = (reason: keyof typeof CHAT_FALLBACKS): ChatAnswer => ({
    source: "fallback",
    reason,
    answer: CHAT_FALLBACKS[reason],
  });

  const ask = async (sys: string): Promise<string> => {
    const { answer } = await llm.generate({
      system: sys,
      prompt: messages, // the user's words, kept apart from `system`
      schema: chatReplySchema,
      temperature: 0.3,
      maxOutputTokens: 2048,
    });
    const bad = ungroundedNumbersIn(answer, allowed, placeNames(facts));
    if (bad.length > 0) {
      throw new LlmError(
        "bad-response",
        `It stated air-quality numbers that are not in the live data: ${bad.join(", ")}`,
      );
    }
    return answer;
  };

  let first: LlmError;
  try {
    return { source: "ai", answer: await ask(system) };
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    first = error;
  }
  console.warn(`[chat] attempt 1 failed (${first.kind}): ${first.message}`);
  if (first.kind === "rate-limited") return fallback("busy");
  if (first.kind === "not-configured") return fallback("not-configured");

  // One retry. This feedback is written by our code, not the user, so it
  // may go in the system instructions.
  const retrySystem =
    first.kind === "bad-response"
      ? `${system}\n\nYour previous answer was rejected: ${first.message}. Use only the allowed numbers, or describe the air in words.`
      : system;
  try {
    return { source: "ai", answer: await ask(retrySystem) };
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    console.warn(`[chat] attempt 2 failed (${error.kind}): ${error.message}`);
    if (error.kind === "rate-limited") return fallback("busy");
    if (error.kind === "not-configured") return fallback("not-configured");
    return fallback(error.kind === "bad-response" ? "invalid" : "unavailable");
  }
}
