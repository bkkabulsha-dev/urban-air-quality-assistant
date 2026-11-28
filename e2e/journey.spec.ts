import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { aiReply, aqiResult } from "../src/lib/advice/test-fixtures";

/**
 * Full journey: location → live AQI card → household profile → advice in
 * three tabs + day plan → chat. Our own /api routes are given fixed answers
 * so the test is repeatable (the routes themselves are covered by
 * src/app/api/routes.test.ts). An accessibility scan runs at each step.
 */

const DELHI = { latitude: 28.6139, longitude: 77.209 };
const reading = aqiResult(253, {
  location: { label: "Raisina Hill, New Delhi", ...DELHI },
});
const basedOn = {
  aqi: 253,
  category: "poor",
  station: reading.station.name,
  source: reading.source.name,
  updatedAt: reading.updatedAt,
};

async function mockApi(page: Page) {
  await page.route("**/api/aqi?**", (route) =>
    route.fulfill({ json: reading }),
  );
  await page.route("**/api/recommend", (route) =>
    route.fulfill({
      json: {
        status: "ok",
        advice: {
          source: "ai",
          provider: "Google Gemini",
          model: "gemini-flash-latest",
          recommendation: aiReply(),
        },
        basedOn: { ...basedOn, dayPart: "afternoon" },
      },
    }),
  );
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        status: "ok",
        answer: {
          source: "ai",
          answer:
            "Better to keep cricket indoors today: the AQI is 253 (Poor), and children breathe faster.",
        },
        basedOn,
      },
    }),
  );
}

async function expectNoA11yViolations(page: Page, step: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
  expect(summary, `accessibility problems at step "${step}"`).toEqual([]);
}

test("full journey: location, live AQI, profile, advice, tabs, day plan, chat", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(DELHI);

  // The browser must only ever talk to our own server.
  const outside: string[] = [];
  page.on("request", (req) => {
    const host = new URL(req.url()).hostname;
    if (host !== "localhost") outside.push(req.url());
  });

  await mockApi(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Urban Air Quality Assistant",
    }),
  ).toBeVisible();
  await expectNoA11yViolations(page, "landing");

  // 1. Location → live AQI card with source, station and time.
  await page.getByRole("button", { name: "Use my location" }).click();
  const card = page.getByRole("region", { name: /Air quality/i }).first();
  await expect(page.getByText("253", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Poor", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Talkatora Garden/).first()).toBeVisible();
  await expect(page.getByText(/CPCB/).first()).toBeVisible();
  await expect(card).toBeVisible();

  // 2. Household profile, filled in with the keyboard-accessible form.
  await page.getByRole("button", { name: "More children" }).click();
  await page.getByRole("button", { name: "More children" }).click();
  await page
    .getByLabel("How do you usually travel to work or school?")
    .selectOption("metro");
  await page.getByLabel("Distance one way (km)").fill("12");
  await page.getByLabel("Children play outside").check();
  await page.getByRole("button", { name: "Save my profile" }).click();

  // 3. Advice: verdict chips, three tabs, every card has why + impact.
  const advice = page.getByRole("region", { name: /Today's advice/ });
  await expect(
    advice.getByRole("list", { name: "Who can go out today" }),
  ).toBeVisible();
  await expect(advice.getByText("Avoid", { exact: true })).toBeVisible();
  await expectNoA11yViolations(page, "advice");

  for (const tab of ["Routine", "Indoor", "Sustainable"]) {
    await advice.getByRole("tab", { name: new RegExp(tab) }).click();
    const list = advice.getByRole("list", { name: `${tab} actions` });
    const cards = list.getByRole("article");
    await expect(cards).toHaveCount(2);
    for (const c of await cards.all()) {
      await expect(c.getByText("Why:")).toBeVisible();
      await expect(c.getByText("Impact:")).toBeVisible();
    }
  }
  // Indoor checklist ticks.
  await advice.getByRole("tab", { name: /Indoor/ }).click();
  await advice.getByRole("checkbox", { name: "Done" }).first().check();
  await expect(advice.getByText(/1 of 2 done/)).toBeVisible();

  // Keyboard: arrow keys move between tabs.
  await advice.getByRole("tab", { name: /Indoor/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(advice.getByRole("tab", { name: /Sustainable/ })).toBeFocused();

  // Day plan strip.
  const plan = advice.getByRole("list", { name: "Day plan" });
  await expect(plan.getByRole("listitem")).toHaveCount(3);
  await expect(plan.getByText("Now")).toBeVisible();

  // 4. Chat with a suggested question.
  const chat = page.getByRole("region", { name: "Ask the assistant" });
  await chat.getByRole("button", { name: /play cricket/ }).click();
  await expect(chat.getByText(/keep cricket indoors/)).toBeVisible();
  await expect(chat.getByText(/Live reading: AQI 253/)).toBeVisible();
  await expect(chat.getByText(/Not medical advice/)).toBeVisible();
  await expectNoA11yViolations(page, "chat");

  expect(outside, "the browser called a third-party server").toEqual([]);
});

test("sample profile shows advice tabs and day plan", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Parent in Delhi/ }).click();
  await expect(
    page.getByRole("region", { name: "Sample profile in use" }),
  ).toBeVisible();
  const advice = page.getByRole("region", { name: /Today's advice/ });
  await expect(advice.getByRole("tab")).toHaveCount(3);
  await expect(advice.getByRole("list", { name: "Day plan" })).toBeVisible();
  await expectNoA11yViolations(page, "sample profile");
});

test("error states are accessible: form errors and live data unavailable", async ({
  page,
}) => {
  await page.route("**/api/aqi?**", (route) =>
    route.fulfill({
      status: 503,
      json: {
        status: "unavailable",
        message:
          "Live data unavailable. We could not get a reading from CPCB or OpenAQ right now.",
        attempts: [{ source: "cpcb", ok: false, reason: "Timed out" }],
      },
    }),
  );
  await page.route("**/api/places?**", (route) =>
    route.fulfill({
      json: { places: [{ label: "New Delhi, Delhi", ...DELHI }] },
    }),
  );
  await page.goto("/");

  // Empty form: errors are announced, focused, and pass the scan.
  await page.getByRole("button", { name: "Save my profile" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expectNoA11yViolations(page, "form errors");

  // Search with the keyboard only.
  const search = page.getByLabel("Or search for a city or area in India");
  await search.fill("Delhi");
  await search.press("Enter");
  await expect(page.getByText(/Live data unavailable/).first()).toBeVisible();
  // No reading is shown: no AQI card, no pollutant index.
  await expect(page.getByText(/Pollutant index/)).toHaveCount(0);
  await expectNoA11yViolations(page, "live data unavailable");
});

test("security headers are sent", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("connect-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-powered-by"]).toBeUndefined();
});
