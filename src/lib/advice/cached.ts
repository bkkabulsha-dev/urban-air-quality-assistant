/**
 * One AI call per station reading + household + part of day, cached for
 * 15 minutes. Backup (rules) answers are cached for only ~30 seconds so the
 * AI is tried again soon. Server only: the AI key is read here.
 */
import "server-only";

import { cacheLife } from "next/cache";

import { createLlm } from "../llm";
import type { HouseholdProfile } from "../profile/schema";
import type { AdviceFacts } from "./facts";
import { rulesRecommendation } from "./rules";
import type { AdviceResult } from "./schema";
import { getRecommendation } from "./service";

export async function getCachedRecommendation(
  facts: AdviceFacts,
  profile: HouseholdProfile,
): Promise<AdviceResult> {
  "use cache: remote";
  let result: AdviceResult;
  try {
    result = await getRecommendation(facts, profile, createLlm());
  } catch {
    // Unexpected bug or bad config: never leave the user without advice.
    result = {
      source: "rules",
      reason: "unavailable",
      message:
        "The AI assistant could not be reached, so here is basic advice based on today's reading.",
      recommendation: rulesRecommendation(facts, profile),
    };
  }
  if (result.source === "ai") {
    cacheLife("aqi");
  } else {
    cacheLife({ stale: 15, revalidate: 15, expire: 30 });
  }
  return result;
}
