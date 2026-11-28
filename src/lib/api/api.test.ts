import { describe, expect, it } from "vitest";

import { clientKey, createRateLimiter } from "./rate-limit";
import { aqiQuerySchema, placesQuerySchema, readParams } from "./schemas";

describe("aqiQuerySchema", () => {
  it("accepts coordinates", () => {
    const parsed = aqiQuerySchema.parse({ lat: "28.61", lon: "77.21" });
    expect(parsed).toMatchObject({ lat: 28.61, lon: 77.21 });
  });

  it("accepts a city name and cleans it", () => {
    expect(aqiQuerySchema.parse({ city: "  Navi\u0000  Mumbai " }).city).toBe(
      "Navi Mumbai",
    );
  });

  it("rejects missing or bad input", () => {
    expect(aqiQuerySchema.safeParse({}).success).toBe(false);
    expect(aqiQuerySchema.safeParse({ lat: "28.6" }).success).toBe(false);
    expect(aqiQuerySchema.safeParse({ lat: "abc", lon: "77" }).success).toBe(
      false,
    );
    expect(aqiQuerySchema.safeParse({ lat: "128", lon: "77" }).success).toBe(
      false,
    );
    expect(aqiQuerySchema.safeParse({ city: "x".repeat(101) }).success).toBe(
      false,
    );
  });
});

describe("placesQuerySchema", () => {
  it("needs at least 2 characters", () => {
    expect(placesQuerySchema.safeParse({ q: "N" }).success).toBe(false);
    expect(placesQuerySchema.safeParse({ q: "Noida" }).success).toBe(true);
  });
});

describe("readParams", () => {
  it("reads only known keys and drops empty ones", () => {
    const url = new URL("http://x/api/aqi?lat=1&lon=&evil=1");
    expect(readParams(url, ["lat", "lon"])).toEqual({ lat: "1" });
  });
});

describe("createRateLimiter", () => {
  it("blocks after the limit and recovers after the window", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(limiter.check("a", 0).ok).toBe(true);
    expect(limiter.check("a", 100).ok).toBe(true);
    const blocked = limiter.check("a", 200);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
    expect(limiter.check("b", 200).ok).toBe(true);
    expect(limiter.check("a", 1100).ok).toBe(true);
  });
});

describe("clientKey", () => {
  it("uses the first forwarded address", () => {
    expect(
      clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })),
    ).toBe("1.2.3.4");
    expect(clientKey(new Headers())).toBe("anonymous");
  });
});
