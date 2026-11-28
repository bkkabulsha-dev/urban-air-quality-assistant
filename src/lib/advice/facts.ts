/**
 * The facts the AI is allowed to use: built on the server from the live AQI
 * result, never from anything the browser sends. Only stable fields are kept,
 * so the 15-minute cache key does not change every minute.
 */
import { AQI_CATEGORIES, categoryByKey, POLLUTANT_LABELS } from "../aqi/naqi";
import type { AqiSuccess } from "../aqi/types";
import { formatIst } from "../format";

export const DAY_PARTS = ["morning", "afternoon", "evening", "night"] as const;
export type DayPart = (typeof DAY_PARTS)[number];

export interface AdviceFacts {
  location: string;
  station: string;
  stationDistanceKm: number;
  source: string;
  isBackupSource: boolean;
  readingTime: string;
  isStale: boolean;
  aqi: number;
  category: string;
  categoryAdvice: string;
  mainPollutant: string;
  pollutants: { name: string; index: number; amount: number; unit: string }[];
  /** IST date and part of the day when the advice is made. */
  date: string;
  dayPart: DayPart;
}

const IST_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

export function istDayPart(now: Date): { date: string; dayPart: DayPart } {
  const parts = Object.fromEntries(
    IST_PARTS.formatToParts(now).map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour);
  const dayPart: DayPart =
    hour >= 5 && hour < 12
      ? "morning"
      : hour >= 12 && hour < 17
        ? "afternoon"
        : hour >= 17 && hour < 21
          ? "evening"
          : "night";
  return { date: `${parts.year}-${parts.month}-${parts.day}`, dayPart };
}

export function buildFacts(aqi: AqiSuccess, now: Date): AdviceFacts {
  const category = categoryByKey(aqi.category);
  return {
    location: aqi.location.label,
    station: aqi.station.name,
    stationDistanceKm: aqi.station.distanceKm,
    source: aqi.source.name,
    isBackupSource: aqi.source.isFallback,
    readingTime: formatIst(aqi.updatedAt),
    isStale: aqi.isStale,
    aqi: aqi.aqi,
    category: category.label,
    categoryAdvice: category.advice,
    mainPollutant: POLLUTANT_LABELS[aqi.dominantPollutant],
    pollutants: aqi.pollutants.map((p) => ({
      name: POLLUTANT_LABELS[p.id],
      index: Math.round(p.subIndex),
      amount:
        p.unit === "mg/m³" ? p.concentration : Math.round(p.concentration),
      unit: p.unit,
    })),
    ...istDayPart(now),
  };
}

/** Names in the facts that may contain digits, e.g. "Sector-110, Noida". */
export function placeNames(facts: AdviceFacts): string[] {
  return [facts.station, facts.location];
}

/** NAQI band edges may be quoted as definitions ("above 300 is Very Poor"). */
const BAND_EDGES = AQI_CATEGORIES.flatMap((c) => [c.min, c.max]);

/** Every air-quality number the AI may write. */
export function allowedNumbers(facts: AdviceFacts): Set<number> {
  const numbers = new Set<number>([facts.aqi, ...BAND_EDGES]);
  for (const p of facts.pollutants) {
    numbers.add(p.index);
    numbers.add(p.amount);
    numbers.add(Math.round(p.amount));
  }
  return numbers;
}
