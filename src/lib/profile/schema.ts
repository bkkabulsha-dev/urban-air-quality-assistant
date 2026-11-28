/**
 * Household profile (PRD FR-05). The same schema validates the form, the copy
 * saved in local storage and, later, what the server sends to the AI.
 */
import { z } from "zod";

export const COMMUTE_MODES = [
  "none",
  "walk",
  "cycle",
  "bus",
  "metro",
  "auto",
  "two-wheeler",
  "car",
] as const;
export type CommuteMode = (typeof COMMUTE_MODES)[number];

export const COMMUTE_LABELS: Record<CommuteMode, string> = {
  none: "No daily commute (work or study from home)",
  walk: "Walk",
  cycle: "Cycle",
  bus: "Bus",
  metro: "Metro or local train",
  auto: "Auto-rickshaw or cab",
  "two-wheeler": "Scooter or motorbike",
  car: "Own car",
};

export const OUTDOOR_HABITS = [
  "morning-exercise",
  "evening-exercise",
  "children-play",
  "outdoor-sports",
  "outdoor-work",
] as const;
export type OutdoorHabit = (typeof OUTDOOR_HABITS)[number];

export const OUTDOOR_HABIT_LABELS: Record<OutdoorHabit, string> = {
  "morning-exercise": "Morning walk or exercise",
  "evening-exercise": "Evening walk or exercise",
  "children-play": "Children play outside",
  "outdoor-sports": "Outdoor sports (e.g. cricket, football)",
  "outdoor-work": "Work outdoors (e.g. delivery, construction, vending)",
};

export const HOME_FEATURES = [
  "air-purifier",
  "indoor-plants",
  "good-ventilation",
  "burns-incense",
] as const;
export type HomeFeature = (typeof HOME_FEATURES)[number];

export const HOME_FEATURE_LABELS: Record<HomeFeature, string> = {
  "air-purifier": "Air purifier",
  "indoor-plants": "Indoor plants (e.g. money plant, snake plant, tulsi)",
  "good-ventilation": "Windows on two sides (good cross-ventilation)",
  "burns-incense": "We often burn agarbatti, dhoop or mosquito coils",
};

export const MAX_MEMBERS = 20;
export const MAX_COMMUTE_KM = 300;

const memberCount = (label: string) =>
  z
    .number({ error: `Enter a number of ${label}.` })
    .int({ error: `Use a whole number of ${label}.` })
    .min(0, { error: `The number of ${label} can't be negative.` })
    .max(MAX_MEMBERS, { error: `Enter at most ${MAX_MEMBERS} ${label}.` });

export const profileSchema = z
  .object({
    version: z.literal(1),
    adults: memberCount("adults"),
    children: memberCount("children"),
    seniors: memberCount("seniors"),
    sensitiveMember: z.boolean(),
    commuteMode: z.enum(COMMUTE_MODES, {
      error: "Choose how you usually travel.",
    }),
    /** One-way distance in km; null when there is no commute. */
    commuteKm: z
      .number({ error: "Enter the commute distance in km." })
      .positive({ error: "The commute distance must be more than 0 km." })
      .max(MAX_COMMUTE_KM, {
        error: `Enter a distance of at most ${MAX_COMMUTE_KM} km.`,
      })
      .nullable(),
    outdoorHabits: z.array(z.enum(OUTDOOR_HABITS)).max(OUTDOOR_HABITS.length),
    homeFeatures: z.array(z.enum(HOME_FEATURES)).max(HOME_FEATURES.length),
  })
  .superRefine((p, ctx) => {
    for (const [field, message] of Object.entries(crossFieldErrors(p))) {
      ctx.addIssue({ code: "custom", path: [field], message });
    }
  });

interface CrossFieldInput {
  adults: number;
  children: number;
  seniors: number;
  commuteMode?: CommuteMode;
  commuteKm: number | null;
  outdoorHabits: readonly OutdoorHabit[];
}

/**
 * Checks that involve more than one field. Kept separate so the form can run
 * them even when a basic field is invalid, and show every problem at once.
 * Unreadable counts (NaN) are treated as 0 here; their own error covers them.
 */
