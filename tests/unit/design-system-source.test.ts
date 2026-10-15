import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readSource = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8") : "";

describe("Living Brand System source", () => {
  it("pins the approved canonical commit", () => {
    expect(existsSync("docs/design-system-sync.md")).toBe(true);

    const syncDocument = readSource("docs/design-system-sync.md");

    expect(syncDocument).toContain(
      "bd25ee2901136cf46bb57100d563ec203c2dbeb8",
    );
  });
});
