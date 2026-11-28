import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** PRD section 11 acceptance tests that need a real browser on the live site. */

async function aqiShown(page: Page): Promise<number> {
  const text = await page
    .getByText(/^Air Quality Index \d+, category /)
    .first()
    .textContent({ timeout: 90_000 });
  return Number(text?.match(/Air Quality Index (\d+)/)?.[1]);
}

async function a11yViolations(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return r.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
}

async function searchCity(page: Page, city: string) {
  const box = page.getByLabel("Or search for a city or area in India");
  await box.fill(city);
  await box.press("Enter");
  const choose = page.getByRole("list", { name: "Choose your place" });
  if (await choose.isVisible({ timeout: 8_000 }).catch(() => false)) {
    await choose.getByRole("button").first().click();
  }
}

test("T2 No fake data: with the AQI API blocked, no number is shown", async ({
  page,
}) => {
  await page.route("**/api/aqi?**", (route) => route.abort("failed"));
  await page.goto("/");
  await searchCity(page, "Delhi");
  await expect(
    page.getByText(/could not|unavailable|connection|try again/i).first(),
  ).toBeVisible();
  await expect(page.getByText(/^Air Quality Index \d+/)).toHaveCount(0);
  await expect(page.getByText(/Pollutant index/)).toHaveCount(0);
});

test("T3 Location: Mumbai then Kolkata each show their own station", async ({
  page,
}) => {
  await page.goto("/");
  await searchCity(page, "Mumbai");
  await expect(page.getByText(/Station/).first()).toBeVisible();
  await expect(page.getByText(/Mumbai - MPCB/).first()).toBeVisible();
  await aqiShown(page);

  await searchCity(page, "Kolkata");
  await expect(page.getByText(/Kolkata - WBPCB/).first()).toBeVisible();
  await expect(page.getByText(/Mumbai - MPCB/)).toHaveCount(0);
});

for (const sample of [
  "Parent in Delhi",
  "Senior in Kolkata",
  "Commuter in Noida",
]) {
  test(`T9 Sample profile "${sample}" loads full advice with live AQI`, async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: new RegExp(sample) }).click();
    const aqi = await aqiShown(page);
    expect(aqi).toBeGreaterThan(0);
    await expect(page.getByText(/CPCB|OpenAQ/).first()).toBeVisible();

    const advice = page.getByRole("region", { name: /Today's advice/ });
    await expect(
      advice.getByRole("list", { name: "Who can go out today" }),
    ).toBeVisible();
    for (const tab of ["Routine", "Indoor", "Sustainable"]) {
      await advice.getByRole("tab", { name: new RegExp(tab) }).click();
      const cards = advice
        .getByRole("list", { name: `${tab} actions` })
        .getByRole("article");
      expect(await cards.count()).toBeGreaterThanOrEqual(2);
      for (const c of await cards.all()) {
        await expect(c.getByText("Why:")).toBeVisible();
        await expect(c.getByText("Impact:")).toBeVisible();
      }
    }
    await expect(
      advice.getByRole("list", { name: "Day plan" }).getByRole("listitem"),
    ).toHaveCount(3);
    // The advice footer quotes the same live AQI as the card.
    await expect(advice.getByText(new RegExp(`AQI ${aqi} `))).toBeVisible();
  });
}

test("T8 Chat grounding: 'What is the AQI now?' matches the AQI card", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Parent in Delhi/ }).click();
  const aqi = await aqiShown(page);
  const chat = page.getByRole("region", { name: "Ask the assistant" });
  const box = chat.getByLabel("Your question");
  await box.fill("What is the AQI now?");
  await box.press("Enter");
  const answer = chat
    .getByRole("log", { name: "Conversation" })
    .locator("p", { hasText: "Assistant:" });
  await expect(answer).toContainText(String(aqi));
});

test("T10 Accessibility: keyboard-only journey and no WCAG AA problems", async ({
  page,
}) => {
  await page.goto("/");
  expect(await a11yViolations(page), "landing").toEqual([]);

  // Keyboard only: Tab to the first sample profile and press Enter.
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await page
      .getByRole("button", { name: /Parent in Delhi/ })
      .evaluate((el) => el === document.activeElement);
  }
  expect(reached, "sample profile reachable with Tab").toBe(true);
  await page.keyboard.press("Enter");
  await aqiShown(page);

  const advice = page.getByRole("region", { name: /Today's advice/ });
  const routine = advice.getByRole("tab", { name: /Routine/ });
  await expect(routine).toBeVisible();
  await routine.focus();
  await page.keyboard.press("ArrowRight");
  await expect(advice.getByRole("tab", { name: /Indoor/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    advice.getByRole("list", { name: "Indoor actions" }),
  ).toBeVisible();

  // Chat by keyboard.
  const chatBox = page.getByLabel("Your question");
  await chatBox.focus();
  await page.keyboard.type("Should I open the windows now?");
  await page.keyboard.press("Enter");
  await expect(
    page
      .getByRole("log", { name: "Conversation" })
      .locator("p", { hasText: "Assistant:" }),
  ).toBeVisible();

  expect(await a11yViolations(page), "after advice and chat").toEqual([]);
});
