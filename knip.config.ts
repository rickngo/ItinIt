import type { KnipConfig } from "knip";

const config: KnipConfig = {
  entry: ["app/sw.js/worker.js", "tests/noGoogle.mjs"],
  ignoreIssues: { "tests/**": ["exports"] },
};
export default config;
