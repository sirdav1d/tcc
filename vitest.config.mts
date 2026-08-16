import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/unit/server-only.ts"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/.next/**"],
    globals: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        "src/**/*.generated.{ts,tsx}",
        "src/app/**/{page,layout,loading,error,global-error,not-found}.tsx",
        "src/components/ai-elements/**",
        "src/components/brand/**",
        "src/components/landing/**",
        "src/components/layout/**",
        "src/components/ui/**",
        "src/providers/**",
        "src/constants/brand.ts",
      ],
      reporter: ["text", "json", "json-summary"],
      thresholds: {
        "src/helpers/auth/paths.ts": { lines: 90 },
        "src/helpers/game/pedagogy.ts": { lines: 90 },
      },
    },
  },
});
