import type { GeoPoint } from "./aqi/types";

const EARTH_RADIUS_KM = 6371;

/** Great-circle distance between two points, in kilometres. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** A generous bounding box around India, including the islands. */
export const INDIA_BOUNDS = {
  minLatitude: 6,
  maxLatitude: 37.6,
  minLongitude: 68,
  maxLongitude: 97.6,
} as const;

export function isInIndia(point: GeoPoint): boolean {
  return (
    point.latitude >= INDIA_BOUNDS.minLatitude &&
    point.latitude <= INDIA_BOUNDS.maxLatitude &&
    point.longitude >= INDIA_BOUNDS.minLongitude &&
    point.longitude <= INDIA_BOUNDS.maxLongitude
  );
}

/** Rounds coordinates (2 decimals is about 1 km) so nearby requests share a cache entry. */
export function roundPoint(point: GeoPoint, digits = 2): GeoPoint {
  const factor = 10 ** digits;
  return {
    latitude: Math.round(point.latitude * factor) / factor,
    longitude: Math.round(point.longitude * factor) / factor,
  };
}

export function withDistance<T extends GeoPoint>(
  items: readonly T[],
  from: GeoPoint,
): (T & { distanceKm: number })[] {
  return items
    .map((item) => ({ ...item, distanceKm: haversineKm(from, item) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
