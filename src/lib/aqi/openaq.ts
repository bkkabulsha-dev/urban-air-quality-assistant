/**
 * OpenAQ API v3 (backup source). Docs: https://docs.openaq.org
 * The key is sent in the X-API-Key header.
 */
import { z } from "zod";

import {
  describeHttpStatus,
  fetchWithTimeout,
  SourceError,
  type FetchFn,
} from "./errors";
import { computeAqi, readingFromConcentration } from "./naqi";
import { withDistance } from "../geo";
import type {
  GeoPoint,
  PollutantId,
  PollutantReading,
  StationReading,
} from "./types";

const OPENAQ_API_URL = "https://api.openaq.org/v3";
export const OPENAQ_SOURCE = {
  id: "openaq",
  name: "OpenAQ",
  url: "https://openaq.org",
} as const;

/** OpenAQ's maximum search radius, in metres. */
const SEARCH_RADIUS_M = 25_000;
/** How many nearby locations to try before giving up. */
const MAX_LOCATIONS_TRIED = 3;
/** Ignore locations that have not reported for this long. */
const MAX_LOCATION_AGE_MS = 24 * 60 * 60 * 1000;

const PARAMETER_MAP: Record<string, PollutantId> = {
  pm25: "pm25",
  pm10: "pm10",
  no2: "no2",
  so2: "so2",
  co: "co",
  o3: "o3",
  nh3: "nh3",
};

/** Molecular weights (g/mol) for ppm/ppb conversion at 25 °C. */
const MOLECULAR_WEIGHT: Partial<Record<PollutantId, number>> = {
  no2: 46.0055,
  so2: 64.066,
  co: 28.01,
  o3: 47.998,
  nh3: 17.031,
};
const MOLAR_VOLUME = 24.45;

const locationSchema = z
  .object({
    id: z.number(),
    name: z.string().nullish(),
    locality: z.string().nullish(),
    coordinates: z.object({ latitude: z.number(), longitude: z.number() }),
    sensors: z.array(
      z
        .object({
          id: z.number(),
          parameter: z.object({ name: z.string(), units: z.string() }).loose(),
        })
        .loose(),
    ),
    datetimeLast: z.object({ utc: z.string() }).loose().nullish(),
  })
  .loose();

export type OpenAqLocation = z.infer<typeof locationSchema>;

const latestSchema = z
  .object({
    sensorsId: z.number(),
    value: z.number().nullable(),
    datetime: z.object({ utc: z.string() }).loose(),
  })
  .loose();

export type OpenAqLatest = z.infer<typeof latestSchema>;

const listSchema = <T extends z.ZodType>(item: T) =>
  z.object({ results: z.array(item) }).loose();

function normaliseUnit(units: string): string {
  return units
    .toLowerCase()
    .replace(/[µμ]/g, "u")
    .replace(/³/g, "3")
    .replace(/\s/g, "");
}

/**
 * Converts a value to the NAQI standard unit (µg/m³, or mg/m³ for CO).
 * Returns null for units we do not understand.
 */
export function toStandardUnit(
  id: PollutantId,
  value: number,
  units: string,
): number | null {
  const unit = normaliseUnit(units);
  const weight = MOLECULAR_WEIGHT[id];
  let microgramsPerM3: number | null = null;

  if (unit === "ug/m3") microgramsPerM3 = value;
  else if (unit === "mg/m3") microgramsPerM3 = value * 1000;
  else if (unit === "ppm" && weight) {
    microgramsPerM3 = (value * weight * 1000) / MOLAR_VOLUME;
  } else if (unit === "ppb" && weight) {
    microgramsPerM3 = (value * weight) / MOLAR_VOLUME;
  }

  if (microgramsPerM3 === null) return null;
  return id === "co" ? microgramsPerM3 / 1000 : microgramsPerM3;
}

/** Combines a location and its latest values into a station reading. */
export function toStationReading(
  location: OpenAqLocation,
  latest: readonly OpenAqLatest[],
): StationReading | null {
  const sensors = new Map(location.sensors.map((s) => [s.id, s.parameter]));
  const readings: PollutantReading[] = [];
  let updatedAt: string | null = null;

  for (const item of latest) {
    const parameter = sensors.get(item.sensorsId);
    const id = parameter ? PARAMETER_MAP[parameter.name.toLowerCase()] : null;
    if (!parameter || !id || item.value === null || item.value < 0) continue;
    if (readings.some((r) => r.id === id)) continue;

    const concentration = toStandardUnit(id, item.value, parameter.units);
    if (concentration === null) continue;
    readings.push(readingFromConcentration(id, concentration));

    const time = new Date(item.datetime.utc);
    if (!Number.isNaN(time.getTime())) {
      const iso = time.toISOString();
      if (!updatedAt || iso > updatedAt) updatedAt = iso;
    }
  }

  if (readings.length === 0 || !updatedAt) return null;
  return {
    stationId: `openaq:${location.id}`,
    name: location.name ?? `OpenAQ location ${location.id}`,
    city: location.locality ?? undefined,
    latitude: location.coordinates.latitude,
    longitude: location.coordinates.longitude,
    updatedAt,
    readings,
  };
}

interface OpenAqOptions {
  apiKey: string;
  fetchFn?: FetchFn;
  timeoutMs?: number;
  now?: Date;
}

async function getJson<T extends z.ZodType>(
  path: string,
  schema: T,
  { apiKey, fetchFn = fetch, timeoutMs = 8_000 }: OpenAqOptions,
): Promise<z.infer<T>> {
  const response = await fetchWithTimeout(
    "openaq",
    fetchFn,
    `${OPENAQ_API_URL}${path}`,
    { headers: { Accept: "application/json", "X-API-Key": apiKey } },
    timeoutMs,
  );
  if (!response.ok) {
    throw new SourceError("openaq", describeHttpStatus(response.status));
  }
  const json: unknown = await response.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new SourceError(
      "openaq",
      "The data came back in an unexpected format",
    );
  }
  return parsed.data;
}

/**
 * Finds the nearest OpenAQ location (within 25 km) that has enough recent
 * data to compute an AQI.
 */
export async function fetchNearestOpenAqStation(
  point: GeoPoint,
  options: OpenAqOptions,
): Promise<StationReading | null> {
  const params = new URLSearchParams({
    coordinates: `${point.latitude},${point.longitude}`,
    radius: String(SEARCH_RADIUS_M),
    limit: "50",
  });
  const { results } = await getJson(
    `/locations?${params}`,
    listSchema(locationSchema),
    options,
  );

  const now = (options.now ?? new Date()).getTime();
  const candidates = withDistance(
    results
      .filter((l) => {
        const last = l.datetimeLast?.utc;
        return last && now - new Date(last).getTime() <= MAX_LOCATION_AGE_MS;
      })
      .filter((l) =>
        l.sensors.some((s) => {
          const name = s.parameter.name.toLowerCase();
          return name === "pm25" || name === "pm10";
        }),
      )
      .map((l) => ({ ...l, ...l.coordinates })),
    point,
  ).slice(0, MAX_LOCATIONS_TRIED);

  for (const location of candidates) {
    const latest = await getJson(
      `/locations/${location.id}/latest`,
      listSchema(latestSchema),
      options,
    );
    const station = toStationReading(location, latest.results);
    if (station && computeAqi(station.readings)) return station;
  }
  return null;
}
