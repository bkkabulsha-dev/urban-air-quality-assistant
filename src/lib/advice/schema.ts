/** The AI reply format from PRD section 7, checked with Zod before display. */
import { z } from "zod";

export const ACTION_AREAS = ["routine", "indoor", "sustainable"] as const;
export type ActionArea = (typeof ACTION_AREAS)[number];

export const AREA_LABELS: Record<ActionArea, string> = {
  routine: "Routine",
  indoor: "Indoor",
  sustainable: "Sustainable",
};

export const VERDICTS = ["go", "limit", "avoid"] as const;
export type Verdict = (typeof VERDICTS)[number];

export const VERDICT_LABELS: Record<Verdict, string> = {
  go: "Go",
  limit: "Limit",
  avoid: "Avoid",
};

export const PRIORITIES = ["high", "medium", "low"] as const;

/** Each tab (Routine, Indoor, Sustainable) needs at least this many cards. */
export const MIN_PER_AREA = 2;

/** Who a verdict is for; lets the code enforce a minimum level of caution. */
export const GROUP_TYPES = [
  "children",
  "seniors",
  "adults",
  "health-condition",
] as const;
export type GroupType = (typeof GROUP_TYPES)[number];

const VERDICT_STRICTNESS: Record<Verdict, number> = {
  go: 0,
  limit: 1,
  avoid: 2,
};

export function stricterVerdict(a: Verdict, b: Verdict): Verdict {
  return VERDICT_STRICTNESS[a] >= VERDICT_STRICTNESS[b] ? a : b;
}

const text = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, { error: `${what} is too short` })
    .max(max, { error: `${what} must be at most ${max} characters` });

export const verdictSchema = z.object({
  group_type: z.enum(GROUP_TYPES),
  group: text(2, 60, "group"),
  activity: text(2, 80, "activity"),
  verdict: z.enum(VERDICTS),
  advice: text(2, 200, "advice"),
});

export const actionSchema = z.object({
  area: z.enum(ACTION_AREAS),
  action: text(5, 200, "action"),
  why: text(5, 400, "why"),
  impact: text(5, 300, "impact"),
  priority: z.enum(PRIORITIES),
});

export const recommendationSchema = z
  .object({
    summary: text(10, 600, "summary"),
    verdicts: z.array(verdictSchema).min(1).max(6),
    actions: z.array(actionSchema).min(3).max(12),
    day_plan: z.object({
      morning: text(5, 300, "morning plan"),
      afternoon: text(5, 300, "afternoon plan"),
      evening: text(5, 300, "evening plan"),
    }),
  })
  .superRefine((rec, ctx) => {
    for (const area of ACTION_AREAS) {
      if (rec.actions.filter((a) => a.area === area).length < MIN_PER_AREA) {
        ctx.addIssue({
          code: "custom",
          path: ["actions"],
          message: `include at least ${MIN_PER_AREA} "${area}" actions`,
        });
      }
    }
  });

export type Recommendation = z.infer<typeof recommendationSchema>;
export type VerdictItem = z.infer<typeof verdictSchema>;
export type ActionItem = z.infer<typeof actionSchema>;

/** What /api/recommend returns. */
export type AdviceResult =
  | {
      source: "ai";
      provider: string;
      model: string;
      recommendation: Recommendation;
    }
  | {
      source: "rules";
      /** Why the AI was not used; safe to show. */
      reason: "busy" | "not-configured" | "invalid" | "unavailable";
      message: string;
      recommendation: Recommendation;
    };
