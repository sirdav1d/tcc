import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  mergeEnvText,
  upsertEnvValues,
} from "../../scripts/env-file.mjs";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

describe("env-file", () => {
  it("merges only empty keys without changing comments or populated values", () => {
    const result = mergeEnvText(
      "# local credentials\nAPI_URL=https://old.example\nEMPTY=\n",
      {
        API_URL: "https://new.example",
        EMPTY: "filled value",
        NEW_VALUE: "with space",
      }
    );

    expect(result.changed).toEqual(["EMPTY", "NEW_VALUE"]);
    expect(result.output).toBe(
      "# local credentials\nAPI_URL=https://old.example\nEMPTY=\"filled value\"\n\nNEW_VALUE=\"with space\"\n"
    );
  });

  it("writes the merged output to the requested env file", () => {
    const directory = mkdtempSync(join(tmpdir(), "tcc-env-file-"));
    temporaryDirectories.push(directory);
    const filePath = join(directory, ".env");

    const changed = upsertEnvValues(filePath, { LOCAL_TEST_ADMIN_EMAIL: "admin@example.com" });

    expect(changed).toEqual(["LOCAL_TEST_ADMIN_EMAIL"]);
    expect(readFileSync(filePath, "utf8")).toBe(
      "LOCAL_TEST_ADMIN_EMAIL=admin@example.com\n"
    );
  });
});
