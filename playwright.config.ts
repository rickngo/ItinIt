import { defineConfig } from "@playwright/test";

const localUrl = "http://127.0.0.1:3100";
const baseURL = process.env.PLAYWRIGHT_BASE_URL || localUrl;

export default defineConfig({
  testDir: "./tests",
  // The other kinds of test run in Vitest.
  testMatch: "*.spec.ts",
  globalSetup: "./tests/globalSetup.ts",
  forbidOnly: Boolean(process.env.CI),
  // Each test plans as somebody new, so any of them can run side by side.
  fullyParallel: true,
  // GitHub's machines are slower with one worker per core, so they keep the default of half.
  workers: process.env.CI ? undefined : "100%",
  // A test that passes on a retry is reported as flaky.
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
    viewport: { width: 1440, height: 900 },
    timezoneId: "America/Edmonton",
    trace: "retain-on-failure",
    // Its requests would bypass page.route. The offline tests turn it on.
    serviceWorkers: "block",
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // The offline page exists only in a production build.
        command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3100",
        url: localUrl,
        timeout: 180_000,
        env: {
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3165",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
        },
        reuseExistingServer: !process.env.CI,
      },
});
