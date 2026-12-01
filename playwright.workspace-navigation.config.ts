import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/workspace-navigation",
  use: { baseURL: "http://localhost:3124", screenshot: "only-on-failure" },
  outputDir: "./test-results/workspace-navigation",
  workers: 1,
  webServer: {
    command: "PORT=3124 npm run dev",
    url: "http://localhost:3124",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
