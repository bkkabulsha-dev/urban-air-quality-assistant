import { describe, expect, it, vi } from "vitest";

import {
  fetchCpcbRecords,
  parseCpcbRecords,
  parseIstTimestamp,
  type CpcbRecord,
} from "./cpcb";
import { SourceError } from "./errors";

function record(overrides: Partial<CpcbRecord>): CpcbRecord {
  return {
    country: "India",
    state: "Delhi",
    city: "Delhi",
    station: "Anand Vihar, Delhi - DPCC",
    last_update: "28-11-2026 10:00:00",
    latitude: "28.650381",
    longitude: "77.302427",
    pollutant_id: "PM2.5",
    min_value: "150",
    max_value: "420",
    avg_value: "312",
    ...overrides,
  };
}

describe("parseIstTimestamp", () => {
  it("reads dd-mm-yyyy IST and converts to UTC", () => {
    expect(parseIstTimestamp("28-11-2026 10:00:00")).toBe(
      "2026-11-28T04:30:00.000Z",
    );
  });

  it("also accepts yyyy-mm-dd", () => {
    expect(parseIstTimestamp("2026-11-28 10:00:00")).toBe(
      "2026-11-28T04:30:00.000Z",
    );
  });

  it("returns null for junk", () => {
    expect(parseIstTimestamp("yesterday")).toBeNull();
    expect(parseIstTimestamp("28-13-2026 10:00:00")).toBeNull();
  });
});

describe("parseCpcbRecords", () => {
  const records = [
    record({ pollutant_id: "PM2.5", avg_value: "312" }),
    record({ pollutant_id: "PM10", avg_value: "240" }),
    record({ pollutant_id: "NO2", avg_value: "NA" }),
    record({ pollutant_id: "OZONE", avg_value: "45" }),
    record({ pollutant_id: "CO", avg_value: "60" }),
    record({
      station: "Bandra Kurla Complex, Mumbai - MPCB",
      city: "Mumbai",
      state: "Maharashtra",
      latitude: "19.0631",
      longitude: "72.8618",
      pollutant_id: "PM10",
      pollutant_avg: "95", // older field name
      avg_value: undefined,
    }),
  ];

  it("groups pollutant rows into one station each", () => {
    const stations = parseCpcbRecords(records, "subIndex");
    expect(stations).toHaveLength(2);
    const delhi = stations.find((s) => s.city === "Delhi");
    expect(delhi?.readings.map((r) => r.id).sort()).toEqual([
      "co",
      "o3",
      "pm10",
      "pm25",
    ]);
    expect(delhi?.latitude).toBeCloseTo(28.650381);
    expect(delhi?.updatedAt).toBe("2026-11-28T04:30:00.000Z");
  });

  it("skips NA values instead of inventing them", () => {
    const [delhi] = parseCpcbRecords(records, "subIndex");
    expect(delhi.readings.find((r) => r.id === "no2")).toBeUndefined();
  });

  it("treats values as sub-indices or concentrations as told", () => {
    const asIndex = parseCpcbRecords(
      [record({ pollutant_id: "PM10", avg_value: "200" })],
      "subIndex",
    );
    expect(asIndex[0].readings[0]).toMatchObject({
      subIndex: 200,
      concentration: 250,
    });

    const asConc = parseCpcbRecords(
      [record({ pollutant_id: "PM10", avg_value: "250" })],
      "concentration",
    );
    expect(asConc[0].readings[0]).toMatchObject({
      subIndex: 200,
      concentration: 250,
    });
  });

  it("drops rows without usable coordinates or time", () => {
    const stations = parseCpcbRecords(
      [
        record({ latitude: "NA" }),
        record({ last_update: "not a date" }),
        record({ latitude: "0", longitude: "0" }),
      ],
      "subIndex",
    );
    expect(stations).toEqual([]);
  });
});

describe("fetchCpcbRecords", () => {
  const okPage = (records: CpcbRecord[], total: number) =>
    new Response(JSON.stringify({ total, records }), { status: 200 });

  it("downloads every page", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(okPage([record({})], 1500))
      .mockResolvedValueOnce(okPage([record({ pollutant_id: "PM10" })], 1500));

    const result = await fetchCpcbRecords({ apiKey: "test-key", fetchFn });
    expect(result).toHaveLength(2);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(String(fetchFn.mock.calls[1][0])).toContain("offset=1000");
  });

  it("turns HTTP errors into safe messages without the key", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("", { status: 403 }));
    const error = await fetchCpcbRecords({
      apiKey: "secret-key",
      fetchFn,
    }).catch((e) => e);
    expect(error).toBeInstanceOf(SourceError);
    expect(error.message).toBe("API key was rejected");
    expect(error.message).not.toContain("secret-key");
  });

  it("reports network failures and timeouts", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchCpcbRecords({ apiKey: "k", fetchFn })).rejects.toThrow(
      "Could not connect",
    );
  });

  it("rejects an empty dataset", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(okPage([], 0));
    await expect(fetchCpcbRecords({ apiKey: "k", fetchFn })).rejects.toThrow(
      SourceError,
    );
  });
});
