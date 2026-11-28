/**
 * Rules-based backup advice, used when the AI is busy, not set up or keeps
 * giving invalid replies. It follows the same format and the same rule:
 * the only air-quality numbers it mentions come from the live facts.
 */
import type { HouseholdProfile } from "../profile/schema";
import type { AdviceFacts } from "./facts";
import type {
  ActionItem,
  GroupType,
  Recommendation,
  Verdict,
  VerdictItem,
} from "./schema";

/** Rough tailpipe CO₂ per passenger-km (kg), for impact lines. */
const CO2_PER_KM: Partial<Record<HouseholdProfile["commuteMode"], number>> = {
  car: 0.17,
  "two-wheeler": 0.05,
  auto: 0.08,
};

type Sensitivity = "normal" | "sensitive" | "very-sensitive";

/** go / limit / avoid by AQI, stricter for sensitive groups. */
export function verdictFor(aqi: number, sensitivity: Sensitivity): Verdict {
  const [goMax, limitMax] =
    sensitivity === "very-sensitive"
      ? [50, 100]
      : sensitivity === "sensitive"
        ? [100, 200]
        : [200, 300];
  if (aqi <= goMax) return "go";
  if (aqi <= limitMax) return "limit";
  return "avoid";
}

export const VERDICT_ADVICE: Record<Verdict, string> = {
  go: "Fine to go ahead as usual today.",
  limit:
    "Keep it short and gentle, ideally in the afternoon; skip hard exercise.",
  avoid: "Stay indoors for this today and do an indoor activity instead.",
};

const SENSITIVITY: Record<GroupType, Sensitivity> = {
  children: "sensitive",
  seniors: "sensitive",
  adults: "normal",
  "health-condition": "very-sensitive",
};

/**
 * One verdict per group in the household, from the NAQI band alone. The AI
 * may be stricter than these, never looser.
 */
export function baselineVerdicts(
  aqi: number,
  p: HouseholdProfile,
): VerdictItem[] {
  const items: VerdictItem[] = [];
  const add = (group_type: GroupType, group: string, activity: string) => {
    const verdict = verdictFor(aqi, SENSITIVITY[group_type]);
    items.push({
      group_type,
      group,
      activity,
      verdict,
      advice: VERDICT_ADVICE[verdict],
    });
  };
  const habit = (h: HouseholdProfile["outdoorHabits"][number]) =>
    p.outdoorHabits.includes(h);

  if (p.children > 0) {
    add(
      "children",
      p.children === 1 ? "Your child" : "Your children",
      habit("children-play") ? "Outdoor play" : "Time outdoors",
    );
  }
  if (p.seniors > 0) {
    add(
      "seniors",
      p.seniors === 1 ? "Senior at home" : "Seniors at home",
      habit("morning-exercise") ? "Morning walk" : "Time outdoors",
    );
  }
  if (p.adults > 0) {
    add(
      "adults",
      "Adults",
      habit("outdoor-sports")
        ? "Outdoor sports"
        : habit("morning-exercise") || habit("evening-exercise")
          ? "Outdoor exercise"
          : p.commuteMode !== "none"
            ? "Commute"
            : "Time outdoors",
    );
  }
  if (p.sensitiveMember) {
    add("health-condition", "Anyone with a health condition", "Time outdoors");
  }
  return items.slice(0, 6);
}

function routineActions(
  f: AdviceFacts,
  p: HouseholdProfile,
  bad: boolean,
): ActionItem[] {
  const actions: ActionItem[] = [
    bad
      ? {
          area: "routine",
          action: "Wear a well-fitted N95 mask whenever you step outside.",
          why: `The air is ${f.category} (AQI ${f.aqi}), mostly from ${f.mainPollutant}.`,
          impact:
            "A well-fitted N95 filters out most fine particles you would breathe in.",
          priority: "high",
        }
      : {
          area: "routine",
          action:
            "Keep normal outdoor plans, and step back if the air feels smoky.",
          why: `The air is ${f.category} right now (AQI ${f.aqi}).`,
          impact: "Lets the family stay active without unnecessary exposure.",
          priority: "low",
        },
  ];
  if (p.commuteMode === "car" || p.commuteMode === "auto") {
    actions.push({
      area: "routine",
      action:
        "Keep vehicle windows closed and set the AC to recirculate in traffic.",
      why: "Traffic is where outdoor smog exposure peaks during a commute.",
      impact: "Cuts the smoke and dust you breathe on the road.",
      priority: bad ? "high" : "medium",
    });
  } else if (bad && (p.outdoorHabits.length > 0 || p.commuteMode !== "none")) {
    actions.push({
      area: "routine",
      action:
        "Move walks and exercise indoors or to the afternoon, and keep them light.",
      why: "Pollution is usually worst in early morning and late evening in winter.",
      impact: "Less deep breathing in polluted air means much lower exposure.",
      priority: "high",
    });
  }
  if (actions.length < 2) {
    actions.push({
      area: "routine",
      action: "Plan outdoor time for late morning or early afternoon.",
      why: "In Indian cities, pollution usually peaks around sunrise and after sunset.",
      impact:
        "The same outing in a cleaner window means less smog breathed in.",
      priority: bad ? "high" : "low",
    });
  }
  return actions;
}

