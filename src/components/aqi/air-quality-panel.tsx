"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { AqiCard } from "@/components/aqi/aqi-card";
import { AqiUnavailable } from "@/components/aqi/aqi-unavailable";
import { LocationPicker } from "@/components/aqi/location-picker";
import { fetchAqi } from "@/lib/api/client";
import type {
  AqiSuccess,
  GeoPoint,
  ResolvedLocation,
  SourceAttempt,
} from "@/lib/aqi/types";

const LAST_LOCATION_KEY = "uaqa:last-location";

type ViewState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; data: AqiSuccess }
  | {
      kind: "unavailable";
      message: string;
      attempts: SourceAttempt[];
      request: Request;
    };

type Request = GeoPoint & { label?: string };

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

export function AirQualityPanel() {
  const [view, setView] = useState<ViewState>({ kind: "idle" });
  const inFlight = useRef<AbortController | null>(null);

  const load = useCallback(async (request: Request) => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setView({ kind: "loading" });

    try {
      const result = await fetchAqi(request, controller.signal);
      if (result.status === "ok") {
        saveLastLocation(result.location);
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
  }, []);

  useEffect(() => {
    // Reload the last place the user chose. Started after the first render,
    // because localStorage is not available while the page is pre-rendered.
    const saved = readLastLocation();
    const timer = saved ? window.setTimeout(() => void load(saved), 0) : 0;
    return () => {
      window.clearTimeout(timer);
      inFlight.current?.abort();
    };
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <LocationPicker
        busy={view.kind === "loading"}
        onLocate={(point) => void load(point)}
        onSelectPlace={(place) => void load(place)}
      />

      <section
        aria-label="Current air quality"
        aria-busy={view.kind === "loading"}
      >
        <div role="status" aria-live="polite" className="sr-only">
          {view.kind === "loading" && "Getting live air quality…"}
          {view.kind === "ok" &&
            `Air quality loaded for ${view.data.location.label}.`}
          {view.kind === "unavailable" && "Live data unavailable."}
        </div>

        {view.kind === "idle" && (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Choose your location to see the live air quality from the nearest
            official monitoring station.
          </p>
        )}
        {view.kind === "loading" && (
          <div
            className="h-64 animate-pulse rounded-xl bg-muted"
            aria-hidden="true"
          />
        )}
        {view.kind === "ok" && <AqiCard data={view.data} />}
        {view.kind === "unavailable" && (
          <AqiUnavailable
            message={view.message}
            attempts={view.attempts}
            onRetry={() => void load(view.request)}
          />
        )}
      </section>
    </div>
  );
}
