"use client";

import { Info, Sparkles } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { RecommendationState } from "@/hooks/use-recommendation";
import { categoryByKey } from "@/lib/aqi/naqi";
import { formatIst } from "@/lib/format";

import { ActionCard } from "./action-card";
import { VerdictChips } from "./verdict-chips";

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export interface AdvicePanelProps {
  state: RecommendationState;
  hasProfile: boolean;
  hasAirQuality: boolean;
  onRetry: () => void;
}

export function AdvicePanel({
  state,
  hasProfile,
  hasAirQuality,
  onRetry,
}: AdvicePanelProps) {
  let body;
  if (!hasAirQuality) {
    body = (
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        Advice appears once a live air quality reading has loaded.
      </p>
    );
  } else if (!hasProfile) {
    body = (
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        Save your household profile below, or try a sample profile, to get
        advice made for your family.
      </p>
    );
  } else if (state.kind !== "done") {
    body = (
      <div className="flex flex-col gap-3" aria-hidden="true">
        <div className="h-16 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  } else if (state.outcome.status !== "ok") {
    body = (
      <Alert variant="destructive">
        <Info aria-hidden="true" />
        <AlertTitle>Advice not available</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          <p>{state.outcome.message}</p>
          <Button variant="outline" className="h-11 px-4" onClick={onRetry}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else {
    const { advice, basedOn } = state.outcome;
    const rec = advice.recommendation;
    const actions = [...rec.actions].sort(
      (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
    );
    body = (
      <div className="flex flex-col gap-5">
        {advice.source === "rules" && (
          <Alert>
            <Info aria-hidden="true" />
            <AlertTitle>Basic advice</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>{advice.message}</p>
              <Button variant="outline" className="h-11 px-4" onClick={onRetry}>
                Try the AI again
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <p className="text-base">{rec.summary}</p>

        <div className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">Can we go out?</h3>
          <VerdictChips verdicts={rec.verdicts} />
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">What to do today</h3>
          <ul className="flex flex-col gap-3" aria-label="Recommended actions">
            {actions.map((item, i) => (
              <li key={`${item.area}-${i}`}>
                <ActionCard item={item} />
              </li>
            ))}
          </ul>
        </div>

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {advice.source === "ai"
              ? `Written by ${advice.provider} (${advice.model})`
              : "Basic rule-based advice"}{" "}
            from the live reading of AQI {basedOn.aqi} (
            {categoryByKey(basedOn.category).label}) at {basedOn.station},{" "}
            {formatIst(basedOn.updatedAt)}. The AQI itself always comes from{" "}
            {basedOn.source}, never from AI.
          </span>
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="advice-heading"
      aria-busy={hasProfile && hasAirQuality && state.kind === "loading"}
      className="flex flex-col gap-3"
    >
      <h2 id="advice-heading" className="text-lg font-semibold">
        Today&apos;s advice for your household
      </h2>
      <div role="status" aria-live="polite" className="sr-only">
        {state.kind === "loading" && "Preparing advice for your household…"}
        {state.kind === "done" &&
          state.outcome.status === "ok" &&
          "Advice is ready."}
      </div>
      {body}
      <p className="text-xs text-muted-foreground">
        General guidance only, not medical advice. If anyone has breathlessness,
        chest pain or a persistent cough, please see a doctor.
      </p>
    </section>
  );
}