function crossFieldErrors(p: CrossFieldInput): ProfileErrors {
  const count = (n: number) => (Number.isFinite(n) ? n : 0);
  const errors: ProfileErrors = {};
  if (count(p.adults) + count(p.children) + count(p.seniors) === 0) {
    errors.household = "Add at least one person who lives at home.";
  }
  if (p.commuteMode && p.commuteMode !== "none" && p.commuteKm === null) {
    errors.commuteKm = "Enter the commute distance in km.";
  }
  if (p.outdoorHabits.includes("children-play") && count(p.children) === 0) {
    errors.outdoorHabits =
      "You ticked “Children play outside” but added no children. Add children or untick it.";
  }
  return errors;
}

export type HouseholdProfile = z.infer<typeof profileSchema>;

/** Field keys the form can show an error for, in on-screen order. */
export const PROFILE_FIELDS = [
  "household",
  "adults",
  "children",
  "seniors",
  "commuteMode",
  "commuteKm",
  "outdoorHabits",
  "homeFeatures",
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];
export type ProfileErrors = Partial<Record<ProfileField, string>>;

/** What the form holds while the user types (numbers are still text). */
export interface ProfileDraft {
  adults: string;
  children: string;
  seniors: string;
  sensitiveMember: boolean;
  commuteMode: CommuteMode | "";
  commuteKm: string;
  outdoorHabits: OutdoorHabit[];
  homeFeatures: HomeFeature[];
}

export const EMPTY_DRAFT: ProfileDraft = {
  adults: "1",
  children: "0",
  seniors: "0",
  sensitiveMember: false,
  commuteMode: "",
  commuteKm: "",
  outdoorHabits: [],
  homeFeatures: [],
};

export function draftFromProfile(profile: HouseholdProfile): ProfileDraft {
  return {
    adults: String(profile.adults),
    children: String(profile.children),
    seniors: String(profile.seniors),
    sensitiveMember: profile.sensitiveMember,
    commuteMode: profile.commuteMode,
    commuteKm: profile.commuteKm === null ? "" : String(profile.commuteKm),
    outdoorHabits: [...profile.outdoorHabits],
    homeFeatures: [...profile.homeFeatures],
  };
}

function toNumber(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? Number.NaN : Number(trimmed);
}

export type ParseResult =
  | { ok: true; profile: HouseholdProfile }
  | { ok: false; errors: ProfileErrors };

/** Validates the form; returns the profile or one friendly message per field. */
export function parseDraft(draft: ProfileDraft): ParseResult {
  const commuteKm =
    draft.commuteMode === "none" || draft.commuteKm.trim() === ""
      ? null
      : toNumber(draft.commuteKm);

  const values = {
    version: 1,
    adults: toNumber(draft.adults),
    children: toNumber(draft.children),
    seniors: toNumber(draft.seniors),
    sensitiveMember: draft.sensitiveMember,
    commuteMode: draft.commuteMode === "" ? undefined : draft.commuteMode,
    commuteKm,
    outdoorHabits: draft.outdoorHabits,
    homeFeatures: draft.homeFeatures,
  };
  const result = profileSchema.safeParse(values);

  if (result.success) return { ok: true, profile: result.data };

  // Zod skips cross-field checks when a basic field fails, so add them here.
  const errors: ProfileErrors = { ...crossFieldErrors(values) };
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (
      typeof field === "string" &&
      (PROFILE_FIELDS as readonly string[]).includes(field) &&
      !errors[field as ProfileField]
    ) {
      errors[field as ProfileField] = issue.message;
    }
  }
  return { ok: false, errors };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** One-line description, e.g. "2 adults, 2 children". */
export function describeHousehold(p: HouseholdProfile): string {
  const parts = [
    p.adults && plural(p.adults, "adult", "adults"),
    p.children && plural(p.children, "child", "children"),
    p.seniors && plural(p.seniors, "senior", "seniors"),
  ].filter(Boolean);
  return parts.join(", ");
}

export function describeCommute(p: HouseholdProfile): string {
  if (p.commuteMode === "none" || p.commuteKm === null) {
    return "No daily commute";
  }
  return `${COMMUTE_LABELS[p.commuteMode]}, ${p.commuteKm} km each way`;
}
