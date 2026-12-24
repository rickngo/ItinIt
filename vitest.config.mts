import { configDefaults, defineConfig } from "vitest/config";

const env = { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture", TZ: "America/Edmonton" };
Object.assign(process.env, env);

/** One kind of test. */
const kind = (name: string, more = {}) => ({
  extends: true as const,
  test: { name, include: [`tests/${name}/**/*.test.{ts,tsx}`], ...more },
});
/** Its own made-up cloud, on another port than the browser tests use. */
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
    // The runner itself is idle most of the time, so every processor can run tests.
    maxWorkers: "100%",
    // A page that loads again makes a new Supabase client, which it warns about. jsdom can't load another page.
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
