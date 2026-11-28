"use client";

import { Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface NumberStepperProps {
  id: string;
  label: string;
  hint: string;
  /** Plural noun for the button labels, e.g. "adults". */
  noun: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max: number;
  error?: string;
  describedBy?: string;
}

export function NumberStepper({
  id,
  label,
  hint,
  noun,
  value,
  onChange,
  min = 0,
  max,
  error,
  describedBy,
}: NumberStepperProps) {
  const current = Number.parseInt(value, 10);
  const safe = Number.isFinite(current) ? current : min;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedByIds = [hintId, error ? errorId : null, describedBy]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      <p id={hintId} className="text-xs text-muted-foreground">
        {hint}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="size-11"
          aria-label={`Fewer ${noun}`}
          aria-controls={id}
          disabled={safe <= min}
          onClick={() => onChange(String(Math.max(min, safe - 1)))}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByIds}
          className="h-11 w-16 text-center text-base"
        />
        <Button
          type="button"
          variant="outline"
          className="size-11"
          aria-label={`More ${noun}`}
          aria-controls={id}
          disabled={safe >= max}
          onClick={() => onChange(String(Math.min(max, safe + 1)))}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
      {error && (
        <p id={errorId} className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
