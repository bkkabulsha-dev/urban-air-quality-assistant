"use client";

import { AqiCard } from "@/components/aqi/aqi-card";
import { AqiUnavailable } from "@/components/aqi/aqi-unavailable";
import { LocationPicker } from "@/components/aqi/location-picker";
import type { AirQualityView, AqiRequest } from "@/hooks/use-air-quality";

export interface AirQualityPanelProps {
  view: AirQualityView;
  onLoad: (request: AqiRequest) => void;
}

export function AirQualityPanel({ view, onLoad }: AirQualityPanelProps) {
  return (
    <div className="flex flex-col gap-6">
      <LocationPicker
        busy={view.kind === "loading"}
        onLocate={onLoad}
        onSelectPlace={onLoad}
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
            onRetry={() => onLoad(view.request)}
          />
        )}
      </section>
    </div>
  );
}
