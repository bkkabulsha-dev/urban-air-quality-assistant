export const POLLUTANT_IDS = [
  "pm25",
  "pm10",
  "no2",
  "so2",
  "co",
  "o3",
  "nh3",
] as const;

export type PollutantId = (typeof POLLUTANT_IDS)[number];

export type ConcentrationUnit = "µg/m³" | "mg/m³";

/** One pollutant at one station, always in the NAQI standard unit. */
export interface PollutantReading {
  id: PollutantId;
  /** Concentration in µg/m³ (mg/m³ for CO). */
  concentration: number;
  unit: ConcentrationUnit;
  /** NAQI sub-index for this pollutant (0-500). */
  subIndex: number;
}

/** A monitoring station with its latest readings, as parsed from a source. */
export interface StationReading {
  stationId: string;
  name: string;
  city?: string;
  state?: string;
  latitude: number;
  longitude: number;
  /** ISO timestamp of the reading. */
  updatedAt: string;
  readings: PollutantReading[];
}

export type SourceId = "cpcb" | "openaq";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface ResolvedLocation extends GeoPoint {
  label: string;
}

export type CategoryKey =
  "good" | "satisfactory" | "moderate" | "poor" | "very-poor" | "severe";

export interface AqiSuccess {
  status: "ok";
  aqi: number;
  category: CategoryKey;
  dominantPollutant: PollutantId;
  /** CPCB rule: at least 3 pollutants, one of them PM2.5 or PM10. */
  meetsCpcbMinimum: boolean;
  pollutants: PollutantReading[];
  station: {
    name: string;
    city?: string;
    state?: string;
    latitude: number;
    longitude: number;
    distanceKm: number;
  };
  source: {
    id: SourceId;
    name: string;
    url: string;
    isFallback: boolean;
  };
  updatedAt: string;
  ageMinutes: number;
  isStale: boolean;
  location: ResolvedLocation;
  notices: string[];
}

export interface SourceAttempt {
  source: SourceId;
  reason: string;
}

export interface AqiUnavailable {
  status: "unavailable";
  message: string;
  location?: ResolvedLocation;
  attempts: SourceAttempt[];
}

export type AqiResult = AqiSuccess | AqiUnavailable;
