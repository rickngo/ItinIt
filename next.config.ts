import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  reactCompiler: true,
  // No other site can show this one inside itself, and browsers don't guess file types.
  headers: () => [
    {
      source: "/:path*",
      headers: [
        {
          key: "Content-Security-Policy",
          value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
        },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
    // The address is the invitation, so no other site or search engine learns it.
    {
      source: "/invite/:token",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
  ],
  // One page shows every trip and section and opens invite links, and reads the address itself. See lib/address.ts.
  rewrites: () => [
    { source: "/trips/:trip", destination: "/" },
    { source: "/trips/:trip/:section(activities|stays|transport)", destination: "/" },
    { source: "/invite/:token", destination: "/" },
  ],
  // Offers a sample trip on beta and in local development, never in production.
  env: {
    SAMPLE_TRIP: process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development" ? "1" : "",
  },
  // Read from disk by the search itself, so the build can't see that it needs the file.
  outputFileTracingIncludes: { "/api/places": ["./lib/data/places.txt"] },
  turbopack: { root: process.cwd() },
};
export default config;
