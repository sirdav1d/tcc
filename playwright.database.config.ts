import { defineConfig } from "@playwright/test";
import { testEnvironment } from "./tests/e2e/support/fixtures";
testEnvironment();
export default defineConfig({ testDir: "./tests/e2e/database", testMatch: "**/*.spec.ts", workers: 1, timeout: 90_000, outputDir: "test-results/database", reporter: "list" });
