import type { KnipConfig } from "knip";

const config: KnipConfig = {
  entry: ["app/sw.js/worker.js"],
  ignoreIssues: { "tests/**": ["exports"] },
};
export default config;
