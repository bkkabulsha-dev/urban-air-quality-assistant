/**
 * Sample profiles for evaluators (PRD FR-14). Only the household and the city
 * are fixed; the air quality for the city is always fetched live.
 */
import type { ResolvedLocation } from "../aqi/types";
import type { HouseholdProfile } from "./schema";

export interface SampleProfile {
  id: "parent-delhi" | "senior-kolkata" | "commuter-noida";
  title: string;
  description: string;
  location: ResolvedLocation;
  profile: HouseholdProfile;
}

export const SAMPLE_PROFILES: readonly SampleProfile[] = [
  {
    id: "parent-delhi",
    title: "Parent in Delhi",
    description: "Two children (6 and 9) who play outside in the evening",
    location: {
      label: "New Delhi, Delhi",
      latitude: 28.6139,
      longitude: 77.209,
    },
    profile: {
      version: 1,
      adults: 2,
      children: 2,
      seniors: 0,
      sensitiveMember: false,
      commuteMode: "metro",
      commuteKm: 12,
      outdoorHabits: ["children-play", "evening-exercise"],
      homeFeatures: ["indoor-plants"],
    },
  },
  {
    id: "senior-kolkata",
    title: "Senior in Kolkata",
    description: "Retired, walks every morning at 6 am",
    location: {
      label: "Kolkata, West Bengal",
      latitude: 22.5726,
      longitude: 88.3639,
    },
    profile: {
      version: 1,
      adults: 0,
      children: 0,
      seniors: 2,
      sensitiveMember: true,
      commuteMode: "none",
      commuteKm: null,
      outdoorHabits: ["morning-exercise"],
      homeFeatures: ["indoor-plants", "good-ventilation", "burns-incense"],
    },
  },
  {
    id: "commuter-noida",
    title: "Commuter in Noida",
    description: "Drives 18 km to Gurugram every weekday",
    location: {
      label: "Noida, Uttar Pradesh",
      latitude: 28.5355,
      longitude: 77.391,
    },
    profile: {
      version: 1,
      adults: 1,
      children: 0,
      seniors: 0,
      sensitiveMember: false,
      commuteMode: "car",
      commuteKm: 18,
      outdoorHabits: ["evening-exercise"],
      homeFeatures: ["air-purifier"],
    },
  },
];

export function findSample(id: string): SampleProfile | undefined {
  return SAMPLE_PROFILES.find((s) => s.id === id);
}
