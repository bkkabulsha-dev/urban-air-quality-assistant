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

    const actions = screen.getByRole("list", { name: "Recommended actions" });
    expect(within(actions).getAllByRole("article")).toHaveLength(3);
    expect(within(actions).getAllByText("Why:")).toHaveLength(3);
    expect(within(actions).getAllByText("Impact:")).toHaveLength(3);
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
});
