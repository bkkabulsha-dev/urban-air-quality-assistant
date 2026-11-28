/**
 * Parsing helpers for OpenStreetMap Nominatim (free, no key).
 * Usage policy: https://operations.osmfoundation.org/policies/nominatim/
 */
import { z } from "zod";

import { isInIndia } from "./geo";
import type { ResolvedLocation } from "./aqi/types";

const addressSchema = z
  .object({
    city: z.string().optional(),
    town: z.string().optional(),
    village: z.string().optional(),
    suburb: z.string().optional(),
    city_district: z.string().optional(),
    county: z.string().optional(),
    state_district: z.string().optional(),
    state: z.string().optional(),
  })
  .loose();

const placeSchema = z
  .object({
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    name: z.string().optional(),
    display_name: z.string().optional(),
    address: addressSchema.optional(),
  })
  .loose();

export const searchResponseSchema = z.array(placeSchema);
export const reverseResponseSchema = placeSchema;

type NominatimPlace = z.infer<typeof placeSchema>;

/** Short, readable label such as "Noida, Uttar Pradesh". */
export function placeLabel(place: NominatimPlace): string {
  const a = place.address ?? {};
  const locality =
    place.name ||
    a.suburb ||
    a.city ||
    a.town ||
    a.village ||
    a.city_district ||
    a.county ||
    a.state_district;
  const city = a.city || a.town || a.village || a.state_district;
  const parts = [locality, city !== locality ? city : undefined, a.state];
  const label = parts.filter(Boolean).join(", ");
  return (
    label ||
    place.display_name?.split(",").slice(0, 2).join(",") ||
    "Selected location"
  );
}

export function toPlaces(json: unknown): ResolvedLocation[] {
  const parsed = searchResponseSchema.safeParse(json);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  return parsed.data
    .map((place) => ({
      label: placeLabel(place),
      latitude: place.lat,
      longitude: place.lon,
    }))
    .filter((p) => isInIndia(p))
    .filter((p) => (seen.has(p.label) ? false : (seen.add(p.label), true)));
}

/** Reverse geocoding wants a locality-level name, not a house address. */
export function toReverseLabel(json: unknown): string | null {
  const parsed = reverseResponseSchema.safeParse(json);
  if (!parsed.success) return null;
  const a = parsed.data.address ?? {};
  const locality = a.suburb || a.city_district;
  const city = a.city || a.town || a.village || a.county || a.state_district;
  const label = [locality, city, a.state].filter(Boolean).join(", ");
  return label || null;
}
