/** Nominatim requests, cached for a day (place names rarely change). */
import "server-only";

import { cacheLife } from "next/cache";

import { roundPoint } from "./geo";
import { toPlaces, toReverseLabel } from "./geocode";
import type { GeoPoint, ResolvedLocation } from "./aqi/types";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org";
// Nominatim asks every app to identify itself. No personal details here.
const HEADERS = {
  "User-Agent": "UrbanAirQualityAssistant/0.1 (hackathon prototype)",
  "Accept-Language": "en",
  Accept: "application/json",
};

export class GeocodeError extends Error {}

async function getJson(
  path: string,
  params: URLSearchParams,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${NOMINATIM_URL}${path}?${params}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new GeocodeError("Place search is not reachable right now");
  }
  if (!response.ok) {
    throw new GeocodeError("Place search is busy; please try again shortly");
  }
  return response.json();
}

async function cachedSearch(query: string): Promise<ResolvedLocation[]> {
  "use cache: remote";
  cacheLife("days");
  const json = await getJson(
    "/search",
    new URLSearchParams({
      q: query,
      format: "jsonv2",
      countrycodes: "in",
      addressdetails: "1",
      limit: "5",
    }),
  );
  return toPlaces(json);
}

async function cachedReverse(
  latitude: number,
  longitude: number,
): Promise<string | null> {
  "use cache: remote";
  cacheLife("days");
  const json = await getJson(
    "/reverse",
    new URLSearchParams({
      lat: String(latitude),
      lon: String(longitude),
      format: "jsonv2",
      zoom: "14",
      addressdetails: "1",
    }),
  );
  return toReverseLabel(json);
}

export function searchPlaces(query: string): Promise<ResolvedLocation[]> {
  return cachedSearch(query.trim().toLowerCase());
}

/** Best-effort name for a coordinate; never blocks the AQI reading. */
export async function labelForPoint(point: GeoPoint): Promise<string> {
  const rounded = roundPoint(point, 3);
  try {
    return (
      (await cachedReverse(rounded.latitude, rounded.longitude)) ??
      "Your location"
    );
  } catch {
    return "Your location";
  }
}
