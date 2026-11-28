import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * PRD section 11 acceptance tests against a deployed site, with live data
 * and the real AI (no fixed answers). Usage:
 *   LIVE_URL=https://your-app.vercel.app npm run test:live
 */
export default defineConfig({
  testDir: "./e2e-live",
  // Outside the project: OneDrive locks files Playwright writes while running.
  outputDir: join(tmpdir(), "urban-aqi-live-results"),
  timeout: 180_000,
  expect: { timeout: 90_000 },
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [["list"]],
  use: {
    baseURL:
      process.env.LIVE_URL ??
      "https://urban-air-quality-assistant-liard.vercel.app",
    trace: "retain-on-failure",
    ...devices["Pixel 7"],
  },
});
