import { describe, expect, it } from "vitest";

import { toPlaces, toReverseLabel } from "./geocode";

describe("toPlaces", () => {
  it("builds short labels and keeps only places in India", () => {
    const places = toPlaces([
      {
        lat: "28.5355",
        lon: "77.391",
        name: "Noida",
        address: { city: "Noida", state: "Uttar Pradesh" },
      },
      {
        lat: "22.58",
        lon: "88.41",
        name: "Salt Lake",
        address: {
          suburb: "Salt Lake",
          city: "Bidhannagar",
          state: "West Bengal",
        },
      },
      { lat: "51.5", lon: "-0.12", name: "London" },
    ]);
    expect(places).toEqual([
      { label: "Noida, Uttar Pradesh", latitude: 28.5355, longitude: 77.391 },
      {
        label: "Salt Lake, Bidhannagar, West Bengal",
        latitude: 22.58,
        longitude: 88.41,
      },
    ]);
  });

  it("returns an empty list for unexpected data", () => {
    expect(toPlaces({ error: "oops" })).toEqual([]);
  });
});

describe("toReverseLabel", () => {
  it("uses the locality, city and state", () => {
    expect(
      toReverseLabel({
        lat: "28.57",
        lon: "77.32",
        address: { suburb: "Sector 18", city: "Noida", state: "Uttar Pradesh" },
      }),
    ).toBe("Sector 18, Noida, Uttar Pradesh");
  });

  it("returns null when nothing is found", () => {
    expect(toReverseLabel({ error: "Unable to geocode" })).toBeNull();
  });
});
