import type { KnipConfig } from "knip";

const config: KnipConfig = {
  // The browser loads the service worker by its address.
  entry: ["app/sw.js/worker.js"],
  // Tests share helpers that only some of them need.
  ignoreIssues: { "tests/**": ["exports"] },
};
export default config;
