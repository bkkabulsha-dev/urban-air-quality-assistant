/**
 * Indian National Air Quality Index (NAQI), computed in code, never by the AI.
 *
 * Breakpoints follow CPCB's NAQI table. Each pollutant has 7 concentration
 * breakpoints that map onto the index breakpoints 0, 50, 100, 200, 300, 400,
 * 500. CPCB leaves the top of the "Severe" band open; the upper caps used here
 * are the common convention, and anything above them is clamped to 500.
 */
import type {
  CategoryKey,
  ConcentrationUnit,
  PollutantId,
  PollutantReading,
} from "./types";

const INDEX_BREAKS = [0, 50, 100, 200, 300, 400, 500] as const;

const CONCENTRATION_BREAKS: Record<PollutantId, readonly number[]> = {
  pm10: [0, 50, 100, 250, 350, 430, 510], // µg/m³, 24-hour
  pm25: [0, 30, 60, 90, 120, 250, 380], // µg/m³, 24-hour
  no2: [0, 40, 80, 180, 280, 400, 520], // µg/m³, 24-hour
  o3: [0, 50, 100, 168, 208, 748, 1000], // µg/m³, 8-hour
  co: [0, 1, 2, 10, 17, 34, 50], // mg/m³, 8-hour
  so2: [0, 40, 80, 380, 800, 1600, 2100], // µg/m³, 24-hour
  nh3: [0, 200, 400, 800, 1200, 1800, 2400], // µg/m³, 24-hour
};

export const POLLUTANT_LABELS: Record<PollutantId, string> = {
  pm25: "PM2.5",
  pm10: "PM10",
  no2: "NO₂",
  so2: "SO₂",
  co: "CO",
  o3: "O₃",
  nh3: "NH₃",
};

export function unitFor(id: PollutantId): ConcentrationUnit {
  return id === "co" ? "mg/m³" : "µg/m³";
}

function interpolate(
  value: number,
  from: readonly number[],
  to: readonly number[],
): number {
  if (value <= from[0]) return to[0];
  for (let i = 1; i < from.length; i++) {
    if (value <= from[i]) {
      const ratio = (value - from[i - 1]) / (from[i] - from[i - 1]);
      return to[i - 1] + ratio * (to[i] - to[i - 1]);
    }
  }
  return to[to.length - 1];
}

/** NAQI sub-index (0-500) for a concentration in the standard unit. */
export function subIndexFor(id: PollutantId, concentration: number): number {
  if (!Number.isFinite(concentration) || concentration < 0) {
    throw new RangeError(`Invalid concentration for ${id}: ${concentration}`);
  }
  return interpolate(concentration, CONCENTRATION_BREAKS[id], INDEX_BREAKS);
}

/** Inverse of subIndexFor: the concentration that gives this sub-index. */
export function concentrationForSubIndex(
  id: PollutantId,
  subIndex: number,
): number {
  if (!Number.isFinite(subIndex) || subIndex < 0) {
    throw new RangeError(`Invalid sub-index for ${id}: ${subIndex}`);
  }
  return interpolate(subIndex, INDEX_BREAKS, CONCENTRATION_BREAKS[id]);
}

/** Builds a reading from a concentration in the standard unit. */
export function readingFromConcentration(
  id: PollutantId,
  concentration: number,
): PollutantReading {
  return {
    id,
    concentration: round(concentration, id === "co" ? 2 : 1),
    unit: unitFor(id),
    subIndex: round(subIndexFor(id, concentration), 1),
  };
}

/** Builds a reading from a published NAQI sub-index. */
export function readingFromSubIndex(
  id: PollutantId,
  subIndex: number,
): PollutantReading {
  const capped = Math.min(subIndex, 500);
  return {
    id,
    concentration: round(
      concentrationForSubIndex(id, capped),
      id === "co" ? 2 : 1,
    ),
    unit: unitFor(id),
    subIndex: round(capped, 1),
  };
}

export interface AqiComputation {
  aqi: number;
  dominantPollutant: PollutantId;
  meetsCpcbMinimum: boolean;
}

/**
 * Overall AQI is the highest sub-index. CPCB only publishes an AQI when at
 * least 3 pollutants are available and one of them is PM2.5 or PM10. Without
 * any PM reading there is no AQI at all (returns null).
 */
export function computeAqi(
  readings: readonly Pick<PollutantReading, "id" | "subIndex">[],
): AqiComputation | null {
  const hasPm = readings.some((r) => r.id === "pm25" || r.id === "pm10");
  if (!hasPm) return null;

  let top = readings[0];
  for (const reading of readings) {
    if (reading.subIndex > top.subIndex) top = reading;
  }
  const distinct = new Set(readings.map((r) => r.id)).size;

  return {
    aqi: Math.min(500, Math.round(top.subIndex)),
    dominantPollutant: top.id,
    meetsCpcbMinimum: distinct >= 3,
  };
}

export interface AqiCategory {
  key: CategoryKey;
  label: string;
  min: number;
  max: number;
  /** CPCB band colour. */
  color: string;
  /** Text colour on the band colour, chosen for WCAG AA contrast. */
  textColor: string;
  /** Default advice tone from PRD section 6. */
  advice: string;
}

export const AQI_CATEGORIES: readonly AqiCategory[] = [
  {
    key: "good",
    label: "Good",
    min: 0,
    max: 50,
    color: "#00B050",
    textColor: "#000000",
    advice: "Air is clean. Normal activity for everyone.",
  },
  {
    key: "satisfactory",
    label: "Satisfactory",
    min: 51,
    max: 100,
    color: "#92D050",
    textColor: "#000000",
    advice: "Fine for most people. Sensitive groups should take minor care.",
  },
  {
    key: "moderate",
    label: "Moderate",
    min: 101,
    max: 200,
    color: "#FFFF00",
    textColor: "#000000",
    advice: "Children and seniors should limit long outdoor exertion.",
  },
  {
    key: "poor",
    label: "Poor",
    min: 201,
    max: 300,
    color: "#FF9900",
    textColor: "#000000",
    advice:
      "Cut outdoor time, wear a mask outdoors and run a purifier indoors.",
  },
  {
    key: "very-poor",
    label: "Very Poor",
    min: 301,
    max: 400,
    color: "#FF0000",
    textColor: "#000000",
    advice: "Sensitive groups should avoid outdoor activity.",
  },
  {
    key: "severe",
    label: "Severe",
    min: 401,
    max: 500,
    color: "#C00000",
    textColor: "#FFFFFF",
    advice: "Stay indoors, keep windows shut and avoid all outdoor exertion.",
  },
];

export function categoryFor(aqi: number): AqiCategory {
  const value = Math.max(0, Math.round(aqi));
  return (
    AQI_CATEGORIES.find((c) => value <= c.max) ??
    AQI_CATEGORIES[AQI_CATEGORIES.length - 1]
  );
}

export function categoryByKey(key: CategoryKey): AqiCategory {
  const category = AQI_CATEGORIES.find((c) => c.key === key);
  if (!category) throw new Error(`Unknown AQI category: ${key}`);
  return category;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
