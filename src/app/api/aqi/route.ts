import { createRateLimiter, clientKey } from "@/lib/api/rate-limit";
import { jsonError, tooManyRequests } from "@/lib/api/responses";
import { aqiQuerySchema, readParams } from "@/lib/api/schemas";
import { getAirQuality } from "@/lib/aqi/service";
import { liveSources } from "@/lib/aqi/sources";
import type { ResolvedLocation } from "@/lib/aqi/types";
import { isInIndia } from "@/lib/geo";
import {
  GeocodeError,
  labelForPoint,
  searchPlaces,
} from "@/lib/geocode-server";

const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

// CPCB can be slow on a cold cache (several pages of station data).
export const maxDuration = 60;

/**
 * GET /api/aqi?lat=28.61&lon=77.21[&label=New Delhi]  or  GET /api/aqi?city=Mumbai
 * Returns live AQI from the nearest station (CPCB, then OpenAQ), or an
 * "unavailable" result with HTTP 503. Never a made-up number.
 */
export async function GET(request: Request): Promise<Response> {
  const rate = limiter.check(clientKey(request.headers));
  if (!rate.ok) return tooManyRequests(rate.retryAfterSeconds);

  const url = new URL(request.url);
  const parsed = aqiQuerySchema.safeParse(
    readParams(url, ["lat", "lon", "label", "city"]),
  );
  if (!parsed.success) {
    return jsonError(400, "Send a location as lat and lon, or a city name.");
  }
  const query = parsed.data;

  let location: ResolvedLocation;
  try {
    if (query.lat !== undefined && query.lon !== undefined) {
      const point = { latitude: query.lat, longitude: query.lon };
      if (!isInIndia(point)) {
        return jsonError(400, "This app covers locations in India only.");
      }
      location = {
        ...point,
        label: query.label ?? (await labelForPoint(point)),
      };
    } else {
      const [first] = await searchPlaces(query.city ?? "");
      if (!first) {
        return jsonError(404, "We could not find that place in India.");
      }
      location = first;
    }
  } catch (error) {
    if (error instanceof GeocodeError) return jsonError(503, error.message);
    throw error;
  }

  const result = await getAirQuality(location, liveSources);
  return Response.json(result, {
    status: result.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "private, max-age=60" },
  });
}
