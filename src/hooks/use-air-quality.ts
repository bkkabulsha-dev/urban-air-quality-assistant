"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { fetchAqi } from "@/lib/api/client";
import type {
  AqiSuccess,
  GeoPoint,
  ResolvedLocation,
  SourceAttempt,
} from "@/lib/aqi/types";

const LAST_LOCATION_KEY = "uaqa:last-location";

export type AqiRequest = GeoPoint & { label?: string };

export type AirQualityView =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; data: AqiSuccess }
  | {
      kind: "unavailable";
      message: string;
      attempts: SourceAttempt[];
      request: AqiRequest;
    };

export interface LoadOptions {
  /** Remember this place for next visit (false for sample profiles). */
  remember?: boolean;
}

function readLastLocation(): ResolvedLocation | null {
  try {
    const raw = localStorage.getItem(LAST_LOCATION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === "object" &&
      "latitude" in value &&
      "longitude" in value &&
      "label" in value &&
      typeof value.latitude === "number" &&
      typeof value.longitude === "number" &&
      typeof value.label === "string"
    ) {
      return {
        latitude: value.latitude,
        longitude: value.longitude,
        label: value.label,
      };
    }
  } catch {
    // Storage blocked or corrupt: start fresh.
  }
  return null;
}

function saveLastLocation(location: ResolvedLocation) {
  try {
    localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(location));
  } catch {
    // Storage is a convenience only.
  }
}

/** Loads live AQI for a place and tracks loading / result / unavailable. */
export function useAirQuality({ restoreLast = true } = {}) {
  const [view, setView] = useState<AirQualityView>({ kind: "idle" });
  const inFlight = useRef<AbortController | null>(null);

  const load = useCallback(
    async (request: AqiRequest, { remember = true }: LoadOptions = {}) => {
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      setView({ kind: "loading" });

      try {
        const result = await fetchAqi(request, controller.signal);
        if (result.status === "ok") {
          if (remember) saveLastLocation(result.location);
          setView({ kind: "ok", data: result });
        } else {
          setView({
            kind: "unavailable",
            message: result.message,
            attempts: result.status === "unavailable" ? result.attempts : [],
            request,
          });
        }
      } catch {
        // Aborted because a newer request started.
      }
    },
    [],
  );

  useEffect(() => {
    // Reload the last place the user chose. Started after the first render,
    // because localStorage is not available while the page is pre-rendered.
    const saved = restoreLast ? readLastLocation() : null;
    const timer = saved ? window.setTimeout(() => void load(saved), 0) : 0;
    return () => {
      window.clearTimeout(timer);
      inFlight.current?.abort();
    };
  }, [load, restoreLast]);

  /** Back to the user's own last place (e.g. after leaving a sample). */
  const restoreLastOrIdle = useCallback(() => {
    const saved = readLastLocation();
    if (saved) {
      void load(saved);
    } else {
      inFlight.current?.abort();
      setView({ kind: "idle" });
    }
  }, [load]);

  return { view, load, restoreLastOrIdle };
}
