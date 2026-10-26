// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const binaries = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/16/bin"].find((folder) => existsSync(path.join(folder, "initdb")));
const available = !!binaries && process.getuid?.() !== 0;
let directory = "";
let started = false;
describe.skipIf(!available)("seller management database isolation", () => {
  beforeAll(() => {
    directory = mkdtempSync(path.join(tmpdir(), "cernify-sellers-pg-"));
    execFileSync(path.join(binaries!, "initdb"), ["-D", path.join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
    execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"], { stdio: "pipe" });
    started = true;
  }, 20000);
  afterAll(() => {
    if (started) execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    if (directory) rmSync(directory, { recursive: true, force: true });
  });
  it("enforces company ownership, confirms email changes and revokes access without deleting training", () => {
    const output = execFileSync(path.join(binaries!, "psql"), ["-h", directory, "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", path.resolve("tests/unit/support/seller-management.sql")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    expect(output).toContain("seller-management-verified");
  });
});
