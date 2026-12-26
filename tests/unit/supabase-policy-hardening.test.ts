import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDirectory = join(process.cwd(), "supabase/migrations");
const migrationFiles = readdirSync(migrationsDirectory)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const migrations = migrationFiles.map((file) => ({
  file,
  sql: readFileSync(join(migrationsDirectory, file), "utf8"),
}));
const hardeningMigration =
  migrations.find(({ file }) => file.endsWith("_harden_domain_mutations.sql"))
    ?.sql ?? "";
const personalUsageMigration =
  migrations.find(({ file }) => file.endsWith("_personal_ai_usage_quota.sql"))
    ?.sql ?? "";
const allMigrations = migrations.map(({ sql }) => sql).join("\n");

const removedTables = new Set(
  [...allMigrations.matchAll(/drop table if exists public\.([a-z_]+);/gi)].map((match) => match[1]),
);

const protectedTables = [
  "tenant_config",
  "tenant_config_audit",
  "user_journey",
  "simulation_sessions",
  "telemetry_xapi",
  "ai_usage",
  "tam_responses",
];

const applicationTables = [
  "ai_generation_attempts",
  "ai_usage",
  "level_two_material",
  "personal_ai_limits",
  "simulation_sessions",
  "simulation_turns",
  "telemetry_xapi",
  "tenant_config",
  "tenant_config_audit",
  "tenants",
  "user_journey",
  "users",
  "waitlist_signups",
];

const personalUsageFunctions = [
  "update_personal_ai_limit",
  "admit_ai_attempt",
  "mark_ai_attempt_uncertain",
  "cancel_uninvoked_ai_attempt",
  "settle_ai_attempt",
  "personal_ai_usage_report",
];

function tablesWithRlsMode(mode: "enable" | "force") {
  return [
    ...allMigrations.matchAll(
      new RegExp(
        `alter table public\\.([a-z_]+) ${mode} row level security`,
        "gi"
      )
    ),
  ]
    .map((match) => match[1])
    .filter((table) => !removedTables.has(table))
    .sort();
}

describe("hardening das policies Supabase", () => {
  it("mantém baseline, correção incremental e hardening de domínio", () => {
    expect(migrationFiles).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/_consolidated_baseline\.sql$/),
        expect.stringMatching(/_remove_legacy_billing_and_align_ai_usage\.sql$/),
        expect.stringMatching(/_harden_domain_mutations\.sql$/),
      ]),
    );
  });

  it("mantém RLS habilitada e forçada para todas as tabelas públicas", () => {
    expect(tablesWithRlsMode("enable")).toEqual(applicationTables);
    expect(tablesWithRlsMode("force")).toEqual(applicationTables);
  });

  it("mantém tabelas e RPCs de consumo pessoal exclusivas da service_role", () => {
    expect(personalUsageMigration).toMatch(
      /revoke all on public\.personal_ai_limits, public\.ai_generation_attempts from public, anon, authenticated/i
    );
    expect(personalUsageMigration).toMatch(
      /grant all on public\.personal_ai_limits, public\.ai_generation_attempts to service_role/i
    );

    for (const functionName of personalUsageFunctions) {
      expect(personalUsageMigration).toMatch(
        new RegExp(`revoke all on function public\\.${functionName}\\([\\s\\S]*?\\)\\s+from public, anon, authenticated`, "i")
      );
      expect(personalUsageMigration).toMatch(
        new RegExp(`grant execute on function public\\.${functionName}\\([\\s\\S]*?\\)\\s+to service_role`, "i")
      );
    }

    expect(personalUsageMigration).not.toMatch(/security definer/i);
    expect(personalUsageMigration).toMatch(/security invoker set search_path = ''/i);
  });

  it("revoga mutações diretas authenticated nas tabelas de domínio e evidência", () => {
    for (const table of protectedTables) {
      expect(hardeningMigration).toMatch(
        new RegExp(`revoke insert, update, delete on public\\.${table} from authenticated`, "i")
      );
    }
  });

  it("remove policies de escrita direta e preserva as policies de leitura", () => {
    for (const policy of [
      "tenant admins can update tenant config",
      "tenant admins can insert tenant config",
      "tenant admins can insert tenant config audit",
      "users can update own journey",
      "users can insert own journey",
      "users can insert own sessions",
      "users can update own sessions",
      "tenant members can insert own telemetry",
      "tenant members can insert tam responses",
    ]) {
      expect(hardeningMigration).toContain(`drop policy if exists "${policy}"`);
    }

    expect(allMigrations).toContain(
      'create policy "tenant members can read tenant config"'
    );
    expect(allMigrations).toContain('create policy "users can read own journey"');
    expect(allMigrations).toContain(
      'create policy "tenant members can read sessions"'
    );
  });

  it("restringe toda RPC pública de escrita à service_role", () => {
    for (const functionName of [
      "record_ai_usage",
      "save_tenant_config_with_audit",
      "complete_level_zero",
      "commit_simulation_outcome",
      "record_crm_field_event",
    ]) {
      expect(hardeningMigration).toMatch(
        new RegExp(`create or replace function public\\.${functionName}\\(`, "i")
      );
      expect(hardeningMigration).toMatch(
        new RegExp(`revoke all on function public\\.${functionName}\\([\\s\\S]*?\\)\\s+from public, anon, authenticated`, "i")
      );
      expect(hardeningMigration).toMatch(
        new RegExp(`grant execute on function public\\.${functionName}\\([\\s\\S]*?\\)\\s+to service_role`, "i")
      );
    }

    expect(hardeningMigration).not.toMatch(
      /grant execute on function public\.(?:record_ai_usage|save_tenant_config_with_audit|complete_level_zero|commit_simulation_outcome|record_crm_field_event)\([\s\S]*?\) to authenticated/i
    );
    expect(hardeningMigration).not.toMatch(/security definer/i);
    expect(hardeningMigration).toMatch(/security invoker[\s\S]*?set search_path = ''/i);
  });

  it("mantém limitações de domínio que não podem depender do cliente", () => {
    expect(hardeningMigration).toMatch(
      /alter table public\.telemetry_xapi alter column user_id set not null/i
    );
    expect(hardeningMigration).toMatch(
      /alter table public\.ai_usage alter column user_id set not null/i
    );
    expect(hardeningMigration).toMatch(
      /alter table public\.tam_responses alter column user_id set not null/i
    );
    expect(hardeningMigration).toMatch(
      /create unique index if not exists ai_usage_session_id_unique_idx[\s\S]*?on public\.ai_usage \(session_id\)[\s\S]*?where session_id is not null/i
    );
    expect(hardeningMigration).toMatch(
      /alter table public\.users add constraint users_id_tenant_id_key unique \(id, tenant_id\)/i
    );

    for (const table of [
      "tenant_config_audit",
      "user_journey",
      "simulation_sessions",
      "telemetry_xapi",
      "ai_usage",
      "tam_responses",
    ]) {
      expect(hardeningMigration).toMatch(
        new RegExp(
          `alter table public\\.${table}[\\s\\S]*?foreign key \\(user_id, tenant_id\\)[\\s\\S]*?references public\\.users \\(id, tenant_id\\)`,
          "i"
        )
      );
    }
  });
});
