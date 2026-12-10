import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: "http://localhost:3000", trace: "off", screenshot: "off", video: "off" },
  webServer: { command: "npm run dev", url: "http://localhost:3000/sign-in", reuseExistingServer: true, timeout: 120_000 },
  projects: [
    // Uses the Chrome you already have; `npx playwright install chromium` and drop `channel` to use Playwright's own.
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
});
