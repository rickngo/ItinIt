import { configDefaults, defineConfig } from "vitest/config";

// The made-up cloud, on another port than the browser tests use.
const env = {
  FIXTURE_PORT: "3166",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3166",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
  TZ: "America/Edmonton",
};
Object.assign(process.env, env);

/** One kind of test. Only database and page tests need the made-up cloud. */
const kind = (name: string, cloud: boolean, more = {}) => ({
  extends: true as const,
  test: {
    name,
    include: [`tests/${name}/**/*.test.{ts,tsx}`],
    globalSetup: cloud ? ["tests/globalSetup.ts"] : [],
    ...more,
  },
});

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    exclude: configDefaults.exclude,
    env,
    testTimeout: 20_000,
    projects: [kind("rules", false), kind("database", true)],
  },
});
