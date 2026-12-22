import { defineConfig } from "@playwright/test";

const localUrl = "http://127.0.0.1:3100";
const baseURL = process.env.PLAYWRIGHT_BASE_URL || localUrl;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
    viewport: { width: 1440, height: 900 },
    timezoneId: "America/Edmonton",
    trace: "retain-on-failure",
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
        url: localUrl,
        env: {
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3165",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
        },
        reuseExistingServer: !process.env.CI,
      },
});
