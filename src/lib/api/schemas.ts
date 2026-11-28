import { z } from "zod";

import { profileSchema } from "@/lib/profile/schema";

// Strip control characters and collapse spaces in free text.
export const cleanText = (max: number) =>
  z
    .string()
    .transform((s) =>
      s
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .pipe(z.string().min(2).max(max));

export const aqiQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    label: cleanText(120).optional(),
    city: cleanText(100).optional(),
  })
  .refine(
    (q) => (q.lat !== undefined && q.lon !== undefined) || q.city !== undefined,
    { message: "Send lat and lon, or a city name" },
  );

export type AqiQuery = z.infer<typeof aqiQuerySchema>;

export const placesQuerySchema = z.object({
  q: cleanText(100),
});

/** Reads only the known keys from a URL, treating empty values as missing. */
export function readParams<K extends string>(
  url: URL,
  keys: readonly K[],
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = url.searchParams.get(key);
    if (value !== null && value.trim() !== "") out[key] = value;
  }
  return out;
}

export const recommendRequestSchema = z.object({
  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    label: cleanText(120),
  }),
  profile: profileSchema,
});

export type RecommendRequest = z.infer<typeof recommendRequestSchema>;
