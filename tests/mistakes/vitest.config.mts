import { join } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": join(import.meta.dirname, "../..") } },
  test: { env: { TZ: "America/Edmonton" }, include: ["tests/rules/**/*.test.ts"] },
});
