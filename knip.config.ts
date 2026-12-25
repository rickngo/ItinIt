import type { KnipConfig } from "knip";

const config: KnipConfig = {
  // The browser loads the service worker by its address.
  entry: ["public/sw.js"],
  // Tests share helpers that only some of them need.
  ignoreIssues: { "tests/**": ["exports"] },
};
export default config;