function indoorActions(
  f: AdviceFacts,
  p: HouseholdProfile,
  bad: boolean,
): ActionItem[] {
  const has = (x: HouseholdProfile["homeFeatures"][number]) =>
    p.homeFeatures.includes(x);
  const actions: ActionItem[] = [
    bad
      ? {
          area: "indoor",
          action:
            "Keep windows and doors shut today, especially morning and evening.",
          why: `Outdoor air is ${f.category}, so open windows let smog inside.`,
          impact: "Keeps indoor air cleaner than outside for the whole family.",
          priority: "high",
        }
      : {
          area: "indoor",
          action: "Air the home for 15 to 20 minutes in the afternoon.",
          why: `The air is ${f.category}, so a short airing refreshes indoor air.`,
          impact:
            "Clears cooking fumes and stale air without letting much smog in.",
          priority: "medium",
        },
    has("air-purifier")
      ? {
          area: "indoor",
          action:
            "Run your air purifier in the room where people spend most time.",
          why: "A purifier works best in a closed room that people are using.",
          impact: "Removes a large share of fine particles from that room.",
          priority: bad ? "high" : "low",
        }
      : {
          area: "indoor",
          action: "Wet-mop floors and wipe surfaces instead of sweeping.",
          why: "Dry sweeping throws settled dust back into the air.",
          impact: "Lowers dust you breathe at home, at no cost.",
          priority: "medium",
        },
  ];
  actions.push({
    area: "indoor",
    action:
      "Run the kitchen exhaust fan or chimney while cooking, and use lids on pots.",
    why: "Frying and tadka release fine particles that add to indoor pollution.",
    impact: "Clears cooking smoke before it spreads through the home.",
    priority: "medium",
  });
  if (has("indoor-plants")) {
    actions.push({
      area: "indoor",
      action: "Wipe the leaves of your indoor plants with a damp cloth.",
      why: "Dust on leaves settles back into the room when disturbed.",
      impact:
        "A small help for indoor air; plants never replace shut windows or a purifier.",
      priority: "low",
    });
  }
  if (has("burns-incense")) {
    actions.push({
      area: "indoor",
      action:
        "Skip agarbatti, dhoop and mosquito coils today; use a net or electric repellent.",
      why: "They release fine smoke indoors, on top of the outdoor smog.",
      impact: "Removes one of the biggest sources of indoor smoke.",
      priority: bad ? "high" : "medium",
    });
  }
  return actions;
}

function sustainableActions(p: HouseholdProfile): ActionItem[] {
  const actions: ActionItem[] = [];
  const factor = CO2_PER_KM[p.commuteMode];
  if (factor && p.commuteKm) {
    const saved = Math.round(factor * p.commuteKm * 2 * 10) / 10;
    actions.push({
      area: "sustainable",
      action: "Take the metro, a bus or a carpool for today's commute.",
      why: "Vehicle exhaust is a major source of city smog.",
      impact: `Avoids about ${saved} kg of CO₂ for your ${p.commuteKm} km round trip.`,
      priority: "high",
    });
  } else if (p.commuteMode !== "none") {
    actions.push({
      area: "sustainable",
      action:
        "Keep using your low-emission commute and invite a colleague along.",
      why: "Every car left at home means less exhaust on the road.",
      impact: "Each shared or public trip cuts traffic emissions.",
      priority: "medium",
    });
  }
  actions.push(
    {
      area: "sustainable",
      action:
        "Combine errands into one trip, or order from nearby shops on foot.",
      why: "Fewer short vehicle trips means less exhaust in your neighbourhood.",
      impact: "Cuts both your exposure and your local emissions.",
      priority: "medium",
    },
    {
      area: "sustainable",
      action: "Never burn waste or leaves, and ask neighbours not to.",
      why: "Open burning is a major source of winter smog in Indian cities.",
      impact: "Prevents thick local smoke that hits nearby homes first.",
      priority: "low",
    },
  );
  return actions;
}

export function rulesRecommendation(
  f: AdviceFacts,
  p: HouseholdProfile,
): Recommendation {
  const bad = f.aqi > 200;
  const moderate = f.aqi > 100;
  const actions = [
    ...routineActions(f, p, bad),
    ...indoorActions(f, p, bad),
    ...sustainableActions(p),
  ].slice(0, 12);

  return {
    summary: `The air near ${f.location} is ${f.category} (AQI ${f.aqi}). ${f.categoryAdvice}`,
    verdicts: baselineVerdicts(f.aqi, p),
    actions,
    day_plan: {
      morning: bad
        ? "Stay indoors early; air is usually worst in the morning."
        : "Normal morning plans are fine; keep exercise light if the air feels hazy.",
      afternoon: bad
        ? "If you must go out, this is usually the least bad window; wear a mask."
        : "Best time today for outdoor time and airing the home.",
      evening:
        bad || moderate
          ? "Keep windows shut and outdoor time short as pollution rises after sunset."
          : "Evening outdoor time is fine today.",
    },
  };
}
