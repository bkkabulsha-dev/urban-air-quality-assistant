import { describe, expect, it } from "vitest";

import { haversineKm, isInIndia, roundPoint, withDistance } from "./geo";

const DELHI = { latitude: 28.6139, longitude: 77.209 };
const MUMBAI = { latitude: 19.076, longitude: 72.8777 };
const NOIDA = { latitude: 28.5355, longitude: 77.391 };

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(DELHI, DELHI)).toBe(0);
  });

  it("measures Delhi to Mumbai at about 1,150 km", () => {
    expect(haversineKm(DELHI, MUMBAI)).toBeGreaterThan(1100);
    expect(haversineKm(DELHI, MUMBAI)).toBeLessThan(1200);
  });
});

describe("withDistance", () => {
  it("sorts places nearest first", () => {
    const sorted = withDistance(
      [
        { name: "Mumbai", ...MUMBAI },
        { name: "Noida", ...NOIDA },
      ],
      DELHI,
    );
    expect(sorted.map((s) => s.name)).toEqual(["Noida", "Mumbai"]);
    expect(sorted[0].distanceKm).toBeLessThan(25);
  });
});

describe("isInIndia", () => {
  it("accepts Indian cities, including the far north-east and islands", () => {
    expect(isInIndia(DELHI)).toBe(true);
    expect(isInIndia({ latitude: 11.62, longitude: 92.72 })).toBe(true); // Port Blair
    expect(isInIndia({ latitude: 27.1, longitude: 93.6 })).toBe(true); // Itanagar
  });

  it("rejects points far outside India", () => {
    expect(isInIndia({ latitude: 51.5, longitude: -0.12 })).toBe(false); // London
    expect(isInIndia({ latitude: 0, longitude: 0 })).toBe(false);
  });
});

describe("roundPoint", () => {
  it("rounds to 2 decimals by default", () => {
    expect(roundPoint({ latitude: 28.61394, longitude: 77.20902 })).toEqual({
      latitude: 28.61,
      longitude: 77.21,
    });
  });
});
