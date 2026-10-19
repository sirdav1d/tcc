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

it("round trips special credentials without shell evaluation", async () => {
  const { readEnvFile } = await import("../../scripts/env-file.mjs");
  const directory = mkdtempSync(join(tmpdir(), "tcc-env-file-"));
  temporaryDirectories.push(directory);
  const path = join(directory, ".env");
  const password = ' space "quote" \\ # $ ` single\'\nnext line ';
  upsertEnvValues(path, { PASSWORD: password });
  expect(readEnvFile(path).values.get("PASSWORD")).toBe(password);
});

it("resolves process then explicit file then local then default", async () => {
  const { resolveEnvironment, upsertEnvValues } = await import("../../scripts/env-file.mjs");
  const directory = mkdtempSync(join(tmpdir(), "tcc-env-file-"));
  temporaryDirectories.push(directory);
  upsertEnvValues(join(directory, ".env"), { DEFAULT: "yes", VALUE: "default" });
  upsertEnvValues(join(directory, ".env.local"), { VALUE: "local" });
  upsertEnvValues(join(directory, "custom"), { VALUE: "explicit" });
  expect(resolveEnvironment({ ENV_FILE: "custom", OVERRIDE: "process" }, directory)).toMatchObject({ VALUE: "explicit", DEFAULT: "yes", OVERRIDE: "process" });
  expect(resolveEnvironment({ VALUE: "process" }, directory).VALUE).toBe("process");
});

it("does not inherit credentials when a higher priority layer changes project", async () => {
  const { resolveEnvironment } = await import("../../scripts/env-file.mjs");
  const directory = mkdtempSync(join(tmpdir(), "tcc-env-file-"));
  temporaryDirectories.push(directory);
  upsertEnvValues(join(directory, ".env"), { NEXT_PUBLIC_SUPABASE_URL: "https://a.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "old", NEXT_PUBLIC_SUPABASE_ANON_KEY: "old-public" });
  const result = resolveEnvironment({ NEXT_PUBLIC_SUPABASE_URL: "https://b.supabase.co" }, directory);
  expect(result.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
  expect(result.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
});
