"use client";

import { useEffect, useState } from "react";

import { fetchRecommendation, type RecommendOutcome } from "@/lib/api/client";
import type { ResolvedLocation } from "@/lib/aqi/types";
import type { HouseholdProfile } from "@/lib/profile/schema";

export type RecommendationState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; outcome: RecommendOutcome };

/**
 * One advice request per place + household (PRD: one AI call per screen
 * load). Loading is derived from whether the stored result matches the
 * current request, so no state is set synchronously inside the effect.
 */
export function useRecommendation(
  location: ResolvedLocation | null,
  profile: HouseholdProfile | null,
) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    outcome: RecommendOutcome;
  } | null>(null);

  const key =
    location && profile
      ? JSON.stringify([
          location.latitude.toFixed(4),
          location.longitude.toFixed(4),
          location.label,
          profile,
          attempt,
        ])
      : null;

  useEffect(() => {
    if (!key || !location || !profile) return;
    const controller = new AbortController();
    // Start on the next tick: React's development double-mount cancels the
    // first timer, so only one AI request is sent.
    const timer = window.setTimeout(() => {
      fetchRecommendation(location, profile, controller.signal)
        .then((outcome) => setResult({ key, outcome }))
        .catch(() => {
          // Aborted: a newer request replaced this one.
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // `key` captures every input that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const state: RecommendationState = !key
    ? { kind: "idle" }
    : result?.key === key
      ? { kind: "done", outcome: result.outcome }
      : { kind: "loading" };

  return { state, retry: () => setAttempt((n) => n + 1) };
}
