import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const directory = join(process.cwd(), "supabase/migrations");
const migrationFiles = readdirSync(directory).filter((file) =>
  file.endsWith("_create_waitlist_signups.sql"),
);
const [migrationFile] = migrationFiles;
const migration = migrationFile
  ? readFileSync(join(directory, migrationFile), "utf8")
  : "";

const normalizeSql = (statement: string) =>
  statement.replace(/\s+/g, " ").trim().toLowerCase();

describe("waitlist migration security", () => {
  it("creates a normalized unique email table with forced RLS", () => {
    expect(migrationFiles).toHaveLength(1);
    expect(migration).toMatch(/create table public\.waitlist_signups/i);
    expect(migration).toMatch(/email text not null/i);
    expect(migration).toMatch(/unique \(email\)/i);
    expect(migration).toMatch(/email = lower\(btrim\(email\)\)/i);
    expect(migration).toMatch(/char_length\(email\) between 3 and 254/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/force row level security/i);
  });

  it("exposes only insert to service_role and creates no public policy", () => {
    expect(migration).toMatch(
      /revoke all privileges on table public\.waitlist_signups[\s\S]*?from public, anon, authenticated, service_role/i,
    );
    const tableGrants = (migration.match(/grant\s+[^;]+;/gi) ?? [])
      .map(normalizeSql)
      .filter((statement) =>
        statement.includes("on table public.waitlist_signups"),
      );
    expect(tableGrants).toEqual([
      "grant insert on table public.waitlist_signups to service_role;",
    ]);
    expect(migration).not.toMatch(/create policy/i);
  });
});
