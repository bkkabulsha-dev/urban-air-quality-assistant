// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [p] : [];
  });
}

describe("server caching", () => {
  // Plain "use cache" lives in one server's memory, which Vercel's
  // short-lived servers lose between requests. "use cache: remote" is stored
  // in the platform's shared cache, so the 15-minute cache really works.
  it('uses "use cache: remote" everywhere, so it is shared on Vercel', () => {
    const directives = sourceFiles("src").flatMap((f) =>
      [
        ...readFileSync(f, "utf8").matchAll(/["']use cache(?::\s*(\w+))?["']/g),
      ].map((m) => `${f}: ${m[0]}`),
    );
    expect(directives.length).toBeGreaterThanOrEqual(5);
    expect(directives.filter((d) => !d.includes("use cache: remote"))).toEqual(
      [],
    );
  });

  it("keeps the 15-minute AQI cache profile", async () => {
    const { default: config } = await import("../../next.config");
    // Refresh after 15 min; never older than 20 min, even if a background
    // refresh is lost on a serverless host.
    expect(config.cacheLife?.aqi).toMatchObject({
      revalidate: 900,
      expire: 1200,
    });
  });
});
