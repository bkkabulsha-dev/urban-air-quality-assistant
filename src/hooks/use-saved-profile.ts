"use client";

import { useMemo, useSyncExternalStore } from "react";

import type { HouseholdProfile } from "@/lib/profile/schema";
import {
  parseStoredProfile,
  readRawProfile,
  subscribeToProfile,
} from "@/lib/profile/storage";

/**
 * The profile saved in local storage. `ready` is false during the server
 * render and the first client render, when storage cannot be read yet.
 */
export function useSavedProfile(): {
  profile: HouseholdProfile | null;
  ready: boolean;
} {
  const raw = useSyncExternalStore<string | null | undefined>(
    subscribeToProfile,
    readRawProfile,
    () => undefined,
  );
  const profile = useMemo(
    () => (raw === undefined ? null : parseStoredProfile(raw)),
    [raw],
  );
  return { profile, ready: raw !== undefined };
}
