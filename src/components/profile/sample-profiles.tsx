"use client";

import { Button } from "@/components/ui/button";
import { SAMPLE_PROFILES, type SampleProfile } from "@/lib/profile/samples";

export interface SampleProfilesProps {
  activeId: SampleProfile["id"] | null;
  onChoose: (sample: SampleProfile) => void;
}

export function SampleProfiles({ activeId, onChoose }: SampleProfilesProps) {
  return (
    <section aria-labelledby="samples-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="samples-heading" className="text-lg font-semibold">
          Try a sample profile
        </h2>
        <p className="text-sm text-muted-foreground">
          See the app with a ready-made household. The air quality is still
          live.
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-3">
        {SAMPLE_PROFILES.map((sample) => (
          <li key={sample.id}>
            <Button
              type="button"
              variant={activeId === sample.id ? "default" : "outline"}
              aria-pressed={activeId === sample.id}
              className="flex h-auto min-h-11 w-full flex-col items-start gap-0.5 py-2.5 text-left whitespace-normal"
              onClick={() => onChoose(sample)}
            >
              <span className="text-base font-semibold">{sample.title}</span>
              <span className="text-xs font-normal opacity-90">
                {sample.description}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
