/**
 * Guardrail: the AI must never state an air-quality number that is not in the
 * facts it was given (PRD section 7). Any number written next to "AQI", a
 * pollutant name, "index" or µg/m³ is checked against the allowed set.
 * Times, distances, counts and percentages ("5 pm", "18 km", "2 children",
 * "50%") are not air-quality readings and are ignored.
 */
import type { Recommendation } from "./schema";

const POLLUTANT_NAMES =
  /(?:\b(?:PM\s?2\.5|PM\s?10|NO\s?2|SO\s?2|O\s?3|NH\s?3)(?!\d))|PM₂\.₅|PM₁₀|NO₂|SO₂|O₃|NH₃|\bCO\b|\bozone\b/gi;
const CONTEXT =
  /\b(?:aqi|air quality|index|pollut\w*|particulate|reading|level)\b|‹p›|µg|μg|ug\/m|mg\/m/i;
const NOT_A_READING =
  /^\s?(?:am|pm|a\.m\.|p\.m\.|km|kms|kilomet\w*|minutes?|mins?|hours?|hrs?|h\b|%|percent|x\b|times|years?|yrs?|days?|°|kg|grams?|g\b|metres?|meters?|m\b|people|adults?|children|kids|seniors?|members?|rupees|rs\b)/i;

function textFields(rec: Recommendation): string[] {
  return [
    rec.summary,
    ...rec.verdicts.flatMap((v) => [v.group, v.activity, v.advice]),
    ...rec.actions.flatMap((a) => [a.action, a.why, a.impact]),
    rec.day_plan.morning,
    rec.day_plan.afternoon,
    rec.day_plan.evening,
  ];
}

/** Air-quality numbers in one piece of text that are not allowed. */
export function ungroundedNumbersIn(
  text: string,
  allowed: Set<number>,
): number[] {
  // Pollutant names contain digits (PM2.5, NO2); replace them with a marker.
  const normalised = text.replace(POLLUTANT_NAMES, " ‹p› ");
  const found: number[] = [];
  // A standalone number: not part of a word like "N95" or "2BHK".
  const numberPattern = /(?<![\w.])(\d+(?:\.\d+)?)(?!\w)/g;

  for (const match of normalised.matchAll(numberPattern)) {
    const index = match.index ?? 0;
    const after = normalised.slice(index + match[0].length);
    if (NOT_A_READING.test(after)) continue;
    // Ranges like "6-8 am": skip when the next number is a time/unit.
    const range = after.match(/^\s?(?:-|–|to)\s?\d+(?:\.\d+)?/);
    if (range && NOT_A_READING.test(after.slice(range[0].length))) continue;

    const before = normalised.slice(Math.max(0, index - 30), index);
    const nearAfter = after.slice(0, 15);
    if (!CONTEXT.test(before) && !CONTEXT.test(nearAfter)) continue;

    const value = Number(match[1]);
    if (!allowed.has(value) && !allowed.has(Math.round(value)))
      found.push(value);
  }
  return found;
}

/** Every ungrounded air-quality number in the recommendation. */
export function findUngroundedNumbers(
  rec: Recommendation,
  allowed: Set<number>,
): number[] {
  return [
    ...new Set(textFields(rec).flatMap((t) => ungroundedNumbersIn(t, allowed))),
  ];
}
