import { describe, expect, it } from "vitest";

import { isInIndia } from "../geo";
import { SAMPLE_PROFILES } from "./samples";
import {
  describeCommute,
  describeHousehold,
  draftFromProfile,
  EMPTY_DRAFT,
  parseDraft,
  profileSchema,
  type ProfileDraft,
} from "./schema";
import { parseStoredProfile } from "./storage";

const valid: ProfileDraft = {
  ...EMPTY_DRAFT,
  adults: "2",
  children: "1",
  commuteMode: "bus",
  commuteKm: "8.5",
  outdoorHabits: ["children-play"],
  homeFeatures: ["indoor-plants"],
};

describe("parseDraft", () => {
  it("turns a valid form into a profile", () => {
    const result = parseDraft(valid);
    expect(result).toEqual({
      ok: true,
      profile: {
        version: 1,
        adults: 2,
        children: 1,
        seniors: 0,
        sensitiveMember: false,
        commuteMode: "bus",
        commuteKm: 8.5,
        outdoorHabits: ["children-play"],
        homeFeatures: ["indoor-plants"],
      },
    });
  });

  it("drops the distance when there is no commute", () => {
    const result = parseDraft({
      ...valid,
      commuteMode: "none",
      commuteKm: "40",
    });
    expect(result.ok && result.profile.commuteKm).toBeNull();
  });

  it("needs at least one person", () => {
    const result = parseDraft({
      ...valid,
      adults: "0",
      children: "0",
      outdoorHabits: [],
    });
    expect(result).toEqual({
      ok: false,
      errors: { household: "Add at least one person who lives at home." },
    });
  });

  it("gives one friendly message per field", () => {
    const result = parseDraft({
      ...valid,
      adults: "-1",
      seniors: "2.5",
      children: "",
      commuteMode: "",
      commuteKm: "",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.adults).toBe(
        "The number of adults can't be negative.",
      );
      expect(result.errors.seniors).toBe("Use a whole number of seniors.");
      expect(result.errors.children).toBe("Enter a number of children.");
      expect(result.errors.commuteMode).toBe("Choose how you usually travel.");
    }
  });

  it("checks the distance", () => {
    const missing = parseDraft({ ...valid, commuteKm: "" });
    expect(!missing.ok && missing.errors.commuteKm).toBe(
      "Enter the commute distance in km.",
    );
    const zero = parseDraft({ ...valid, commuteKm: "0" });
    expect(!zero.ok && zero.errors.commuteKm).toBe(
      "The commute distance must be more than 0 km.",
    );
    const huge = parseDraft({ ...valid, commuteKm: "5000" });
    expect(!huge.ok && huge.errors.commuteKm).toMatch(/at most 300 km/);
  });

  it("catches 'children play outside' with no children", () => {
    const result = parseDraft({ ...valid, children: "0" });
    expect(!result.ok && result.errors.outdoorHabits).toMatch(/no children/);
  });

  it("caps household size", () => {
    const result = parseDraft({ ...valid, adults: "21" });
    expect(!result.ok && result.errors.adults).toBe("Enter at most 20 adults.");
  });

  it("round-trips through draftFromProfile", () => {
    const first = parseDraft(valid);
    if (!first.ok) throw new Error("expected valid");
    expect(parseDraft(draftFromProfile(first.profile))).toEqual(first);
  });
});

describe("descriptions", () => {
  it("describes the household and commute in plain words", () => {
    const profile = SAMPLE_PROFILES[0].profile;
    expect(describeHousehold(profile)).toBe("2 adults, 2 children");
    expect(describeCommute(profile)).toBe(
      "Metro or local train, 12 km each way",
    );
    expect(describeCommute(SAMPLE_PROFILES[1].profile)).toBe(
      "No daily commute",
    );
  });
});

describe("parseStoredProfile", () => {
  it("accepts a valid saved profile", () => {
    const profile = SAMPLE_PROFILES[2].profile;
    expect(parseStoredProfile(JSON.stringify(profile))).toEqual(profile);
  });

  it("ignores missing, corrupt or tampered data", () => {
    expect(parseStoredProfile(null)).toBeNull();
    expect(parseStoredProfile("{oops")).toBeNull();
    expect(
      parseStoredProfile(
        JSON.stringify({ ...SAMPLE_PROFILES[0].profile, adults: 999 }),
      ),
    ).toBeNull();
    expect(
      parseStoredProfile(
        JSON.stringify({ ...SAMPLE_PROFILES[0].profile, version: 2 }),
      ),
    ).toBeNull();
  });
});

describe("sample profiles", () => {
  it("are valid, in India and match the PRD personas", () => {
    expect(SAMPLE_PROFILES.map((s) => s.id)).toEqual([
      "parent-delhi",
      "senior-kolkata",
      "commuter-noida",
    ]);
    for (const sample of SAMPLE_PROFILES) {
      expect(profileSchema.safeParse(sample.profile).success).toBe(true);
      expect(isInIndia(sample.location)).toBe(true);
    }
    const [parent, senior, commuter] = SAMPLE_PROFILES.map((s) => s.profile);
    expect(parent.children).toBe(2);
    expect(senior.seniors).toBeGreaterThan(0);
    expect(senior.outdoorHabits).toContain("morning-exercise");
    expect(commuter.commuteMode).toBe("car");
  });

  it("are all different from each other (personalisation needs different inputs)", () => {
    const keys = SAMPLE_PROFILES.map((s) => JSON.stringify(s.profile));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
