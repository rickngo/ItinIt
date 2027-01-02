import { defineConfig } from "@playwright/test";
import { pathToFileURL } from "node:url";

const noGoogle = pathToFileURL("tests/noGoogle.mjs");
const localUrl = "http://127.0.0.1:3100";
const baseURL = process.env.PLAYWRIGHT_BASE_URL || localUrl;

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  globalSetup: "./tests/globalSetup.ts",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  workers: process.env.CI ? undefined : "100%",
  retries: process.env.CI ? 2 : 0,
  failOnFlakyTests: Boolean(process.env.CI),
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
      args: ["--host-resolver-rules=MAP *.googleapis.com ~NOTFOUND"],
    },
    viewport: { width: 1440, height: 900 },
    timezoneId: "America/Edmonton",
    trace: "retain-on-failure",
    // Outside: Requests of a service worker bypass Playwright's page.route.
    serviceWorkers: "block",
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3100",
        url: localUrl,
        timeout: 180_000,
        env: {
          NODE_OPTIONS: `--import ${noGoogle}`,
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3165",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
          NEXT_PUBLIC_GOOGLE_MAPS_KEY: "fixture",
        },
        reuseExistingServer: !process.env.CI,
      },
});
