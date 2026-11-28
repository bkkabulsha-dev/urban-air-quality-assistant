import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PARENT } from "@/lib/advice/test-fixtures";

import { ChatPanel } from "./chat-panel";

const location = { label: "New Delhi", latitude: 28.6139, longitude: 77.209 };
const basedOn = {
  aqi: 253,
  category: "poor",
  station: "Talkatora Garden, Delhi - DPCC",
  source: "CPCB via data.gov.in",
  updatedAt: "2026-11-28T07:30:00.000Z",
};

function mockAnswer(answer: string, source = "ai") {
  return vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json({ status: "ok", answer: { source, answer }, basedOn }),
    );
}

afterEach(() => vi.restoreAllMocks());

describe("ChatPanel", () => {
  it("shows three suggested questions and the not-medical-advice line", () => {
    render(<ChatPanel location={location} profile={PARENT} />);
    const list = screen.getByRole("list", { name: "Try asking:" });
    expect(within(list).getAllByRole("button")).toHaveLength(3);
    expect(screen.getByText(/Not medical advice/)).toBeInTheDocument();
  });

  it("asks a suggested question and shows the answer with the live reading", async () => {
    const fetchMock = mockAnswer("Better to play indoors today.");
    render(<ChatPanel location={location} profile={PARENT} />);
    await userEvent.click(
      screen.getByRole("button", { name: /children play cricket/ }),
    );
    const log = await screen.findByRole("log", { name: "Conversation" });
    expect(
      await within(log).findByText("Better to play indoors today."),
    ).toBeInTheDocument();
    expect(
      within(log).getByText(/AQI 253 \(Poor\) at Talkatora/),
    ).toBeInTheDocument();

    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages).toEqual([
      { role: "user", text: "Can my children play cricket outside at 5 pm?" },
    ]);
    expect(body.profile).toEqual(PARENT);
  });

  it("sends typed questions with earlier turns, from a labelled box", async () => {
    const user = userEvent.setup();
    const fetchMock = mockAnswer("First answer.");
    render(<ChatPanel location={location} profile={PARENT} />);
    const box = screen.getByLabelText("Your question");
    await user.type(box, "Should we go to the park?{Enter}");
    await screen.findByText("First answer.");

    fetchMock.mockResolvedValue(
      Response.json({
        status: "ok",
        answer: { source: "ai", answer: "Second." },
        basedOn,
      }),
    );
    await user.type(box, "And tomorrow?{Enter}");
    await screen.findByText("Second.");
    const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
    ]);
  });

  it("shows a friendly message when the answer cannot load", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        { status: "unavailable", message: "Live data unavailable." },
        { status: 503 },
      ),
    );
    render(<ChatPanel location={location} profile={PARENT} />);
    await userEvent.type(
      screen.getByLabelText("Your question"),
      "Hello?{Enter}",
    );
    expect(
      await screen.findByText("Live data unavailable."),
    ).toBeInTheDocument();
  });

  it("asks for a reading and profile first", () => {
    render(<ChatPanel location={null} profile={null} />);
    expect(screen.getByText(/Load a live reading/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Your question")).not.toBeInTheDocument();
  });
});
