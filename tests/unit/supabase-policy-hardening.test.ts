import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = process.cwd();
const migrationsDirectory = join(projectRoot, "supabase/migrations");
const migrationFiles = readdirSync(migrationsDirectory)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const baselineFile = migrationFiles.find((file) =>
  /^\d{14}_consolidated_baseline\.sql$/.test(file)
);
const correctiveMigrationFile = migrationFiles.find((file) =>
  /^\d{14}_remove_legacy_billing_and_align_ai_usage\.sql$/.test(file)
);
const baselineMigration = baselineFile
  ? readFileSync(join(migrationsDirectory, baselineFile), "utf8")
  : "";
const correctiveMigration = correctiveMigrationFile
  ? readFileSync(join(migrationsDirectory, correctiveMigrationFile), "utf8")
  : "";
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
  it("mantém a baseline e uma migration incremental para corrigir o banco já aplicado", () => {
    expect(migrationFiles).toHaveLength(2);
    expect(baselineFile).toBeDefined();
    expect(correctiveMigrationFile).toBeDefined();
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
    expect(baselineMigration).toMatch(/insert into public\.tenants \(name\)/i);
    expect(baselineMigration).not.toMatch(/subscription_status|stripe_|trial_ends_at/i);
    expect(baselineMigration).not.toMatch(/ai_credits_balance|credits_debited/i);
    expect(baselineMigration).not.toMatch(/tenant_retention_events|blocked_reason/i);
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
    expect(baselineMigration).not.toMatch(/debit_ai_credits|p_credits/i);
    expect(baselineMigration).toMatch(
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

  it("remove o legado de billing e substitui a RPC por uma assinatura sem créditos", () => {
    expect(correctiveMigration).toMatch(/drop table if exists public\.stripe_events/i);
    expect(correctiveMigration).toMatch(/drop table if exists public\.tenant_retention_events/i);
    expect(correctiveMigration).toMatch(/drop function if exists public\.debit_ai_credits/i);
    expect(correctiveMigration).toMatch(
      /drop function if exists public\.record_ai_usage\([\s\S]*?numeric[\s\S]*?\)/i
    );
    expect(correctiveMigration).toMatch(
      /alter table public\.tenants[\s\S]*?drop column if exists ai_credits_balance/i
    );
    expect(correctiveMigration).toMatch(
      /alter table public\.ai_usage[\s\S]*?drop column if exists credits_debited/i
    );
    expect(correctiveMigration).toMatch(/drop type if exists public\.subscription_status/i);
    expect(correctiveMigration).toMatch(
      /create or replace function private\.handle_new_auth_user\(\)[\s\S]*?insert into public\.tenants \(name\)/i
    );
    expect(correctiveMigration).toContain(
      "create or replace function public.record_ai_usage("
    );
    expect(correctiveMigration).not.toMatch(/p_credits/i);
    expect(correctiveMigration).toMatch(
      /grant execute on function public\.record_ai_usage\([\s\S]*?\) to authenticated/i
    );
  });
});
