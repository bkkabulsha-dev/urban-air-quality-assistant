import { createRateLimiter, clientKey } from "@/lib/api/rate-limit";
import { jsonError, tooManyRequests } from "@/lib/api/responses";
import { placesQuerySchema, readParams } from "@/lib/api/schemas";
import { GeocodeError, searchPlaces } from "@/lib/geocode-server";

// Nominatim allows about one request per second, so keep this modest.
const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 });

/** GET /api/places?q=Noida — up to 5 matching places in India. */
export async function GET(request: Request): Promise<Response> {
  const rate = limiter.check(clientKey(request.headers));
  if (!rate.ok) return tooManyRequests(rate.retryAfterSeconds);

  const parsed = placesQuerySchema.safeParse(
    readParams(new URL(request.url), ["q"]),
  );
  if (!parsed.success) {
    return jsonError(400, "Type at least 2 letters of a city or area.");
  }

  try {
    const places = await searchPlaces(parsed.data.q);
    return Response.json(
      { places },
      { headers: { "Cache-Control": "private, max-age=3600" } },
    );
  } catch (error) {
    if (error instanceof GeocodeError) return jsonError(503, error.message);
    throw error;
  }
}
