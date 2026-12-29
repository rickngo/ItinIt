import type { NextConfig } from "next";
import { cloudConfigured } from "./lib/cloud/config";
import { signedInBefore } from "./lib/cloud/signedIn";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  reactCompiler: true,
  headers: () => [
    {
      source: "/:path*",
      headers: [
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
  // Someone who was signed in last time gets the planner along with the page. Others load it once needed.
  rewrites: () => {
    const pages = ["/", "/trips/:trip", "/trips/:trip/:section(activities|stays|transport)"];
    const signedIn = pages.map((source) => ({
      source,
      has: [{ type: "cookie" as const, key: signedInBefore }],
      destination: "/signed-in",
    }));
    const others = [...pages.slice(1), "/invite/:token"].map((source) => ({ source, destination: "/" }));
    return { beforeFiles: cloudConfigured ? signedIn : [], afterFiles: others, fallback: [] };
  },
  // SAMPLE_TRIP offers a sample trip on beta and in local development, never in production.
  env: {
    RELEASE: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "",
    COMMIT: process.env.VERCEL_GIT_COMMIT_SHA ?? "",
    SAMPLE_TRIP: process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development" ? "1" : "",
  },
  // Read from disk by the search itself, so the build can't see that it needs the file.
  outputFileTracingIncludes: { "/api/places": ["./lib/data/places.txt"] },
  turbopack: { root: process.cwd() },
};
export default config;
