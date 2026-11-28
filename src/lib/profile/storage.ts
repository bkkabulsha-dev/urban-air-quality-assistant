/**
 * The household profile lives only in this browser's local storage
 * (no login, no database). Every read is validated, so a corrupt or
 * outdated entry is ignored instead of crashing the app.
 */
import { profileSchema, type HouseholdProfile } from "./schema";

export const PROFILE_KEY = "uaqa:profile:v1";
const CHANGE_EVENT = "uaqa:profile-change";

export function readRawProfile(): string | null {
  try {
    return localStorage.getItem(PROFILE_KEY);
  } catch {
    return null;
  }
}

export function parseStoredProfile(
  raw: string | null,
): HouseholdProfile | null {
  if (!raw) return null;
  try {
    const result = profileSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function notify() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Returns false if the browser blocks storage (e.g. some private windows). */
export function saveProfile(profile: HouseholdProfile): boolean {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    notify();
    return true;
  } catch {
    return false;
  }
}

export function deleteProfile(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    // Nothing stored, nothing to delete.
  }
  notify();
}

/** Subscription for useSyncExternalStore: this tab's saves and other tabs. */
export function subscribeToProfile(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PROFILE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
