import { configDefaults, defineConfig } from "vitest/config";

const env = { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture", TZ: "America/Edmonton" };
Object.assign(process.env, env);

const kind = (name: string, more = {}) => ({
  extends: true as const,
  test: { name, include: [`tests/${name}/**/*.test.{ts,tsx}`], ...more },
});
const cloud = (port: number) => ({
  globalSetup: ["tests/globalSetup.ts"],
  env: { FIXTURE_PORT: String(port), NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + port },
});

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    exclude: configDefaults.exclude,
    env,
    testTimeout: 20_000,
    maxWorkers: "100%",
    // Outside: Supabase warns about the new client of a page that loads again, and jsdom can't load another page.
    onConsoleLog: (text) => !/Multiple GoTrueClient instances|Not implemented: navigation/.test(text),
    projects: [
      kind("rules"),
      kind("database", cloud(3166)),
      kind("page", {
        ...cloud(3167),
        environment: "jsdom",
        environmentOptions: { jsdom: { url: "http://127.0.0.1:3100/" } },
        setupFiles: ["tests/page/browser.ts"],
      }),
    ],
  },
});
