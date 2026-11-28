import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { readingFromSubIndex } from "@/lib/aqi/naqi";
import type { AqiSuccess } from "@/lib/aqi/types";

import { AqiCard } from "./aqi-card";
import { AqiUnavailable } from "./aqi-unavailable";

const data: AqiSuccess = {
  status: "ok",
  aqi: 245,
  category: "poor",
  dominantPollutant: "pm25",
  meetsCpcbMinimum: true,
  pollutants: [
    readingFromSubIndex("pm25", 245),
    readingFromSubIndex("pm10", 180),
    readingFromSubIndex("no2", 60),
  ],
  station: {
    name: "Sector 62, Noida - IMD",
    city: "Noida",
    state: "Uttar Pradesh",
    latitude: 28.62,
    longitude: 77.36,
    distanceKm: 3.4,
  },
  source: {
    id: "cpcb",
    name: "CPCB (Central Pollution Control Board) via data.gov.in",
    url: "https://data.gov.in/",
    isFallback: false,
  },
  updatedAt: "2026-11-28T04:30:00.000Z",
  ageMinutes: 40,
  isStale: false,
  location: {
    label: "Noida, Uttar Pradesh",
    latitude: 28.57,
    longitude: 77.32,
  },
  notices: [],
};

describe("AqiCard", () => {
  it("shows the number, the category in text, source, station and time", () => {
    render(<AqiCard data={data} />);
    expect(screen.getByText("245")).toBeInTheDocument();
    expect(
      screen.getByText("Air Quality Index 245, category Poor."),
    ).toBeInTheDocument();
    expect(screen.getByText("Poor")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /CPCB/ })).toBeInTheDocument();
    expect(screen.getByText(/Sector 62, Noida - IMD/)).toBeInTheDocument();
    expect(screen.getByText("(3.4 km away)")).toBeInTheDocument();
    expect(screen.getByText(/28 Nov 2026/)).toHaveAttribute(
      "dateTime",
      data.updatedAt,
    );
    // PM2.5 appears as the main pollutant and as a reading.
    expect(screen.getAllByText("PM2.5")).toHaveLength(2);
    expect(screen.getByText("PM10")).toBeInTheDocument();
    expect(screen.getByText("NO₂")).toBeInTheDocument();
    expect(screen.getByText("Pollutant index 245")).toBeInTheDocument();
  });

  it("marks backup and stale data clearly", () => {
    render(
      <AqiCard
        data={{
          ...data,
          isStale: true,
          source: { ...data.source, name: "OpenAQ", isFallback: true },
          notices: ["Official CPCB data could not be loaded."],
        }}
      />,
    );
    expect(screen.getByText("Backup source")).toBeInTheDocument();
    expect(screen.getByText("Stale data")).toBeInTheDocument();
    const notes = screen.getByRole("list", {
      name: "Notes about this reading",
    });
    expect(within(notes).getByText(/could not be loaded/)).toBeInTheDocument();
  });
});

describe("AqiUnavailable", () => {
  it("says live data is unavailable and shows no number", () => {
    const { container } = render(
      <AqiUnavailable message="Both sources failed." />,
    );
    expect(screen.getByText("Live data unavailable")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\d/);
  });
});
