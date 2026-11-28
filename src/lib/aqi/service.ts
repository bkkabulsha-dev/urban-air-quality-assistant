/**
 * Turns a location into a live AQI result: CPCB first, OpenAQ as backup,
 * and an honest "unavailable" result if both fail. No number is ever made up.
 */
import { withDistance } from "../geo";
import { CPCB_SOURCE } from "./cpcb";
import { SourceError } from "./errors";
import { categoryFor, computeAqi } from "./naqi";
import { OPENAQ_SOURCE } from "./openaq";
import type {
  AqiResult,
  AqiSuccess,
  GeoPoint,
  ResolvedLocation,
  SourceAttempt,
  StationReading,
} from "./types";

/** Readings older than this are labelled stale (PRD data rule 6). */
export const STALE_AFTER_MINUTES = 180;
/** Prefer stations that reported within this window. */
const FRESH_PREFERENCE_MINUTES = 6 * 60;
/** Above this distance, tell the user the station is far away. */
export const FAR_STATION_KM = 50;

export const UNAVAILABLE_MESSAGE =
  "Live data unavailable. We could not get a reading from CPCB or OpenAQ right now. Please try again in a few minutes.";

export interface AqiDependencies {
  getCpcbStations: () => Promise<StationReading[]>;
  getOpenAqStation: (point: GeoPoint) => Promise<StationReading | null>;
  now?: () => Date;
}

function ageMinutes(updatedAt: string, now: Date): number {
  const diff = now.getTime() - new Date(updatedAt).getTime();
  return Math.max(0, Math.round(diff / 60_000));
}

/**
 * Nearest station that has a valid CPCB-style AQI (3+ pollutants including
 * PM). Recently updated stations win over closer ones that have gone quiet.
 */
export function pickNearestStation(
  stations: readonly StationReading[],
  point: GeoPoint,
  now: Date,
): (StationReading & { distanceKm: number }) | null {
  const valid = withDistance(stations, point).filter(
    (s) => computeAqi(s.readings)?.meetsCpcbMinimum,
  );
  const fresh = valid.find(
    (s) => ageMinutes(s.updatedAt, now) <= FRESH_PREFERENCE_MINUTES,
  );
  return fresh ?? valid[0] ?? null;
}

function buildSuccess(
  station: StationReading & { distanceKm: number },
  location: ResolvedLocation,
  source: typeof CPCB_SOURCE | typeof OPENAQ_SOURCE,
  isFallback: boolean,
  now: Date,
  notices: string[],
): AqiSuccess | null {
  const result = computeAqi(station.readings);
  if (!result) return null;

  const age = ageMinutes(station.updatedAt, now);
  const allNotices = [...notices];
  if (!result.meetsCpcbMinimum) {
    allNotices.push(
      "This station reports fewer than 3 pollutants, so the AQI is an estimate.",
    );
  }
  if (station.distanceKm > FAR_STATION_KM) {
    allNotices.push(
      `The nearest station with data is ${Math.round(station.distanceKm)} km away, so air where you are may differ.`,
    );
  }

  return {
    status: "ok",
    aqi: result.aqi,
    category: categoryFor(result.aqi).key,
    dominantPollutant: result.dominantPollutant,
    meetsCpcbMinimum: result.meetsCpcbMinimum,
    pollutants: station.readings,
    station: {
      name: station.name,
      city: station.city,
      state: station.state,
      latitude: station.latitude,
      longitude: station.longitude,
      distanceKm: Math.round(station.distanceKm * 10) / 10,
    },
    source: { ...source, isFallback },
    updatedAt: station.updatedAt,
    ageMinutes: age,
    isStale: age > STALE_AFTER_MINUTES,
    location,
    notices: allNotices,
  };
}

function reasonFrom(error: unknown): string {
  return error instanceof SourceError ? error.message : "Request failed";
}

export async function getAirQuality(
  location: ResolvedLocation,
  deps: AqiDependencies,
): Promise<AqiResult> {
  const now = deps.now?.() ?? new Date();
  const attempts: SourceAttempt[] = [];

  try {
    const stations = await deps.getCpcbStations();
    const station = pickNearestStation(stations, location, now);
    const success =
      station && buildSuccess(station, location, CPCB_SOURCE, false, now, []);
    if (success) return success;
    attempts.push({
      source: "cpcb",
      reason: "No CPCB station with enough data was found",
    });
  } catch (error) {
    attempts.push({ source: "cpcb", reason: reasonFrom(error) });
  }

  try {
    const found = await deps.getOpenAqStation(location);
    if (found) {
      const station = withDistance([found], location)[0];
      const success = buildSuccess(
        station,
        location,
        OPENAQ_SOURCE,
        true,
        now,
        [
          "Official CPCB data could not be loaded, so this reading comes from the OpenAQ backup.",
          "The AQI is worked out from the latest hourly readings.",
        ],
      );
      if (success) return success;
    }
    attempts.push({
      source: "openaq",
      reason: "No OpenAQ station with recent data within 25 km",
    });
  } catch (error) {
    attempts.push({ source: "openaq", reason: reasonFrom(error) });
  }

  return {
    status: "unavailable",
    message: UNAVAILABLE_MESSAGE,
    location,
    attempts,
  };
}
