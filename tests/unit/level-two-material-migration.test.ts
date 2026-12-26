import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migration = readdirSync(path.resolve("supabase/migrations")).find((file) => file.endsWith("_level_two_material.sql"));
const sql = migration ? readFileSync(path.resolve("supabase/migrations", migration), "utf8") : "";

describe("level two material migration", () => {
  it("stores one material per company, keyed by the company and the context version", () => {
    expect(sql).toMatch(/create table public\.level_two_material\s*\(\s*tenant_id uuid primary key references public\.tenants\(id\) on delete cascade,\s*config_version timestamptz not null,\s*content jsonb not null/);
  });

  it("keeps the table closed to browsers and open only to the server role", () => {
    expect(sql).toMatch(/alter table public\.level_two_material enable row level security;/);
    expect(sql).toMatch(/alter table public\.level_two_material force row level security;/);
    expect(sql).toMatch(/revoke all on public\.level_two_material from public, anon, authenticated;/);
    expect(sql).toMatch(/grant all on public\.level_two_material to service_role;/);
    expect(sql).not.toMatch(/create policy/);
  });

  it("allows the new generation activity in the attempts ledger without dropping the old ones", () => {
    expect(sql).toMatch(/check \(activity in \('simulation', 'level-zero-examples', 'tenant-configuration', 'level-two-material'\)\)/);
  });
});
