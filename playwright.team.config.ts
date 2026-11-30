import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/team",
  testMatch: "*.spec.ts",
  outputDir: "./test-results/team",
  workers: 1,
  use: {
    baseURL: "http://localhost:3121",
    timezoneId: "America/Guatemala",
    locale: "en-US",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "PORT=3121 npm run dev",
    url: "http://localhost:3121",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
