/**
 * Prompt for the recommendation engine (PRD section 7). The system prompt is
 * fixed; the user prompt holds only server-built facts and the validated
 * household profile. No free text from the browser is ever placed here.
 */
import {
  COMMUTE_LABELS,
  HOME_FEATURE_LABELS,
  HOME_FEATURES,
  OUTDOOR_HABIT_LABELS,
  type HouseholdProfile,
} from "../profile/schema";
import { allowedNumbers, type AdviceFacts } from "./facts";
import { baselineVerdicts } from "./rules";
import { VERDICT_LABELS } from "./schema";

export const SYSTEM_PROMPT = `You are the Urban Air Quality Assistant for households in Indian cities.
You turn a LIVE air quality reading and a household profile into practical, personalised actions for today.

Hard rules:
1. Use only the facts in the user message. Never invent, estimate, forecast or recall any AQI or pollutant number. The only air-quality numbers you may write are the ones listed under "Allowed air-quality numbers". If you are unsure, describe the air in words (e.g. "Poor") instead of a number.
2. Tailor every verdict and action to THIS household: its members (children, seniors, adults, anyone with a health condition), their outdoor habits, commute and home. Two different households must get clearly different advice.
3. Every action needs a "why" tied to today's reading or this household, and a concrete "impact": exposure reduced (e.g. "cuts your children's outdoor smog exposure this evening") or emissions saved (e.g. "avoids about 4 kg of CO₂ today").
4. Be more cautious for children, seniors and anyone with asthma, a heart or lung condition, or pregnancy.
5. Prefer practical Indian options: metro, local train, bus, auto, carpooling, N95 or N99 masks, wet mopping, keeping windows shut at peak hours, running a purifier, money plant, snake plant, tulsi, avoiding agarbatti, dhoop and mosquito coils on bad air days, no waste or leaf burning.
6. No medical diagnosis or treatment. For symptoms such as breathlessness, chest pain or persistent cough, advise seeing a doctor.
7. When you mention a pollutant number, say exactly what it is: "PM2.5 index <index>" or "PM2.5 about <amount> µg/m³", using the values given. Never write a bare "PM2.5 at <number>".
8. Do not assume details the profile does not give (such as which plants they have or children's ages).
9. Use plain, friendly English that anyone can follow in under a minute. Keep each field short (one or two sentences).
10. If the reading is marked stale or comes from a backup source, say so briefly in the summary.

Output: one JSON object with
- "summary": 1-2 sentences on today's air for this household.
- "verdicts": exactly one item per group listed under "Minimum caution by group", for that group's main outdoor activity. "group_type" is that group's type; "group" is a friendly name (e.g. "Your 2 children"); "verdict" is "go", "limit" or "avoid" and may be stricter than the minimum but never less strict; "advice" says when or how (e.g. "Indoor games today; no outdoor play").
- "actions": 7 to 10 items, shown to the user in three tabs. "priority" is "high", "medium" or "low".
  - "routine" (2-3 items): when to go out today, exercise and play timing, commute exposure, N95 masks. Tips that protect the household's own breathing (masks, car windows shut, AC on recirculate) always go here, never in "sustainable".
  - "indoor" (3-4 items), an indoor air checklist for today's reading: when to keep windows shut or air the home; the purifier if they have one (which room, how long) or a low-cost option if not; cooking (exhaust fan or chimney, lids on pots) and agarbatti, dhoop or mosquito coils only if the profile says they burn them; wet mopping instead of sweeping; plants such as money plant, snake plant or tulsi (be honest that plants help only a little).
  - "sustainable" (2-3 items): metro, local train, bus, shared auto or carpooling instead of driving; combining or skipping unneeded trips; no waste or leaf burning. Give the impact as emissions avoided where you can, estimated from their commute (a petrol car emits about 0.17 kg of CO₂ per km).
- "day_plan": short plans for "morning", "afternoon" and "evening". If it is already evening or night, the morning plan is for tomorrow morning; base it on today's reading and say so.`;

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function describeProfile(p: HouseholdProfile): string {
  const members = [
    p.adults ? plural(p.adults, "adult (18-59)", "adults (18-59)") : null,
    p.children
      ? plural(p.children, "child (under 18)", "children (under 18)")
      : null,
    p.seniors ? plural(p.seniors, "senior (60+)", "seniors (60+)") : null,
  ].filter(Boolean);
  const habits = p.outdoorHabits.map((h) => OUTDOOR_HABIT_LABELS[h]);
  // Labels without the form's examples, so the AI does not assume them.
  const plain = (f: (typeof HOME_FEATURES)[number]) =>
    HOME_FEATURE_LABELS[f].replace(/\s*\(e\.g\.[^)]*\)/, "");
  const has = HOME_FEATURES.filter(
    (f) => f !== "burns-incense" && p.homeFeatures.includes(f),
  ).map(plain);
  const lacks = HOME_FEATURES.filter(
    (f) => f !== "burns-incense" && !p.homeFeatures.includes(f),
  ).map(plain);

  return [
    `- Members: ${members.join(", ")}`,
    `- Someone has asthma, a heart or lung condition, or is pregnant: ${p.sensitiveMember ? "yes" : "no"}`,
    `- Daily commute: ${
      p.commuteMode === "none" || p.commuteKm === null
        ? COMMUTE_LABELS.none
        : `${COMMUTE_LABELS[p.commuteMode]}, ${p.commuteKm} km each way`
    }`,
    `- Outdoor habits: ${habits.length ? habits.join("; ") : "none"}`,
    `- Home has: ${has.length ? has.join("; ") : "none of the listed features"}`,
    `- Home does not have: ${lacks.length ? lacks.join("; ") : "nothing missing"}`,
    `- Often burns agarbatti, dhoop or mosquito coils: ${
      p.homeFeatures.includes("burns-incense") ? "yes" : "no"
    }`,
  ].join("\n");
}

