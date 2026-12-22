import { defineConfig } from "@playwright/test";
import config from "./playwright.config";

// Tests tagged @rules need no browser, so they skip the build and the server.
export default defineConfig({ ...config, grep: /@rules/, webServer: undefined });
