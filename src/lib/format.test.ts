import { describe, expect, it } from "vitest";

import { formatAge, formatConcentration, formatIst } from "./format";

describe("formatIst", () => {
  it("shows the time in Indian Standard Time", () => {
    const text = formatIst("2026-11-28T04:30:00.000Z");
    expect(text).toMatch(/28 Nov 2026/);
    expect(text).toMatch(/10:00\s?am/i);
    expect(text).toMatch(/IST$/);
  });

  it("handles bad input", () => {
    expect(formatIst("nope")).toBe("Unknown time");
  });
});

describe("formatAge", () => {
  it.each([
    [0, "just now"],
    [45, "45 min ago"],
    [60, "1 h ago"],
    [190, "3 h 10 min ago"],
    [3000, "2 days ago"],
  ])("%d minutes reads as %s", (minutes, text) => {
    expect(formatAge(minutes)).toBe(text);
  });
});

describe("formatConcentration", () => {
  it("rounds large values and keeps one decimal for small ones", () => {
    expect(formatConcentration(112.4)).toBe("112");
    expect(formatConcentration(1.46)).toBe("1.5");
  });
});
