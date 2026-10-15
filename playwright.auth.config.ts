import { defineConfig, devices } from "@playwright/test";
import { testEnvironment } from "./tests/e2e/support/fixtures";

const env = testEnvironment();
const port = 3200;

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "authenticated-smoke.spec.ts",
  timeout: 90_000,
  workers: 1,
  expect: { timeout: 15_000 },
  outputDir: "test-results/playwright-auth",
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report-auth" }]],
  use: { baseURL: `http://127.0.0.1:${port}`, screenshot: "only-on-failure", trace: "off" },
  projects: [
    { name: "chromium-auth", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
    { name: "chromium-auth-mobile", use: { ...devices["Pixel 5"], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: `npm run dev -- --port ${port} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ...env, AI_LIVE_MODE: "false", AI_PROVIDER_BASE_URL: "", GROQ_API_KEY: "", OPENROUTER_API_KEY: "",
      NEXT_DIST_DIR: ".next-auth-e2e", NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${port}` },
  },
});
