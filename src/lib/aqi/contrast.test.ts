import { describe, expect, it } from "vitest";

import { AQI_CATEGORIES } from "./naqi";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("AQI badge colours", () => {
  it.each(AQI_CATEGORIES.map((c) => [c.label, c] as const))(
    "%s meets WCAG AA contrast (4.5:1)",
    (_label, category) => {
      expect(
        contrast(category.color, category.textColor),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );
});
