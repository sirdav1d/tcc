import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landing = readFileSync("src/components/landing/landing-page.tsx", "utf8");
const assets = [
  "commercial-preparation.webp",
  "visible-progress.webp",
  "seller-portrait-man.webp",
  "seller-portrait-woman.webp",
];

describe("Living Brand System imagery", () => {
  it("keeps the approved canonical assets available to the landing", () => {
    for (const asset of assets) {
      const path = `public/brand/${asset}`;

      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size, path).toBeGreaterThan(0);
      expect(landing).toContain(`/brand/${asset}`);
    }
  });
});
