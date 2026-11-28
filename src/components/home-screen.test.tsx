import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PROFILE_KEY } from "@/lib/profile/storage";

import { HomeScreen } from "./home-screen";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const unavailable = () =>
  jsonResponse(
    {
      status: "unavailable",
      message: "Live data unavailable. Please try again in a few minutes.",
      attempts: [],
    },
    503,
  );

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn(async () => unavailable());
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("location and live AQI", () => {
  it("searches for a city and shows 'Live data unavailable' when every source fails", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).startsWith("/api/places")
        ? jsonResponse({
            places: [
              {
                label: "Mumbai, Maharashtra",
                latitude: 19.07,
                longitude: 72.87,
              },
            ],
          })
        : unavailable(),
    );

    render(<HomeScreen />);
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
    fetchMock.mockImplementation(async () =>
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
    );

    render(<HomeScreen />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText(/search for a city or area/i),
      "Aurangabad",
    );
    await user.keyboard("{Enter}");

    expect(
      await screen.findByRole("button", { name: "Aurangabad, Bihar" }),
    ).toBeInTheDocument();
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

    render(<HomeScreen />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Use my location" }));
    expect(
      await screen.findByText(/permission was denied/),
    ).toBeInTheDocument();
  });
});

describe("household profile form", () => {
  it("shows the form when no profile is saved, with labelled fields", async () => {
    render(<HomeScreen />);
    expect(
      await screen.findByRole("form", { name: /household/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Adults")).toHaveValue(1);
    expect(screen.getByLabelText("Children")).toHaveValue(0);
    expect(screen.getByLabelText("Seniors")).toHaveValue(0);
    expect(
      screen.getByLabelText(/how do you usually travel/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Air purifier")).not.toBeChecked();
  });

  it("lists clear errors, links them to fields and moves focus to the list", async () => {
    render(<HomeScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Fewer adults" }),
    );
    await user.click(screen.getByLabelText("Children play outside"));
    await user.click(screen.getByRole("button", { name: "Save my profile" }));

    const summary = await screen.findByRole("alert");
    expect(
      within(summary).getByText("Add at least one person who lives at home."),
    ).toBeInTheDocument();
    expect(
      within(summary).getByText("Choose how you usually travel."),
    ).toBeInTheDocument();
    expect(
      within(summary).getByText(
        /ticked “Children play outside” but added no children/,
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(summary).toHaveFocus());

    expect(screen.getByLabelText(/how do you usually travel/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    // Clicking an error moves focus to the field it describes.
    await user.click(
      within(summary).getByText("Choose how you usually travel."),
    );
    expect(screen.getByLabelText(/how do you usually travel/i)).toHaveFocus();
    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();
  });

  it("asks for the distance when the user commutes", async () => {
    render(<HomeScreen />);
    const user = userEvent.setup();
    await user.selectOptions(
      await screen.findByLabelText(/how do you usually travel/i),
      "car",
    );
    await user.click(screen.getByRole("button", { name: "Save my profile" }));
    expect(
      await screen.findByText("Enter the commute distance in km.", {
        selector: "a",
      }),
    ).toBeInTheDocument();
  });

  it("saves a profile with the keyboard and remembers it after a reload", async () => {
    const { unmount } = render(<HomeScreen />);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "More children" }),
    );
    await user.selectOptions(
      screen.getByLabelText(/how do you usually travel/i),
      "metro",
    );
    await user.type(screen.getByLabelText(/distance one way/i), "12");
    await user.click(screen.getByLabelText("Children play outside"));
    screen.getByLabelText("Air purifier").focus();
    await user.keyboard(" "); // space toggles a checkbox
    await user.click(screen.getByRole("button", { name: "Save my profile" }));

    expect(
      await screen.findByText("Profile saved on this device."),
    ).toBeInTheDocument();
    expect(screen.getByText("1 adult, 1 child")).toBeInTheDocument();
    expect(
      screen.getByText("Metro or local train, 12 km each way"),
    ).toBeInTheDocument();

    const stored = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
    expect(stored).toMatchObject({
      adults: 1,
      children: 1,
      commuteMode: "metro",
      commuteKm: 12,
      outdoorHabits: ["children-play"],
      homeFeatures: ["air-purifier"],
    });

    unmount();
    render(<HomeScreen />);
    expect(await screen.findByText("1 adult, 1 child")).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /household/i }),
    ).not.toBeInTheDocument();
  });

  it("edits and deletes the saved profile", async () => {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({
        version: 1,
        adults: 2,
        children: 0,
        seniors: 1,
        sensitiveMember: true,
        commuteMode: "none",
        commuteKm: null,
        outdoorHabits: [],
        homeFeatures: [],
      }),
    );
    render(<HomeScreen />);
    const user = userEvent.setup();

    expect(await screen.findByText("2 adults, 1 senior")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit profile" }));
    expect(screen.getByLabelText("Seniors")).toHaveValue(1);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(
      screen.getByRole("button", { name: "Delete saved profile" }),
    );
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(await screen.findByText(/profile was deleted/)).toBeInTheDocument();
    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(
      screen.getByRole("form", { name: /household/i }),
    ).toBeInTheDocument();
  });

  it("ignores a corrupt saved profile instead of crashing", async () => {
    localStorage.setItem(PROFILE_KEY, "{not json");
    render(<HomeScreen />);
    expect(
      await screen.findByRole("form", { name: /household/i }),
    ).toBeInTheDocument();
  });
});

describe("sample profiles", () => {
  it("loads live AQI for the sample city without saving the sample", async () => {
    render(<HomeScreen />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Parent in Delhi/ }));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/aqi?lat=28.61390&lon=77.20900&label=New+Delhi",
      ),
      expect.anything(),
    );
    const banner = screen.getByRole("region", {
      name: "Sample profile in use",
    });
    await waitFor(() => expect(banner).toHaveFocus());
    expect(
      screen.getByRole("button", { name: /Parent in Delhi/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 adults, 2 children")).toBeInTheDocument();
    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(localStorage.getItem("uaqa:last-location")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Commuter in Noida/ }));
    expect(screen.getByText("Own car, 18 km each way")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Use my own profile" }),
    );
    expect(
      screen.queryByRole("region", { name: "Sample profile in use" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: /household/i }),
    ).toBeInTheDocument();
  });
});
