import { defineConfig, devices } from "@playwright/test";

import { testEnvironment } from "./tests/e2e/support/fixtures";
const env = testEnvironment();
for (const key of ["RUN_LEVEL_ZERO_LIVE", "RUN_CONFIG_CHAT_LIVE", "RUN_CONFIG_PERSISTENCE"]) process.env[key] = env[key] ?? "false";
const port = 3200;
const live = env.RUN_LEVEL_ZERO_LIVE === "true" || env.RUN_CONFIG_CHAT_LIVE === "true";
const providerPort = 3301;


export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /(?:authenticated-smoke|simulation-conversation|pedagogy-journeys|sdr-progression|continuous-journey|private-boundaries|academic-export-download)\.spec\.ts/,
  testIgnore: /database\//,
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
    trace: "off",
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
      grep: /completes authenticated level zero|revisits level zero|AI configurator draft|navigates with the sidebar|accessible analytics charts|Profile AI report|celebrates a saved company context|admin tests every simulation level/,
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: [
    ...(live ? [] : [{
      command: "node tests/e2e/support/provider-server.ts",
      url: `http://127.0.0.1:${providerPort}/health`,
      reuseExistingServer: false,
      env: { E2E_PROVIDER_PORT: String(providerPort) },
    }, appServer(3201, true)]),
    appServer(port, false),
  ],
});

function appServer(serverPort: number, synthetic: boolean) {
  return {
    command: `npm run dev -- --port ${serverPort} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${serverPort}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...env,
      ...providerEnvironment(synthetic),
      NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${serverPort}`,
    },
  };
}

function providerEnvironment(synthetic: boolean) {
  if (synthetic) return {
    AI_LIVE_MODE: "true", AI_PROVIDER_BASE_URL: `http://127.0.0.1:${providerPort}/v1`,
    GROQ_API_KEY: "", OPENROUTER_API_KEY: "", NEXT_DIST_DIR: ".next-auth-e2e-synthetic",
  };
  return {
    AI_LIVE_MODE: String(live), AI_PROVIDER_BASE_URL: "",
    GROQ_API_KEY: providerKey("GROQ_API_KEY"), OPENROUTER_API_KEY: providerKey("OPENROUTER_API_KEY"),
    NEXT_DIST_DIR: ".next-auth-e2e",
  };
}

function providerKey(name: string) {
  return live ? env[name] ?? "" : "";
}
