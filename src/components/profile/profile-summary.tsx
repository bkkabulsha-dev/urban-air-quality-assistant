"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  describeCommute,
  describeHousehold,
  HOME_FEATURE_LABELS,
  OUTDOOR_HABIT_LABELS,
  type HouseholdProfile,
} from "@/lib/profile/schema";

export interface ProfileSummaryProps {
  profile: HouseholdProfile;
  /** Omit both for read-only (sample) profiles. */
  onEdit?: () => void;
  onDelete?: () => void;
}

export function ProfileSummary({
  profile,
  onEdit,
  onDelete,
}: ProfileSummaryProps) {
  const [confirming, setConfirming] = useState(false);
  const habits = profile.outdoorHabits.map((h) => OUTDOOR_HABIT_LABELS[h]);
  const features = profile.homeFeatures.map((f) => HOME_FEATURE_LABELS[f]);

  return (
    <div className="flex flex-col gap-4 rounded-xl border p-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Who lives at home</dt>
          <dd className="text-base">
            {describeHousehold(profile)}
            {profile.sensitiveMember && (
              <span className="block text-sm">
                Includes someone with a health condition
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Daily commute</dt>
          <dd className="text-base">{describeCommute(profile)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Outdoor habits</dt>
          <dd className="text-base">
            {habits.length ? habits.join("; ") : "None"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Your home</dt>
          <dd className="text-base">
            {features.length ? features.join("; ") : "None of the listed"}
          </dd>
        </div>
      </dl>

      {(onEdit || onDelete) && (
        <div className="flex flex-col gap-3 sm:flex-row">
          {onEdit && (
            <Button
              type="button"
              variant="outline"
              className="h-11 px-5"
              onClick={onEdit}
            >
              Edit profile
            </Button>
          )}
          {onDelete && !confirming && (
            <Button
              type="button"
              variant="ghost"
              className="h-11 px-5"
              onClick={() => setConfirming(true)}
            >
              Delete saved profile
            </Button>
          )}
          {onDelete && confirming && (
            <div
              role="group"
              aria-label="Confirm deleting your profile"
              className="flex flex-wrap items-center gap-2"
            >
              <span className="text-sm">
                Delete your profile from this device?
              </span>
              <Button
                type="button"
                variant="destructive"
                className="h-11 px-5"
                onClick={onDelete}
              >
                Yes, delete
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 px-5"
                onClick={() => setConfirming(false)}
              >
                Keep it
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
