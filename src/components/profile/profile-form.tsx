"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  COMMUTE_LABELS,
  COMMUTE_MODES,
  draftFromProfile,
  EMPTY_DRAFT,
  HOME_FEATURE_LABELS,
  HOME_FEATURES,
  MAX_COMMUTE_KM,
  MAX_MEMBERS,
  OUTDOOR_HABIT_LABELS,
  OUTDOOR_HABITS,
  parseDraft,
  PROFILE_FIELDS,
  type CommuteMode,
  type HouseholdProfile,
  type ProfileDraft,
  type ProfileErrors,
  type ProfileField,
} from "@/lib/profile/schema";

import { NumberStepper } from "./number-stepper";

/** The element each error links to (the first control of that field). */
const FIELD_TARGET: Record<ProfileField, string> = {
  household: "profile-adults",
  adults: "profile-adults",
  children: "profile-children",
  seniors: "profile-seniors",
  commuteMode: "profile-commute-mode",
  commuteKm: "profile-commute-km",
  outdoorHabits: `profile-habit-${OUTDOOR_HABITS[0]}`,
  homeFeatures: `profile-feature-${HOME_FEATURES[0]}`,
};

const errorClass = "text-sm text-red-700 dark:text-red-400";
const selectClass =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30";

function Group({
  legend,
  hint,
  error,
  errorId,
  children,
}: {
  legend: string;
  hint?: string;
  error?: string;
  errorId?: string;
  children: ReactNode;
}) {
  return (
    <fieldset
      className="flex flex-col gap-3 rounded-xl border p-4"
      aria-describedby={error && errorId ? errorId : undefined}
    >
      <legend className="px-1 text-lg font-semibold">{legend}</legend>
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      {children}
      {error && errorId && (
        <p id={errorId} className={errorClass}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

function CheckboxRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-primary"
      />
      <label htmlFor={id} className="text-base">
        {label}
      </label>
    </div>
  );
}

function toggle<T>(list: readonly T[], item: T, on: boolean): T[] {
  return on ? [...new Set([...list, item])] : list.filter((x) => x !== item);
}

export interface ProfileFormProps {
  initial: HouseholdProfile | null;
  onSave: (profile: HouseholdProfile) => void;
  onCancel?: () => void;
}

export function ProfileForm({ initial, onSave, onCancel }: ProfileFormProps) {
  const [draft, setDraft] = useState<ProfileDraft>(
    initial ? draftFromProfile(initial) : EMPTY_DRAFT,
  );
  const [errors, setErrors] = useState<ProfileErrors>({});
  const summaryRef = useRef<HTMLDivElement>(null);

  const errorList = PROFILE_FIELDS.filter((f) => errors[f]).map((f) => ({
    field: f,
    message: errors[f] as string,
  }));

  function update<K extends keyof ProfileDraft>(
    key: K,
    value: ProfileDraft[K],
    clears: ProfileField[] = [],
  ) {
    setDraft((d) => ({ ...d, [key]: value }));
    if (clears.some((f) => errors[f])) {
      setErrors((e) => {
        const next = { ...e };
        for (const f of clears) delete next[f];
        return next;
      });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseDraft(draft);
    if (result.ok) {
      setErrors({});
      onSave(result.profile);
      return;
    }
    setErrors(result.errors);
    // Let React render the summary, then move focus to it.
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  const householdError = errors.household;
  const showDistance = draft.commuteMode !== "none";

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="profile-form-title"
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-1">
        <h3 id="profile-form-title" className="text-lg font-semibold">
          Tell us about your household
        </h3>
        <p className="text-sm text-muted-foreground">
          Takes about 30 seconds. Saved only on this device, never sent to a
          server account.
        </p>
      </div>

      {errorList.length > 0 && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          aria-labelledby="profile-error-title"
          className="rounded-xl border-2 border-red-700 bg-red-50 p-4 text-red-950 outline-none focus-visible:ring-3 focus-visible:ring-red-700/40 dark:border-red-400 dark:bg-red-950 dark:text-red-50"
        >
          <h4 id="profile-error-title" className="font-semibold">
            Please fix{" "}
            {errorList.length === 1 ? "this problem" : "these problems"}:
          </h4>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {errorList.map(({ field, message }) => (
              <li key={field}>
                <a
                  href={`#${FIELD_TARGET[field]}`}
                  className="underline underline-offset-4"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(FIELD_TARGET[field])?.focus();
                  }}
                >
                  {message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Group
        legend="Who lives at home?"
        error={householdError}
        errorId="profile-household-error"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <NumberStepper
            id="profile-adults"
            label="Adults"
            hint="Age 18 to 59"
            noun="adults"
            value={draft.adults}
            max={MAX_MEMBERS}
            error={errors.adults}
            describedBy={householdError ? "profile-household-error" : undefined}
            onChange={(v) => update("adults", v, ["adults", "household"])}
          />
          <NumberStepper
            id="profile-children"
            label="Children"
            hint="Under 18"
            noun="children"
            value={draft.children}
            max={MAX_MEMBERS}
            error={errors.children}
            describedBy={householdError ? "profile-household-error" : undefined}
            onChange={(v) =>
              update("children", v, ["children", "household", "outdoorHabits"])
            }
          />
          <NumberStepper
            id="profile-seniors"
            label="Seniors"
            hint="Age 60 and over"
            noun="seniors"
            value={draft.seniors}
            max={MAX_MEMBERS}
            error={errors.seniors}
            describedBy={householdError ? "profile-household-error" : undefined}
            onChange={(v) => update("seniors", v, ["seniors", "household"])}
          />
        </div>
        <CheckboxRow
          id="profile-sensitive"
          label="Someone has asthma, a heart or lung condition, or is pregnant"
          checked={draft.sensitiveMember}
          onChange={(v) => update("sensitiveMember", v)}
        />
      </Group>

      <Group legend="Daily commute">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-commute-mode" className="text-base">
            How do you usually travel to work or school?
          </Label>
          <select
            id="profile-commute-mode"
            value={draft.commuteMode}
            onChange={(e) =>
              update("commuteMode", e.target.value as CommuteMode | "", [
                "commuteMode",
                "commuteKm",
              ])
            }
            aria-invalid={errors.commuteMode ? true : undefined}
            aria-describedby={
              errors.commuteMode ? "profile-commute-mode-error" : undefined
            }
            className={selectClass}
          >
            <option value="" disabled>
              Choose one…
            </option>
            {COMMUTE_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {COMMUTE_LABELS[mode]}
              </option>
            ))}
          </select>
          {errors.commuteMode && (
            <p id="profile-commute-mode-error" className={errorClass}>
              {errors.commuteMode}
            </p>
          )}
        </div>

        {showDistance && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-commute-km" className="text-base">
              Distance one way (km)
            </Label>
            <Input
              id="profile-commute-km"
              type="number"
              inputMode="decimal"
              min={0.5}
              max={MAX_COMMUTE_KM}
              step={0.5}
              placeholder="e.g. 12"
              value={draft.commuteKm}
              onChange={(e) =>
                update("commuteKm", e.target.value, ["commuteKm"])
              }
              aria-invalid={errors.commuteKm ? true : undefined}
              aria-describedby={
                errors.commuteKm ? "profile-commute-km-error" : undefined
              }
              className="h-11 w-32 text-base"
            />
            {errors.commuteKm && (
              <p id="profile-commute-km-error" className={errorClass}>
                {errors.commuteKm}
              </p>
            )}
          </div>
        )}
      </Group>

      <Group
        legend="Outdoor habits"
        hint="Tick all that apply."
        error={errors.outdoorHabits}
        errorId="profile-habits-error"
      >
        {OUTDOOR_HABITS.map((habit) => (
          <CheckboxRow
            key={habit}
            id={`profile-habit-${habit}`}
            label={OUTDOOR_HABIT_LABELS[habit]}
            checked={draft.outdoorHabits.includes(habit)}
            onChange={(on) =>
              update("outdoorHabits", toggle(draft.outdoorHabits, habit, on), [
                "outdoorHabits",
              ])
            }
          />
        ))}
      </Group>

      <Group
        legend="Your home"
        hint="Tick all that apply."
        error={errors.homeFeatures}
        errorId="profile-features-error"
      >
        {HOME_FEATURES.map((feature) => (
          <CheckboxRow
            key={feature}
            id={`profile-feature-${feature}`}
            label={HOME_FEATURE_LABELS[feature]}
            checked={draft.homeFeatures.includes(feature)}
            onChange={(on) =>
              update("homeFeatures", toggle(draft.homeFeatures, feature, on), [
                "homeFeatures",
              ])
            }
          />
        ))}
      </Group>

      <div className={cn("flex flex-col gap-3 sm:flex-row")}>
        <Button type="submit" className="h-11 px-6 text-base">
          Save my profile
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-6 text-base"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
