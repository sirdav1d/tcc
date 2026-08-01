import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = process.cwd();
const migrationsDirectory = join(projectRoot, "supabase/migrations");
const migrationFiles = readdirSync(migrationsDirectory)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const migration = migrationFiles
  .map((file) => readFileSync(join(migrationsDirectory, file), "utf8"))
  .join("\n");

const applicationTables = [
  "ai_usage",
  "simulation_sessions",
  "tam_responses",
  "telemetry_xapi",
  "tenant_config",
  "tenant_config_audit",
  "tenants",
  "user_journey",
  "users",
];

function tablesWithRlsMode(mode: "enable" | "force") {
  return [
    ...migration.matchAll(
      new RegExp(
        `alter table public\\.([a-z_]+) ${mode} row level security`,
        "gi"
      )
    ),
  ]
    .map((match) => match[1])
    .sort();
}

describe("baseline consolidada do Supabase", () => {
  it("mantém exatamente uma migration criada para a baseline", () => {
    expect(migrationFiles).toHaveLength(1);
    expect(migrationFiles[0]).toMatch(/^\d{14}_consolidated_baseline\.sql$/);
  });

  it("cria diretamente as nove tabelas públicas da aplicação", () => {
    const createdTables = [
      ...migration.matchAll(
        /create table(?: if not exists)? public\.([a-z_]+)/gi
      ),
    ]
      .map((match) => match[1])
      .sort();

    expect(createdTables).toEqual(applicationTables);
  });

  it("habilita e força RLS em todas as tabelas públicas da aplicação", () => {
    expect(tablesWithRlsMode("enable")).toEqual(applicationTables);
    expect(tablesWithRlsMode("force")).toEqual(applicationTables);
  });

  it("provisiona tenants gratuitos sem limites de uso", () => {
    expect(migration).toMatch(/insert into public\.tenants \(name\)/i);
    expect(migration).not.toMatch(/subscription_status|stripe_|trial_ends_at/i);
    expect(migration).not.toMatch(/ai_credits_balance|credits_debited/i);
    expect(migration).not.toMatch(/tenant_retention_events|blocked_reason/i);
  });

  it("expõe o registro de uso de IA somente ao papel authenticated", () => {
    expect(migration).toContain(
      "create or replace function public.record_ai_usage("
    );
    expect(migration).toMatch(
      /revoke all on function public\.record_ai_usage\([\s\S]*?\) from public, anon, authenticated/i
    );
    expect(migration).toMatch(
      /grant execute on function public\.record_ai_usage\([\s\S]*?\) to authenticated/i
    );
    expect(migration).not.toMatch(/debit_ai_credits|p_credits/i);
    expect(migration).toMatch(
      /insert into public\.ai_usage \([\s\S]*?estimated_cost_usd[\s\S]*?\)/i
    );
  });

  it("revoga privilégios amplos antes de conceder somente operações necessárias", () => {
    expect(migration).toContain(
      "revoke all privileges on all tables in schema public from public, anon, authenticated"
    );
    expect(migration).toContain(
      "alter default privileges in schema public revoke all privileges on tables from authenticated"
    );
    expect(migration).toContain(
      "grant update (name) on public.tenants to authenticated"
    );
    expect(migration).toContain(
      "grant update (full_name) on public.users to authenticated"
    );
    expect(migration).not.toMatch(
      /grant\s+select,\s*insert,\s*update,\s*delete\s+on\s+all\s+tables/i
    );
    expect(migration).not.toMatch(/grant\s+update\s+on\s+public\.tenants/i);
    expect(migration).not.toMatch(/grant\s+update\s+on\s+public\.users/i);
    expect(migration).not.toMatch(
      /grant\s+insert(?:,\s*update)?\s+on\s+public\.ai_usage/i
    );
  });

  it("remove índices redundantes e a policy de delete sem privilégio correspondente", () => {
    expect(migration).not.toMatch(
      /create index(?: if not exists)? tenant_config_tenant_id_idx/i
    );
    expect(migration).not.toMatch(
      /create index(?: if not exists)? user_journey_tenant_user_idx/i
    );
    expect(migration).not.toContain(
      'create policy "users can delete own sessions"'
    );
  });
});
