import { describe, expect, it, vi } from "vitest";

import { LlmError, type LlmClient } from "../llm";
import { allowedNumbers, buildFacts, istDayPart } from "./facts";
import { findUngroundedNumbers, ungroundedNumbersIn } from "./guard";
import { buildUserPrompt, describeProfile, SYSTEM_PROMPT } from "./prompt";
import { baselineVerdicts, rulesRecommendation, verdictFor } from "./rules";
import { recommendationSchema } from "./schema";
import { enforceVerdicts, getRecommendation } from "./service";
import { aiReply, aqiResult, COMMUTER, PARENT, SENIOR } from "./test-fixtures";

const NOW = new Date("2026-11-28T08:00:00Z"); // 1:30 pm IST
const facts = buildFacts(aqiResult(253), NOW);
const allowed = allowedNumbers(facts);

function fakeLlm(
  ...replies: (unknown | Error)[]
): LlmClient & { calls: string[] } {
  const calls: string[] = [];
  return {
    provider: "gemini",
    model: "gemini-flash-latest",
    calls,
    generate: vi.fn(async ({ prompt }: { prompt: string }) => {
      calls.push(prompt);
      const next = replies.shift();
      if (next instanceof Error) throw next;
      return next;
    }) as LlmClient["generate"],
  };
}

describe("facts", () => {
  it("are built from the live reading only, in IST", () => {
    expect(facts).toMatchObject({
      aqi: 253,
      category: "Poor",
      mainPollutant: "PM2.5",
      station: "Talkatora Garden, Delhi - DPCC",
      date: "2026-11-28",
      dayPart: "afternoon",
    });
    expect(facts.readingTime).toMatch(/1:00\s?pm IST/i);
  });

  it.each([
    ["2026-11-28T00:30:00Z", "morning"], // 6:00 am IST
    ["2026-11-28T08:00:00Z", "afternoon"],
    ["2026-11-28T12:30:00Z", "evening"], // 6:00 pm IST
    ["2026-11-28T17:00:00Z", "night"], // 10:30 pm IST
  ])("%s is %s in India", (iso, part) => {
    expect(istDayPart(new Date(iso)).dayPart).toBe(part);
  });

  it("do not change minute by minute (so the 15-minute cache works)", () => {
    const later = buildFacts(
      aqiResult(253, { ageMinutes: 44 }),
      new Date("2026-11-28T08:14:00Z"),
    );
    expect(later).toEqual(facts);
  });
});

describe("number guardrail", () => {
  it("allows numbers that are in the facts", () => {
    expect(
      ungroundedNumbersIn("AQI 253 is Poor; PM2.5 index 253.", allowed),
    ).toEqual([]);
    expect(
      ungroundedNumbersIn("An AQI above 300 is Very Poor.", allowed),
    ).toEqual([]);
  });

  it("catches invented AQI and pollutant numbers", () => {
    expect(ungroundedNumbersIn("The AQI is 180 today.", allowed)).toEqual([
      180,
    ]);
    expect(ungroundedNumbersIn("PM2.5 is about 140 µg/m³.", allowed)).toEqual([
      140,
    ]);
    expect(
      ungroundedNumbersIn("Expect the AQI to reach 400 tonight", allowed),
    ).toEqual([]); // band edge
    expect(ungroundedNumbersIn("AQI may hit 350 tomorrow", allowed)).toEqual([
      350,
    ]);
  });

  it("ignores times, distances, counts, masks and pollutant names", () => {
    const text =
      "Walk after 11 am for 20 minutes, take the metro for your 18 km trip, wear an N95, PM2.5 and PM10 are high for your 2 children; cuts exposure by 60%.";
    expect(ungroundedNumbersIn(text, allowed)).toEqual([]);
  });

  it("ignores numbers that are part of the station or place name", () => {
    // Live bug: "Sector-110, Noida" was read as an invented AQI of 110.
    const places = ["Sector-110, Noida-UPPCB", "Sector 62, Noida"];
    for (const text of [
      "The AQI at the Sector-110, Noida-UPPCB station is 253.",
      "Air quality near Sector 110 is Poor today.",
      "Readings from sector110 show a Poor AQI level.",
      "The index around Sector 62 is high.",
    ]) {
      expect(ungroundedNumbersIn(text, allowed, places), text).toEqual([]);
    }
    // A place prefix even when the name is not in the facts.
    expect(
      ungroundedNumbersIn("Air quality near Phase 2 is Poor.", allowed),
    ).toEqual([]);
    // A real invented AQI next to the station is still caught.
    expect(
      ungroundedNumbersIn("AQI at Sector-110 is 180.", allowed, places),
    ).toEqual([180]);
  });

  it("checks every text field of a recommendation", () => {
    const rec = aiReply({
      day_plan: {
        morning: "AQI 90 tomorrow.",
        afternoon: "ok then",
        evening: "ok then",
      },
    });
    expect(findUngroundedNumbers(rec, allowed)).toEqual([90]);
  });
});

