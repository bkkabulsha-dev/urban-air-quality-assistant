/** Browser-side calls to our own /api routes. No keys, no third-party calls. */
import type { DayPart } from "@/lib/advice/facts";
import type { AdviceResult } from "@/lib/advice/schema";
import type { AqiResult, CategoryKey, ResolvedLocation } from "@/lib/aqi/types";
import type { ChatAnswer, ChatTurn } from "@/lib/chat/schema";
import type { HouseholdProfile } from "@/lib/profile/schema";

export interface ChatSuccess {
  status: "ok";
  answer: ChatAnswer;
  basedOn: {
    aqi: number;
    category: CategoryKey;
    station: string;
    source: string;
    updatedAt: string;
  };
}

export type ChatOutcome =
  ChatSuccess | { status: "unavailable" | "error"; message: string };

export async function fetchChat(
  location: ResolvedLocation,
  profile: HouseholdProfile,
  messages: ChatTurn[],
  signal?: AbortSignal,
): Promise<ChatOutcome> {
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
        },
        profile,
        messages,
      }),
      signal,
    });
    const json = await readJson(response);
    if (response.ok && json && typeof json === "object" && "answer" in json) {
      return json as ChatSuccess;
    }
    return {
      status: response.status === 503 ? "unavailable" : "error",
      message: messageFrom(
        json,
        "The answer could not be loaded. Please try again.",
      ),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    return { status: "error", message: NETWORK_MESSAGE };
  }
}

export interface ApiFailure {
  status: "error";
  message: string;
}

const NETWORK_MESSAGE =
  "Could not reach the server. Check your internet connection and try again.";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function messageFrom(json: unknown, fallback: string): string {
  if (json && typeof json === "object" && "message" in json) {
    const { message } = json as { message: unknown };
    if (typeof message === "string") return message;
  }
  return fallback;
}

export async function fetchAqi(
  location: Partial<ResolvedLocation> & { latitude: number; longitude: number },
  signal?: AbortSignal,
): Promise<AqiResult | ApiFailure> {
  const params = new URLSearchParams({
    lat: location.latitude.toFixed(5),
    lon: location.longitude.toFixed(5),
  });
  if (location.label) params.set("label", location.label);

  try {
    const response = await fetch(`/api/aqi?${params}`, { signal });
    const json = await readJson(response);
    if (
      json &&
      typeof json === "object" &&
      "status" in json &&
      (json.status === "ok" || json.status === "unavailable")
    ) {
      return json as AqiResult;
    }
    return {
      status: "error",
      message: messageFrom(json, "Something went wrong. Please try again."),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    return { status: "error", message: NETWORK_MESSAGE };
  }
}

export async function fetchPlaces(
  query: string,
): Promise<{ places: ResolvedLocation[] } | ApiFailure> {
  try {
    const response = await fetch(
      `/api/places?${new URLSearchParams({ q: query })}`,
    );
    const json = await readJson(response);
    if (response.ok && json && typeof json === "object" && "places" in json) {
      return json as { places: ResolvedLocation[] };
    }
    return {
      status: "error",
      message: messageFrom(json, "Place search failed. Please try again."),
    };
  } catch {
    return { status: "error", message: NETWORK_MESSAGE };
  }
}

export interface RecommendSuccess {
  status: "ok";
  advice: AdviceResult;
  basedOn: {
    aqi: number;
    category: CategoryKey;
    station: string;
    source: string;
    updatedAt: string;
    /** Part of the day in India when the advice was written. */
    dayPart: DayPart;
  };
}

export type RecommendOutcome =
  RecommendSuccess | { status: "unavailable" | "error"; message: string };

export async function fetchRecommendation(
  location: ResolvedLocation,
  profile: HouseholdProfile,
  signal?: AbortSignal,
): Promise<RecommendOutcome> {
  try {
    const response = await fetch("/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location, profile }),
      signal,
    });
    const json = await readJson(response);
    if (response.ok && json && typeof json === "object" && "advice" in json) {
      return json as RecommendSuccess;
    }
    return {
      status: response.status === 503 ? "unavailable" : "error",
      message: messageFrom(
        json,
        "Advice could not be loaded. Please try again.",
      ),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    return { status: "error", message: NETWORK_MESSAGE };
  }
}
