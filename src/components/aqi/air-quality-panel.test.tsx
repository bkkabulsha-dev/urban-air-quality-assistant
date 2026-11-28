import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AirQualityPanel } from "./air-quality-panel";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AirQualityPanel", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("searches for a city and shows 'Live data unavailable' when every source fails", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/places")) {
        return jsonResponse({
          places: [
            { label: "Mumbai, Maharashtra", latitude: 19.07, longitude: 72.87 },
          ],
        });
      }
      return jsonResponse(
        {
          status: "unavailable",
          message: "Live data unavailable. Please try again in a few minutes.",
          attempts: [],
        },
        503,
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AirQualityPanel />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText(/search for a city or area/i),
      "Mumbai",
    );
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(
      await screen.findByText("Live data unavailable"),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/aqi?lat=19.07000&lon=72.87000&label=Mumbai",
      ),
      expect.anything(),
    );
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });

  it("lets the user choose when several places match", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          places: [
            {
              label: "Aurangabad, Maharashtra",
              latitude: 19.88,
              longitude: 75.34,
            },
            { label: "Aurangabad, Bihar", latitude: 24.75, longitude: 84.37 },
          ],
        }),
      ),
    );

    render(<AirQualityPanel />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText(/search for a city or area/i),
      "Aurangabad",
    );
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Aurangabad, Bihar" }),
      ).toBeInTheDocument(),
    );
  });

  it("explains when location permission is denied", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (
          _ok: unknown,
          fail: (e: { code: number }) => void,
        ) => fail({ code: 1 }),
      },
    });

    render(<AirQualityPanel />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Use my location" }));
    expect(
      await screen.findByText(/permission was denied/),
    ).toBeInTheDocument();
  });
});
