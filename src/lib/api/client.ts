/** Browser-side calls to our own /api routes. No keys, no third-party calls. */
import type { AqiResult, ResolvedLocation } from "@/lib/aqi/types";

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
