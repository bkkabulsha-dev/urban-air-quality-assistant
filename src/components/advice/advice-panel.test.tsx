import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { aiReply } from "@/lib/advice/test-fixtures";
import type { RecommendSuccess } from "@/lib/api/client";

import { AdvicePanel } from "./advice-panel";

const basedOn: RecommendSuccess["basedOn"] = {
  aqi: 253,
  category: "poor",
  station: "Talkatora Garden, Delhi - DPCC",
  source: "CPCB via data.gov.in",
  updatedAt: "2026-11-28T07:30:00.000Z",
  dayPart: "afternoon",
};

function done(advice: RecommendSuccess["advice"]) {
  return { kind: "done", outcome: { status: "ok", advice, basedOn } } as const;
}

const props = { hasProfile: true, hasAirQuality: true, onRetry: () => {} };

describe("AdvicePanel", () => {
  it("shows verdict chips with text, and action cards with why and impact", () => {
    render(
      <AdvicePanel
        {...props}
        state={done({
          source: "ai",
          provider: "Google Gemini",
          model: "gemini-flash-latest",
          recommendation: aiReply(),
        })}
      />,
    );
    const chips = screen.getByRole("list", { name: "Who can go out today" });
    expect(within(chips).getAllByRole("listitem")).toHaveLength(2);
    expect(within(chips).getByText("Avoid")).toBeInTheDocument();
    expect(within(chips).getByText("Limit")).toBeInTheDocument();

    const routine = screen.getByRole("list", { name: "Routine actions" });
    expect(within(routine).getAllByRole("article")).toHaveLength(2);
    expect(within(routine).getAllByText("Why:")).toHaveLength(2);
    expect(within(routine).getAllByText("Impact:")).toHaveLength(2);
    expect(screen.getByText(/Written by Google Gemini/)).toHaveTextContent(
      /AQI 253 \(Poor\) at Talkatora Garden/,
    );
    expect(screen.getByText(/not medical advice/)).toBeInTheDocument();
  });

  it("explains backup advice and offers a retry", async () => {
    const onRetry = vi.fn();
    render(
      <AdvicePanel
        {...props}
        onRetry={onRetry}
        state={done({
          source: "rules",
          reason: "busy",
          message: "The AI assistant is busy right now.",
          recommendation: aiReply(),
        })}
      />,
    );
    expect(screen.getByText("Basic advice")).toBeInTheDocument();
    expect(screen.getByText(/busy right now/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Try the AI again" }),
    );
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("asks for a profile before showing advice", () => {
    render(
      <AdvicePanel {...props} hasProfile={false} state={{ kind: "idle" }} />,
    );
    expect(screen.getByText(/Save your household profile/)).toBeInTheDocument();
  });

  it("shows a friendly message when advice cannot load", () => {
    render(
      <AdvicePanel
        {...props}
        state={{
          kind: "done",
          outcome: {
            status: "unavailable",
            message: "Advice needs a live air quality reading.",
          },
        }}
      />,
    );
    expect(screen.getByText("Advice not available")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });

  it("puts actions in Routine, Indoor and Sustainable tabs, each with why and impact", async () => {
    const user = userEvent.setup();
    render(<AdvicePanel {...props} state={done(aiAdvice)} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Routine, (2) cards",
      "Indoor, (2) cards",
      "Sustainable, (2) cards",
    ]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByRole("tab", { name: /Sustainable/ }));
    const sustainable = screen.getByRole("list", {
      name: "Sustainable actions",
    });
    expect(
      within(sustainable).getByText("Take the metro."),
    ).toBeInTheDocument();
    expect(within(sustainable).getAllByText("Impact:")).toHaveLength(2);

    // Keyboard: arrow keys move between tabs.
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: /Indoor/ })).toHaveFocus();
  });

  it("makes the indoor tab a checklist", async () => {
    const user = userEvent.setup();
    render(<AdvicePanel {...props} state={done(aiAdvice)} />);
    await user.click(screen.getByRole("tab", { name: /Indoor/ }));
    expect(screen.getByText(/0 of 2 done/)).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox", { name: "Done" });
    expect(boxes).toHaveLength(2);
    await user.click(boxes[0]);
    expect(boxes[0]).toBeChecked();
    expect(screen.getByText(/1 of 2 done/)).toBeInTheDocument();
  });

  it("shows the day plan strip and marks the current part of the day", () => {
    render(<AdvicePanel {...props} state={done(aiAdvice)} />);
    const plan = screen.getByRole("list", { name: "Day plan" });
    const parts = within(plan).getAllByRole("listitem");
    expect(parts).toHaveLength(3);
    expect(parts[1]).toHaveAttribute("aria-current", "time");
    expect(within(parts[1]).getByText("Now")).toBeInTheDocument();
    expect(within(parts[0]).getByText("Morning")).toBeInTheDocument();
    expect(within(parts[2]).getByText("Indoor games.")).toBeInTheDocument();
  });

  it("calls the morning plan tomorrow's once it is evening", () => {
    render(
      <AdvicePanel
        {...props}
        state={{
          kind: "done",
          outcome: {
            status: "ok",
            advice: aiAdvice,
            basedOn: { ...basedOn, dayPart: "evening" },
          },
        }}
      />,
    );
    expect(screen.getByText("Tomorrow morning")).toBeInTheDocument();
  });
});

const aiAdvice: RecommendSuccess["advice"] = {
  source: "ai",
  provider: "Google Gemini",
  model: "gemini-flash-latest",
  recommendation: aiReply(),
};
