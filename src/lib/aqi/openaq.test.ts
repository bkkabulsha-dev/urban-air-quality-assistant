import { describe, expect, it, vi } from "vitest";

import {
  fetchNearestOpenAqStation,
  toStandardUnit,
  toStationReading,
  type OpenAqLocation,
} from "./openaq";

const NOW = new Date("2026-11-28T06:00:00Z");

function location(
  id: number,
  lat: number,
  lon: number,
  last = "2026-11-28T05:00:00Z",
): OpenAqLocation {
  return {
    id,
    name: `Station ${id}`,
    locality: "Delhi",
    coordinates: { latitude: lat, longitude: lon },
    datetimeLast: { utc: last },
    sensors: [
      { id: id * 10 + 1, parameter: { name: "pm25", units: "µg/m³" } },
      { id: id * 10 + 2, parameter: { name: "pm10", units: "µg/m³" } },
      { id: id * 10 + 3, parameter: { name: "no2", units: "ppb" } },
    ],
  };
}

const latest = (id: number) => [
  {
    sensorsId: id * 10 + 1,
    value: 150,
    datetime: { utc: "2026-11-28T05:00:00Z" },
  },
  {
    sensorsId: id * 10 + 2,
    value: 260,
    datetime: { utc: "2026-11-28T05:00:00Z" },
  },
  {
    sensorsId: id * 10 + 3,
    value: 40,
    datetime: { utc: "2026-11-28T04:00:00Z" },
  },
];

describe("toStandardUnit", () => {
  it("keeps µg/m³ as is, including the Greek mu spelling", () => {
    expect(toStandardUnit("pm25", 42, "µg/m³")).toBe(42);
    expect(toStandardUnit("pm25", 42, "μg/m³")).toBe(42);
  });

  it("converts ppb and ppm gases to µg/m³", () => {
    expect(toStandardUnit("no2", 40, "ppb")).toBeCloseTo(75.27, 1);
    expect(toStandardUnit("o3", 0.05, "ppm")).toBeCloseTo(98.15, 1);
  });

  it("expresses CO in mg/m³", () => {
    expect(toStandardUnit("co", 1, "ppm")).toBeCloseTo(1.146, 2);
    expect(toStandardUnit("co", 1500, "µg/m³")).toBe(1.5);
  });

  it("returns null for units it does not know", () => {
    expect(toStandardUnit("pm25", 3, "particles/cm³")).toBeNull();
  });
});

describe("toStationReading", () => {
  it("maps sensors to pollutants and uses the newest time", () => {
    const station = toStationReading(location(1, 28.6, 77.2), latest(1));
    expect(station?.readings.map((r) => r.id)).toEqual(["pm25", "pm10", "no2"]);
    expect(station?.updatedAt).toBe("2026-11-28T05:00:00.000Z");
  });

  it("ignores null and negative values", () => {
    const station = toStationReading(location(1, 28.6, 77.2), [
      { sensorsId: 11, value: null, datetime: { utc: "2026-11-28T05:00:00Z" } },
      { sensorsId: 12, value: -5, datetime: { utc: "2026-11-28T05:00:00Z" } },
    ]);
    expect(station).toBeNull();
  });
});

describe("fetchNearestOpenAqStation", () => {
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200 });

  it("sends the key in the X-API-Key header and picks the nearest fresh location", async () => {
    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/locations?")) {
        return json({
          results: [
            location(2, 28.9, 77.6), // farther
            location(1, 28.62, 77.21), // nearest
            location(3, 28.61, 77.2, "2026-11-20T00:00:00Z"), // nearest but silent for a week
          ],
        });
      }
      const id = Number(url.match(/locations\/(\d+)\/latest/)?.[1]);
      return json({ results: latest(id) });
    });

    const station = await fetchNearestOpenAqStation(
      { latitude: 28.6139, longitude: 77.209 },
      { apiKey: "test-key", fetchFn, now: NOW },
    );

    expect(station?.stationId).toBe("openaq:1");
    const init = fetchFn.mock.calls[0][1];
    expect(new Headers(init?.headers).get("X-API-Key")).toBe("test-key");
    expect(String(fetchFn.mock.calls[0][0])).toContain(
      "coordinates=28.6139%2C77.209",
    );
  });

  it("returns null when nothing nearby has data", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => json({ results: [] }));
    await expect(
      fetchNearestOpenAqStation(
        { latitude: 20, longitude: 80 },
        { apiKey: "k", fetchFn, now: NOW },
      ),
    ).resolves.toBeNull();
  });

  it("throws a safe error when the key is rejected", async () => {
    const fetchFn = vi.fn<typeof fetch>(
      async () => new Response("", { status: 401 }),
    );
    await expect(
      fetchNearestOpenAqStation(
        { latitude: 20, longitude: 80 },
        { apiKey: "k", fetchFn, now: NOW },
      ),
    ).rejects.toThrow("API key was rejected");
  });
});
