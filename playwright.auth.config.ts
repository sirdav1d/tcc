import { defineConfig, devices } from "@playwright/test";

const port = 3200;

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /authenticated-smoke\.spec\.ts/,
  timeout: 90_000,
  workers: 1,
  expect: {
    timeout: 15_000,
  },
  outputDir: "test-results/playwright-auth",
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report-auth" }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium-auth",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1366, height: 900 },
      },
    },
    {
      name: "chromium-auth-mobile",
      grep: /completes authenticated level zero|revisits level zero|AI configurator draft|navigates with the sidebar|accessible analytics charts|Profile AI report/,
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${port} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      AI_LIVE_MODE: process.env.RUN_LEVEL_ZERO_LIVE === "true" || process.env.RUN_CONFIG_CHAT_LIVE === "true" ? "true" : "false",
      NEXT_DIST_DIR: ".next-auth-e2e",
      NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${port}`,
    },
  },
});
