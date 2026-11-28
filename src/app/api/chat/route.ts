import { buildFacts } from "@/lib/advice/facts";
import { clientKey, createRateLimiter } from "@/lib/api/rate-limit";
import { jsonError, tooManyRequests } from "@/lib/api/responses";
import { getAirQuality } from "@/lib/aqi/service";
import { liveSources } from "@/lib/aqi/sources";
import { chatRequestSchema } from "@/lib/chat/schema";
import { answerQuestion } from "@/lib/chat/service";
import { isInIndia } from "@/lib/geo";
import { labelForPoint } from "@/lib/geocode-server";
import { createLlm } from "@/lib/llm";

const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
const MAX_BODY_BYTES = 16_000;

// Room on Vercel for a slow CPCB reply plus one AI retry.
export const maxDuration = 120;

/**
 * POST /api/chat  { location: {latitude, longitude}, profile, messages }
 *
 * Uses the same cached live reading as /api/aqi and /api/recommend, so the
 * chat and the main screen always agree. The user's words go to the AI only
 * as conversation turns, never inside the system instructions.
 */
export async function POST(request: Request): Promise<Response> {
  const rate = limiter.check(clientKey(request.headers));
  if (!rate.ok) return tooManyRequests(rate.retryAfterSeconds);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return jsonError(413, "Message is too long.");

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return jsonError(413, "Message is too long.");
    }
    body = JSON.parse(text);
  } catch {
    return jsonError(400, "Send the question as JSON.");
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "Please type a question of up to 500 characters and try again.",
    );
  }
  const { location, profile, messages } = parsed.data;
  if (!isInIndia(location)) {
    return jsonError(400, "This app covers locations in India only.");
  }

  const point = { latitude: location.latitude, longitude: location.longitude };
  const label = await labelForPoint(point).catch(() => "the user's area");
  const aqi = await getAirQuality({ ...point, label }, liveSources);
  if (aqi.status !== "ok") {
    return Response.json(
      {
        status: "unavailable",
        message:
          "Live data unavailable, so I can't answer right now. Please try again in a few minutes.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let answer;
  try {
    answer = await answerQuestion(
      buildFacts(aqi, new Date()),
      profile,
      messages,
      createLlm(),
    );
  } catch (error) {
    console.error("[chat] unexpected error", error);
    answer = {
      source: "fallback" as const,
      reason: "unavailable" as const,
      answer:
        "Sorry, I couldn't reach the AI assistant just now. Please try again in a minute.",
    };
  }

  return Response.json(
    {
      status: "ok",
      answer,
      basedOn: {
        aqi: aqi.aqi,
        category: aqi.category,
        station: aqi.station.name,
        source: aqi.source.name,
        updatedAt: aqi.updatedAt,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
