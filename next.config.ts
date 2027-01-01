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
    {
      source: "/invite/:token",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
  ],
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
  env: {
    COMMIT: process.env.VERCEL_GIT_COMMIT_SHA ?? "",
    SAMPLE_TRIP: process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development" ? "1" : "",
  },
  // Outside: The build can't see that a file is needed when it is read from disk.
  outputFileTracingIncludes: { "/api/places": ["./lib/data/places.txt"] },
  turbopack: { root: process.cwd() },
};
export default config;
