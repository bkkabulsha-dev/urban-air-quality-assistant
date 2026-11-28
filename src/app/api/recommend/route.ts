import { buildFacts } from "@/lib/advice/facts";
import { getCachedRecommendation } from "@/lib/advice/cached";
import { recommendRequestSchema } from "@/lib/api/schemas";
import { clientKey, createRateLimiter } from "@/lib/api/rate-limit";
import { jsonError, tooManyRequests } from "@/lib/api/responses";
import { getAirQuality } from "@/lib/aqi/service";
import { liveSources } from "@/lib/aqi/sources";
import { isInIndia } from "@/lib/geo";
import { labelForPoint } from "@/lib/geocode-server";

// AI calls are the scarcest resource, so this limit is tighter.
const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
const MAX_BODY_BYTES = 8_000;

// Room on Vercel for a slow CPCB reply plus one AI retry.
export const maxDuration = 120;

/**
 * POST /api/recommend  { location: {latitude, longitude, label}, profile }
 *
 * The browser sends only where it is and who lives there. The server fetches
 * the live AQI itself, so the AI only ever sees facts the server fetched.
 */
export async function POST(request: Request): Promise<Response> {
  const rate = limiter.check(clientKey(request.headers));
  if (!rate.ok) return tooManyRequests(rate.retryAfterSeconds);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return jsonError(413, "Request is too large.");

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return jsonError(413, "Request is too large.");
    }
    body = JSON.parse(text);
  } catch {
    return jsonError(400, "Send the location and household profile as JSON.");
  }

  const parsed = recommendRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "The location or household profile is not valid.");
  }
  const { location, profile } = parsed.data;
  if (!isInIndia(location)) {
    return jsonError(400, "This app covers locations in India only.");
  }

  // The place name shown to the AI is looked up on the server, so no text
  // typed in the browser can ever reach the AI prompt.
  const point = { latitude: location.latitude, longitude: location.longitude };
  const label = await labelForPoint(point).catch(() => "the user's area");
  const aqi = await getAirQuality({ ...point, label }, liveSources);
  if (aqi.status !== "ok") {
    return Response.json(
      {
        status: "unavailable",
        message:
          "Advice needs a live air quality reading, and none is available right now. Please try again in a few minutes.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const facts = buildFacts(aqi, new Date());
  const advice = await getCachedRecommendation(facts, profile);

  return Response.json(
    {
      status: "ok",
      advice,
      basedOn: {
        aqi: aqi.aqi,
        category: aqi.category,
        station: aqi.station.name,
        source: aqi.source.name,
        updatedAt: aqi.updatedAt,
        dayPart: facts.dayPart,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