describe("prompt", () => {
  it("keeps the rules in the system prompt", () => {
    expect(SYSTEM_PROMPT).toMatch(
      /Never invent, estimate, forecast or recall any AQI/,
    );
    expect(SYSTEM_PROMPT).toMatch(/No medical diagnosis/);
    expect(SYSTEM_PROMPT).toMatch(/agarbatti/);
  });

  it("gives the live facts, allowed numbers, profile and minimum verdicts", () => {
    const prompt = buildUserPrompt(facts, PARENT);
    expect(prompt).toContain("AQI (Indian NAQI): 253");
    expect(prompt).toContain("Talkatora Garden");
    expect(prompt).toMatch(/Allowed air-quality numbers: .*253/);
    expect(prompt).toContain("2 children (under 18)");
    expect(prompt).toContain('group_type "children"');
    expect(prompt).toContain('at least "avoid"');
  });

  it("does not pass the form's example plants as facts", () => {
    expect(describeProfile(PARENT)).toContain("Home has: Indoor plants");
    expect(describeProfile(PARENT)).not.toMatch(/snake plant/);
  });
});

describe("baseline verdicts", () => {
  it.each([
    [40, "go", "go"],
    [150, "limit", "go"],
    [253, "avoid", "limit"],
    [350, "avoid", "avoid"],
  ] as const)("AQI %d: children %s, adults %s", (aqi, children, adults) => {
    expect(verdictFor(aqi, "sensitive")).toBe(children);
    expect(verdictFor(aqi, "normal")).toBe(adults);
  });

  it("covers every group in the household", () => {
    expect(baselineVerdicts(253, PARENT).map((v) => v.group_type)).toEqual([
      "children",
      "adults",
    ]);
    expect(baselineVerdicts(128, SENIOR).map((v) => v.group_type)).toEqual([
      "seniors",
      "health-condition",
    ]);
    expect(baselineVerdicts(128, SENIOR)[1].verdict).toBe("avoid");
  });
});

describe("enforceVerdicts", () => {
  const baseline = baselineVerdicts(253, PARENT);

  it("makes a too-lenient AI verdict stricter", () => {
    const rec = aiReply();
    rec.verdicts[0] = {
      ...rec.verdicts[0],
      verdict: "go",
      advice: "Play outside!",
    };
    const fixed = enforceVerdicts(rec, baseline);
    expect(fixed.verdicts[0]).toMatchObject({
      verdict: "avoid",
      group: "Your 2 children",
    });
    expect(fixed.verdicts[0].advice).not.toBe("Play outside!");
  });

  it("keeps a stricter AI verdict and its advice", () => {
    const rec = aiReply();
    rec.verdicts[1] = {
      ...rec.verdicts[1],
      verdict: "avoid",
      advice: "Indoor yoga.",
    };
    expect(enforceVerdicts(rec, baseline).verdicts[1]).toMatchObject({
      verdict: "avoid",
      advice: "Indoor yoga.",
    });
  });

  it("drops groups the household does not have and adds missing ones", () => {
    const rec = aiReply({
      verdicts: [
        {
          group_type: "seniors",
          group: "Grandparents",
          activity: "Walk",
          verdict: "avoid",
          advice: "Stay in.",
        },
      ],
    });
    const fixed = enforceVerdicts(rec, baseline);
    expect(fixed.verdicts.map((v) => v.group_type)).toEqual([
      "children",
      "adults",
    ]);
  });
});

