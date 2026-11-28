import { describe, expect, it } from "vitest";

import {
  AQI_CATEGORIES,
  categoryFor,
  computeAqi,
  concentrationForSubIndex,
  readingFromConcentration,
  readingFromSubIndex,
  subIndexFor,
} from "./naqi";

describe("subIndexFor", () => {
  it.each([
    ["pm25", 0, 0],
    ["pm25", 30, 50],
    ["pm25", 60, 100],
    ["pm25", 90, 200],
    ["pm25", 120, 300],
    ["pm25", 250, 400],
    ["pm10", 100, 100],
    ["pm10", 250, 200],
    ["pm10", 350, 300],
    ["no2", 80, 100],
    ["co", 2, 100],
    ["co", 10, 200],
    ["o3", 168, 200],
    ["so2", 380, 200],
  ] as const)("%s at %d gives %d", (id, concentration, expected) => {
    expect(subIndexFor(id, concentration)).toBeCloseTo(expected, 5);
  });

  it("interpolates linearly inside a band", () => {
    // PM2.5 75 sits halfway between 60 (100) and 90 (200).
    expect(subIndexFor("pm25", 75)).toBeCloseTo(150, 5);
  });

  it("clamps very high values at 500", () => {
    expect(subIndexFor("pm25", 999)).toBe(500);
  });

  it("rejects negative or non-numeric values", () => {
    expect(() => subIndexFor("pm25", -1)).toThrow(RangeError);
    expect(() => subIndexFor("pm10", Number.NaN)).toThrow(RangeError);
  });

  it("round-trips with concentrationForSubIndex", () => {
    for (const c of [5, 45, 72, 110, 200, 300]) {
      expect(
        concentrationForSubIndex("pm25", subIndexFor("pm25", c)),
      ).toBeCloseTo(c, 5);
    }
  });
});

describe("readings", () => {
  it("uses mg/m³ for CO and µg/m³ for the rest", () => {
    expect(readingFromConcentration("co", 1.5).unit).toBe("mg/m³");
    expect(readingFromConcentration("pm25", 40).unit).toBe("µg/m³");
  });

  it("converts a published sub-index back to a concentration", () => {
    const reading = readingFromSubIndex("pm10", 200);
    expect(reading.concentration).toBe(250);
    expect(reading.subIndex).toBe(200);
  });
});

describe("computeAqi", () => {
  it("takes the highest sub-index and names the dominant pollutant", () => {
    const result = computeAqi([
      { id: "pm25", subIndex: 312.4 },
      { id: "pm10", subIndex: 240 },
      { id: "no2", subIndex: 60 },
    ]);
    expect(result).toEqual({
      aqi: 312,
      dominantPollutant: "pm25",
      meetsCpcbMinimum: true,
    });
  });

  it("returns null without any PM2.5 or PM10 reading", () => {
    expect(
      computeAqi([
        { id: "no2", subIndex: 80 },
        { id: "o3", subIndex: 40 },
        { id: "co", subIndex: 30 },
      ]),
    ).toBeNull();
  });

  it("flags readings with fewer than 3 pollutants", () => {
    expect(computeAqi([{ id: "pm25", subIndex: 90 }])?.meetsCpcbMinimum).toBe(
      false,
    );
  });
});

describe("categoryFor", () => {
  it.each([
    [0, "Good"],
    [50, "Good"],
    [51, "Satisfactory"],
    [100, "Satisfactory"],
    [101, "Moderate"],
    [200, "Moderate"],
    [201, "Poor"],
    [300, "Poor"],
    [301, "Very Poor"],
    [400, "Very Poor"],
    [401, "Severe"],
    [500, "Severe"],
  ])("AQI %d is %s", (aqi, label) => {
    expect(categoryFor(aqi).label).toBe(label);
  });

  it("gives every band a colour, a text colour and advice", () => {
    for (const category of AQI_CATEGORIES) {
      expect(category.color).toMatch(/^#[0-9A-F]{6}$/i);
      expect(category.textColor).toMatch(/^#[0-9A-F]{6}$/i);
      expect(category.advice.length).toBeGreaterThan(10);
    }
  });
});
