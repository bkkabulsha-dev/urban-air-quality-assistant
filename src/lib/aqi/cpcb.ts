/**
 * CPCB real-time AQI via data.gov.in (primary source).
 * Dataset: https://data.gov.in/resource/real-time-air-quality-index-various-locations
 *
 * Each record is one pollutant at one station, so records are grouped by
 * station. Timestamps are Indian Standard Time ("dd-mm-yyyy hh:mm:ss").
 */
import { z } from "zod";

import {
  describeHttpStatus,
  fetchWithTimeout,
  SourceError,
  type FetchFn,
} from "./errors";
import { readingFromConcentration, readingFromSubIndex } from "./naqi";
import type { PollutantId, PollutantReading, StationReading } from "./types";

export const CPCB_RESOURCE_ID = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69";
const CPCB_API_URL = `https://api.data.gov.in/resource/${CPCB_RESOURCE_ID}`;
export const CPCB_SOURCE = {
  id: "cpcb",
  name: "CPCB (Central Pollution Control Board) via data.gov.in",
  url: "https://data.gov.in/resource/real-time-air-quality-index-various-locations",
} as const;

/**
 * The dataset's min/max/avg values are per-pollutant NAQI sub-indices, not
 * concentrations. Checked against live data on 28 Nov 2026: CO values ran
 * 5-163 (median 40), impossible as mg/m³ but normal as sub-indices, and no
 * value of any pollutant exceeded 500.
 */
export const CPCB_VALUE_KIND: "subIndex" | "concentration" = "subIndex";

const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

const POLLUTANT_MAP: Record<string, PollutantId> = {
  "PM2.5": "pm25",
  PM25: "pm25",
  PM10: "pm10",
  NO2: "no2",
  SO2: "so2",
  CO: "co",
  OZONE: "o3",
  O3: "o3",
  NH3: "nh3",
};

const looseValue = z.union([z.string(), z.number()]).nullish();

const recordSchema = z
  .object({
    state: looseValue,
    city: looseValue,
    station: looseValue,
    last_update: looseValue,
    latitude: looseValue,
    longitude: looseValue,
    pollutant_id: looseValue,
    avg_value: looseValue,
    pollutant_avg: looseValue,
  })
  .loose();

export type CpcbRecord = z.infer<typeof recordSchema>;

const responseSchema = z
  .object({
    records: z.array(recordSchema),
    total: z.union([z.number(), z.string()]).optional(),
  })
  .loose();

/** Parses "28-11-2026 10:00:00" (IST) into an ISO timestamp (UTC). */
export function parseIstTimestamp(value: string): string | null {
  const match = value
    .trim()
    .match(
      /^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/,
    );
  if (!match) return null;
  const [, a, b, c, hh, mm, ss = "0"] = match;
  // Accept both dd-mm-yyyy and yyyy-mm-dd.
  const [year, month, day] = a.length === 4 ? [a, b, c] : [c, b, a];
  const utcMs =
    Date.UTC(+year, +month - 1, +day, +hh, +mm, +ss) - 5.5 * 60 * 60 * 1000;
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime()) || +month < 1 || +month > 12) return null;
  return date.toISOString();
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(n) ? n : null;
}

function toText(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).replace(/_/g, " ").trim();
  return text && text.toUpperCase() !== "NA" ? text : undefined;
}

/** Groups raw records into stations with readings in standard units. */
export function parseCpcbRecords(
  records: readonly CpcbRecord[],
  valueKind: "subIndex" | "concentration" = CPCB_VALUE_KIND,
): StationReading[] {
  const stations = new Map<string, StationReading>();

  for (const record of records) {
    const name = toText(record.station);
    const latitude = toNumber(record.latitude);
    const longitude = toNumber(record.longitude);
    const updatedAt =
      typeof record.last_update === "string"
        ? parseIstTimestamp(record.last_update)
        : null;
    if (!name || latitude === null || longitude === null || !updatedAt) {
      continue;
    }
    if (latitude === 0 && longitude === 0) continue;

    let station = stations.get(name);
    if (!station) {
      station = {
        stationId: `cpcb:${name}`,
        name,
        city: toText(record.city),
        state: toText(record.state),
        latitude,
        longitude,
        updatedAt,
        readings: [],
      };
      stations.set(name, station);
    } else if (updatedAt > station.updatedAt) {
      station.updatedAt = updatedAt;
    }

    const pollutantKey = String(record.pollutant_id ?? "")
      .trim()
      .toUpperCase();
    const id = POLLUTANT_MAP[pollutantKey];
    const value = toNumber(record.avg_value ?? record.pollutant_avg);
    if (!id || value === null || value < 0) continue;
    if (station.readings.some((r) => r.id === id)) continue;

    const reading: PollutantReading =
      valueKind === "subIndex"
        ? readingFromSubIndex(id, value)
        : readingFromConcentration(id, value);
    station.readings.push(reading);
  }

  return [...stations.values()].filter((s) => s.readings.length > 0);
}

interface FetchCpcbOptions {
  apiKey: string;
  fetchFn?: FetchFn;
  timeoutMs?: number;
}

async function fetchPage(
  offset: number,
  { apiKey, fetchFn = fetch, timeoutMs = 10_000 }: FetchCpcbOptions,
): Promise<z.infer<typeof responseSchema>> {
  const params = new URLSearchParams({
    "api-key": apiKey,
    format: "json",
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  const response = await fetchWithTimeout(
    "cpcb",
    fetchFn,
    `${CPCB_API_URL}?${params}`,
    { headers: { Accept: "application/json" } },
    timeoutMs,
  );
  if (!response.ok) {
    throw new SourceError("cpcb", describeHttpStatus(response.status));
  }
  const json: unknown = await response.json().catch(() => null);
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) {
    throw new SourceError("cpcb", "The data came back in an unexpected format");
  }
  return parsed.data;
}

/** Downloads every station record (the whole dataset is a few thousand rows). */
export async function fetchCpcbRecords(
  options: FetchCpcbOptions,
): Promise<CpcbRecord[]> {
  const first = await fetchPage(0, options);
  const total = toNumber(first.total) ?? first.records.length;
  const pages = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));

  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
      fetchPage((i + 1) * PAGE_SIZE, options),
    ),
  );
  const records = [first, ...rest].flatMap((page) => page.records);
  if (records.length === 0) {
    throw new SourceError("cpcb", "No station readings were returned");
  }
  return records;
}
