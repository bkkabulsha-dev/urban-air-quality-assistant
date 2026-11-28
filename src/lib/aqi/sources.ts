/**
 * Live source adapters with Next.js caching. Server only: this is the one
 * place that reads the AQI API keys.
 *
 * Successful readings are cached for 15 minutes (the "aqi" profile in
 * next.config.ts). Failures are cached for about a minute, so a source that is
 * down is not hammered (and users don't wait on its timeout) on every request.
 * Failures are returned as values, not thrown, because errors lose their
 * details when they cross a cache boundary.
 */
import "server-only";

import { cacheLife } from "next/cache";

import { roundPoint } from "../geo";
import { fetchCpcbRecords, parseCpcbRecords } from "./cpcb";
import { SourceError } from "./errors";
import { fetchNearestOpenAqStation } from "./openaq";
import type { AqiDependencies } from "./service";
import type { GeoPoint, SourceId, StationReading } from "./types";

type Outcome<T> = { ok: true; value: T } | { ok: false; reason: string };

const FAILURE_CACHE = { stale: 30, revalidate: 60, expire: 120 } as const;

function failure(error: unknown): { ok: false; reason: string } {
  cacheLife(FAILURE_CACHE);
  return {
    ok: false,
    reason: error instanceof SourceError ? error.message : "Request failed",
  };
}

async function cachedCpcbStations(): Promise<Outcome<StationReading[]>> {
  "use cache: remote";
  try {
    const apiKey = process.env.DATA_GOV_IN_API_KEY ?? "";
    const records = await fetchCpcbRecords({ apiKey });
    const value = parseCpcbRecords(records);
    cacheLife("aqi");
    return { ok: true, value };
  } catch (error) {
    return failure(error);
  }
}

async function cachedOpenAqStation(
  latitude: number,
  longitude: number,
): Promise<Outcome<StationReading | null>> {
  "use cache: remote";
  try {
    const apiKey = process.env.OPENAQ_API_KEY ?? "";
    const value = await fetchNearestOpenAqStation(
      { latitude, longitude },
      { apiKey },
    );
    cacheLife("aqi");
    return { ok: true, value };
  } catch (error) {
    return failure(error);
  }
}

function unwrap<T>(source: SourceId, outcome: Outcome<T>): T {
  if (!outcome.ok) throw new SourceError(source, outcome.reason);
  return outcome.value;
}

function requireKey(source: SourceId, name: string) {
  if (!process.env[name]?.trim()) {
    throw new SourceError(source, `${name} is not set up in .env.local`);
  }
}

export const liveSources: AqiDependencies = {
  getCpcbStations: async () => {
    requireKey("cpcb", "DATA_GOV_IN_API_KEY");
    return unwrap("cpcb", await cachedCpcbStations());
  },
  getOpenAqStation: async (point: GeoPoint) => {
    requireKey("openaq", "OPENAQ_API_KEY");
    const rounded = roundPoint(point);
    return unwrap(
      "openaq",
      await cachedOpenAqStation(rounded.latitude, rounded.longitude),
    );
  },
};