describe("rules-based backup advice", () => {
  it.each([
    ["parent", PARENT],
    ["senior", SENIOR],
    ["commuter", COMMUTER],
  ] as const)("is valid and grounded for the %s", (_name, profile) => {
    for (const aqi of [40, 150, 253, 420]) {
      const f = buildFacts(aqiResult(aqi), NOW);
      const rec = rulesRecommendation(f, profile);
      expect(recommendationSchema.safeParse(rec).success).toBe(true);
      expect(findUngroundedNumbers(rec, allowedNumbers(f))).toEqual([]);
    }
  });

  it("differs by household and by air quality", () => {
    const parent = rulesRecommendation(facts, PARENT);
    const commuter = rulesRecommendation(facts, COMMUTER);
    expect(parent.verdicts).not.toEqual(commuter.verdicts);
    expect(
      commuter.actions.some((a) => /about 6\.1 kg of CO₂/.test(a.impact)),
    ).toBe(true);
    const clean = rulesRecommendation(buildFacts(aqiResult(40), NOW), PARENT);
    expect(clean.verdicts[0].verdict).toBe("go");
    expect(parent.verdicts[0].verdict).toBe("avoid");
  });

  it("mentions incense only for homes that burn it", () => {
    const has = (p: typeof SENIOR) =>
      rulesRecommendation(facts, p).actions.some((a) =>
        /agarbatti/.test(a.action),
      );
    expect(has(SENIOR)).toBe(true);
    expect(has(PARENT)).toBe(false);
  });
});

describe("recommendation format", () => {
  it("needs at least two cards for each tab", () => {
    expect(recommendationSchema.safeParse(aiReply()).success).toBe(true);
    const oneRoutine = aiReply();
    oneRoutine.actions = oneRoutine.actions.filter(
      (a, i) => !(a.area === "routine" && i > 0),
    );
    const result = recommendationSchema.safeParse(oneRoutine);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message).join(" ")).toMatch(
      /at least 2 "routine" actions/,
    );
  });
});

describe("getRecommendation", () => {
  it("returns AI advice when the first reply is valid", async () => {
    const llm = fakeLlm(aiReply());
    const result = await getRecommendation(facts, PARENT, llm);
    expect(result.source).toBe("ai");
    expect(llm.calls).toHaveLength(1);
    if (result.source === "ai") {
      expect(result.provider).toBe("Google Gemini");
      expect(result.model).toBe("gemini-flash-latest");
    }
  });

  it("retries once with feedback when a number is not grounded", async () => {
    const llm = fakeLlm(
      aiReply({ summary: "The AQI is 300 and rising to 180 later." }),
      aiReply(),
    );
    const result = await getRecommendation(facts, PARENT, llm);
    expect(result.source).toBe("ai");
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1]).toMatch(/previous reply was rejected: .*180/);
  });

  it("retries once on a schema error, then falls back to rules", async () => {
    const bad = new LlmError(
      "bad-response",
      "The AI reply did not match the format: actions: too short",
    );
    const llm = fakeLlm(bad, bad);
    const result = await getRecommendation(facts, PARENT, llm);
    expect(llm.calls).toHaveLength(2);
    expect(result).toMatchObject({ source: "rules", reason: "invalid" });
  });

  it("does not retry when the AI is rate-limited", async () => {
    const llm = fakeLlm(new LlmError("rate-limited", "busy"));
    const result = await getRecommendation(facts, PARENT, llm);
    expect(llm.calls).toHaveLength(1);
    expect(result).toMatchObject({ source: "rules", reason: "busy" });
    if (result.source === "rules") expect(result.message).toMatch(/busy/);
  });

  it("falls back when no key is set", async () => {
    const llm = fakeLlm(
      new LlmError("not-configured", "GEMINI_API_KEY is not set up"),
    );
    await expect(getRecommendation(facts, PARENT, llm)).resolves.toMatchObject({
      source: "rules",
      reason: "not-configured",
    });
  });
});
