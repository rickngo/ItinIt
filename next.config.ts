import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // Offers a sample trip on beta and in local development, never in production.
  env: {
    SAMPLE_TRIP: process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development" ? "1" : "",
  },
  turbopack: { root: process.cwd() },
};
export default config;