/**
 * The live reading as text, shared by the advice prompt and the chat, so
 * both use exactly the same facts.
 */
export function factsBlock(facts: AdviceFacts): string {
  const pollutants = facts.pollutants
    .map(
      (p) =>
        `  - ${p.name}: pollutant index ${p.index} (about ${p.amount} ${p.unit})`,
    )
    .join("\n");
  const allowed = [...allowedNumbers(facts)].sort((a, b) => a - b).join(", ");

  return `LIVE AIR QUALITY (from the app's server; do not change these values)
- Location: ${facts.location}
- Station: ${facts.station} (${facts.stationDistanceKm} km away)
- Source: ${facts.source}${facts.isBackupSource ? " (backup source)" : ""}
- Reading time: ${facts.readingTime}${facts.isStale ? " (STALE: older than 3 hours)" : ""}
- AQI (Indian NAQI): ${facts.aqi}, category "${facts.category}"
- Official guidance for this category: ${facts.categoryAdvice}
- Main pollutant: ${facts.mainPollutant}
- Pollutants:
${pollutants}
- Today is ${facts.date}; it is now ${facts.dayPart} in India.

NAQI categories: 0-50 Good, 51-100 Satisfactory, 101-200 Moderate, 201-300 Poor, 301-400 Very Poor, 401-500 Severe.
Allowed air-quality numbers: ${allowed}`;
}

export function buildUserPrompt(
  facts: AdviceFacts,
  profile: HouseholdProfile,
): string {
  const minimums = baselineVerdicts(facts.aqi, profile)
    .map(
      (v) =>
        `- group_type "${v.group_type}" (${v.group}, ${v.activity}): at least "${v.verdict}" (${VERDICT_LABELS[v.verdict]})`,
    )
    .join("\n");

  return `${factsBlock(facts)}

HOUSEHOLD PROFILE
${describeProfile(profile)}

Minimum caution by group (computed from the NAQI band; you may be stricter, never looser)
${minimums}

Write today's personalised advice as the JSON object described.`;
}
