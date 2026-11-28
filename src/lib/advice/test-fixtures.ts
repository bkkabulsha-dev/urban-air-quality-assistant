/** Shared test data for the advice engine (imported only by tests). */
import { readingFromSubIndex } from "../aqi/naqi";
import type { AqiSuccess } from "../aqi/types";
import { SAMPLE_PROFILES } from "../profile/samples";
import type { Recommendation } from "./schema";

export const PARENT = SAMPLE_PROFILES[0].profile;
export const SENIOR = SAMPLE_PROFILES[1].profile;
export const COMMUTER = SAMPLE_PROFILES[2].profile;

export function aqiResult(
  aqi: number,
  overrides: Partial<AqiSuccess> = {},
): AqiSuccess {
  return {
    status: "ok",
    aqi,
    category:
      aqi > 300
        ? "very-poor"
        : aqi > 200
          ? "poor"
          : aqi > 100
            ? "moderate"
            : "satisfactory",
    dominantPollutant: "pm25",
    meetsCpcbMinimum: true,
    pollutants: [
      readingFromSubIndex("pm25", aqi),
      readingFromSubIndex("pm10", Math.round(aqi * 0.7)),
      readingFromSubIndex("no2", 40),
    ],
    station: {
      name: "Talkatora Garden, Delhi - DPCC",
      city: "Delhi",
      state: "Delhi",
      latitude: 28.62,
      longitude: 77.2,
      distanceKm: 1.7,
    },
    source: {
      id: "cpcb",
      name: "CPCB via data.gov.in",
      url: "https://data.gov.in",
      isFallback: false,
    },
    updatedAt: "2026-11-28T07:30:00.000Z",
    ageMinutes: 30,
    isStale: false,
    location: {
      label: "New Delhi, Delhi",
      latitude: 28.6139,
      longitude: 77.209,
    },
    notices: [],
    ...overrides,
  };
}

export function aiReply(
  overrides: Partial<Recommendation> = {},
): Recommendation {
  return {
    summary: "The air in New Delhi is Poor today (AQI 253).",
    verdicts: [
      {
        group_type: "children",
        group: "Your 2 children",
        activity: "Outdoor play",
        verdict: "avoid",
        advice: "Indoor games today.",
      },
      {
        group_type: "adults",
        group: "Adults",
        activity: "Evening walk",
        verdict: "limit",
        advice: "Short walk after 2 pm.",
      },
    ],
    actions: [
      {
        area: "routine",
        action: "Wear an N95 mask outside.",
        why: "PM2.5 index 253 is high.",
        impact: "Cuts fine particles you breathe.",
        priority: "high",
      },
      {
        area: "routine",
        action: "Play indoor games after school.",
        why: "Children breathe faster.",
        impact: "Less smog for your children.",
        priority: "medium",
      },
      {
        area: "indoor",
        action: "Keep windows shut.",
        why: "Smog gets in.",
        impact: "Cleaner indoor air.",
        priority: "high",
      },
      {
        area: "indoor",
        action: "Wet-mop the floors.",
        why: "Sweeping lifts dust.",
        impact: "Less dust indoors.",
        priority: "medium",
      },
      {
        area: "sustainable",
        action: "Take the metro.",
        why: "Less exhaust.",
        impact: "Avoids about 4 kg of CO₂.",
        priority: "medium",
      },
      {
        area: "sustainable",
        action: "Combine errands into one trip.",
        why: "Fewer trips.",
        impact: "Less local exhaust.",
        priority: "low",
      },
    ],
    day_plan: {
      morning: "Stay in early.",
      afternoon: "Short errands only.",
      evening: "Indoor games.",
    },
    ...overrides,
  };
}
