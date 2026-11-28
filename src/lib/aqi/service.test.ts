import { describe, expect, it, vi } from "vitest";

import { SourceError } from "./errors";
import { readingFromSubIndex } from "./naqi";
import {
  getAirQuality,
  pickNearestStation,
  UNAVAILABLE_MESSAGE,
  type AqiDependencies,
} from "./service";
import type { AqiSuccess, PollutantId, StationReading } from "./types";

const NOW = new Date("2026-11-28T06:00:00Z");
const DELHI = {
  label: "New Delhi, Delhi",
  latitude: 28.6139,
  longitude: 77.209,
};
const MUMBAI = {
  label: "Mumbai, Maharashtra",
  latitude: 19.076,
  longitude: 72.8777,
};

function station(
  name: string,
  latitude: number,
  longitude: number,
  subIndices: Partial<Record<PollutantId, number>>,
  updatedAt = "2026-11-28T05:30:00.000Z",
): StationReading {
  return {
    stationId: `cpcb:${name}`,
    name,
    latitude,
    longitude,
    updatedAt,
    readings: Object.entries(subIndices).map(([id, value]) =>
      readingFromSubIndex(id as PollutantId, value as number),
    ),
  };
}

const delhiStation = station("ITO, Delhi", 28.6286, 77.2411, {
  pm25: 320,
  pm10: 250,
  no2: 70,
});
const mumbaiStation = station("Bandra, Mumbai", 19.06, 72.84, {
  pm25: 120,
  pm10: 140,
  o3: 30,
});

function deps(overrides: Partial<AqiDependencies> = {}): AqiDependencies {
  return {
    getCpcbStations: vi.fn(async () => [delhiStation, mumbaiStation]),
    getOpenAqStation: vi.fn(async () => null),
    now: () => NOW,
    ...overrides,
  };
}

describe("pickNearestStation", () => {
  it("never gives a Mumbai user Delhi data", () => {
    expect(
      pickNearestStation([delhiStation, mumbaiStation], MUMBAI, NOW)?.name,
    ).toBe("Bandra, Mumbai");
    expect(
      pickNearestStation([delhiStation, mumbaiStation], DELHI, NOW)?.name,
    ).toBe("ITO, Delhi");
  });

  it("skips stations without enough pollutants for an AQI", () => {
    const thin = station("Nearby thin", 28.614, 77.209, { pm25: 100 });
    expect(pickNearestStation([thin, delhiStation], DELHI, NOW)?.name).toBe(
      "ITO, Delhi",
    );
  });

  it("prefers a fresh station over a closer one that has gone silent", () => {
    const silent = station(
      "Silent",
      28.614,
      77.209,
      { pm25: 50, pm10: 50, no2: 20 },
      "2026-11-20T00:00:00.000Z",
    );
    expect(pickNearestStation([silent, delhiStation], DELHI, NOW)?.name).toBe(
      "ITO, Delhi",
    );
  });
});

describe("getAirQuality", () => {
  it("returns the CPCB reading with source, station and timestamp", async () => {
    const result = (await getAirQuality(DELHI, deps())) as AqiSuccess;
    expect(result.status).toBe("ok");
    expect(result.aqi).toBe(320);
    expect(result.category).toBe("very-poor");
    expect(result.dominantPollutant).toBe("pm25");
    expect(result.source).toMatchObject({ id: "cpcb", isFallback: false });
    expect(result.station.name).toBe("ITO, Delhi");
    expect(result.station.distanceKm).toBeGreaterThan(0);
    expect(result.updatedAt).toBe("2026-11-28T05:30:00.000Z");
    expect(result.ageMinutes).toBe(30);
    expect(result.isStale).toBe(false);
  });

  it("labels readings older than 3 hours as stale", async () => {
    const old = station(
      "ITO, Delhi",
      28.6286,
      77.2411,
      { pm25: 200, pm10: 150, no2: 40 },
      "2026-11-28T02:00:00.000Z",
    );
    const result = (await getAirQuality(
      DELHI,
      deps({ getCpcbStations: async () => [old] }),
    )) as AqiSuccess;
    expect(result.isStale).toBe(true);
    expect(result.ageMinutes).toBe(240);
  });

  it("falls back to OpenAQ when CPCB fails, and says so", async () => {
    const openAq = {
      ...station("OpenAQ Delhi", 28.62, 77.22, { pm25: 280, pm10: 230 }),
      stationId: "openaq:1",
    };
    const result = (await getAirQuality(
      DELHI,
      deps({
        getCpcbStations: async () => {
          throw new SourceError("cpcb", "The service took too long to respond");
        },
        getOpenAqStation: async () => openAq,
      }),
    )) as AqiSuccess;

    expect(result.status).toBe("ok");
    expect(result.source).toMatchObject({ id: "openaq", isFallback: true });
    expect(result.notices.join(" ")).toMatch(/OpenAQ backup/);
    expect(result.notices.join(" ")).toMatch(/fewer than 3 pollutants/);
  });

  it("returns 'unavailable' with no number when every source fails", async () => {
    const result = await getAirQuality(
      DELHI,
      deps({
        getCpcbStations: async () => {
          throw new SourceError("cpcb", "API key was rejected");
        },
        getOpenAqStation: async () => {
          throw new Error("socket hang up with secret details");
        },
      }),
    );

    expect(result.status).toBe("unavailable");
    expect(result).not.toHaveProperty("aqi");
    if (result.status === "unavailable") {
      expect(result.message).toBe(UNAVAILABLE_MESSAGE);
      expect(result.attempts).toEqual([
        { source: "cpcb", reason: "API key was rejected" },
        { source: "openaq", reason: "Request failed" },
      ]);
    }
  });

  it("warns when the nearest station is far away", async () => {
    const remote = { label: "Leh, Ladakh", latitude: 34.15, longitude: 77.58 };
    const result = (await getAirQuality(remote, deps())) as AqiSuccess;
    expect(result.notices.join(" ")).toMatch(/km away/);
  });
});
