import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  cacheLife: {
    // Live AQI: reuse a reading for 15 minutes, never serve one older than 1 hour.
    aqi: {
      stale: 300,
      revalidate: 900,
      expire: 3600,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
