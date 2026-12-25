import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  reactCompiler: true,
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
  rewrites: () => [
    { source: "/trips/:trip", destination: "/" },
    { source: "/trips/:trip/:section(activities|stays|transport)", destination: "/" },
    { source: "/invite/:token", destination: "/" },
  ],
  // SAMPLE_TRIP offers a sample trip on beta and in local development, never in production.
  env: {
    RELEASE: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "",
    SAMPLE_TRIP: process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development" ? "1" : "",
  },
  // Read from disk by the search itself, so the build can't see that it needs the file.
  outputFileTracingIncludes: { "/api/places": ["./lib/data/places.txt"] },
  turbopack: { root: process.cwd() },
};
export default config;
