import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDirectory = join(process.cwd(), "supabase/migrations");
const finalMigrationFile = readdirSync(migrationsDirectory)
  .filter((file) => file.endsWith("_harden_domain_mutations.sql"))
  .sort()
  .at(-1);
const finalMigration = finalMigrationFile
  ? readFileSync(join(migrationsDirectory, finalMigrationFile), "utf8")
  : "";

function functionBody(name: string) {
  const match = finalMigration.match(
    new RegExp(
      `create or replace function public\\.${name}\\([\\s\\S]*?\\n\\$\\$;`,
      "i"
    )
  );

  return match?.[0] ?? "";
}

describe("RPCs atômicas de domínio", () => {
  it("salva configuração e auditoria no mesmo bloco de função", () => {
    const sql = functionBody("save_tenant_config_with_audit");

    expect(sql).toContain("select to_jsonb(tenant_config)");
    expect(sql).toContain("insert into public.tenant_config (");
    expect(sql).toContain("on conflict (tenant_id) do update");
    expect(sql).toContain("insert into public.tenant_config_audit (");
    expect(sql).toContain("return query select to_jsonb(v_config), v_audit_id");
  });

  it("conclui nível zero junto com jornada e telemetria", () => {
    const sql = functionBody("complete_level_zero");

    expect(sql).toContain("for update");
    expect(sql).toContain("insert into public.simulation_sessions (");
    expect(sql).toContain("insert into public.user_journey (");
    expect(sql).toContain("on conflict (tenant_id, user_id) do update");
    expect(sql).toContain("insert into public.telemetry_xapi (");
    expect(sql).toContain("jsonb_array_elements(");
  });

  it("impede uso duplicado de IA e vincula resultado à sessão do mesmo actor", () => {
    const sql = functionBody("commit_simulation_outcome");

    expect(sql).toMatch(
      /from public\.simulation_sessions[\s\S]*?where id = p_session_id[\s\S]*?and tenant_id = p_tenant_id[\s\S]*?and user_id = p_user_id[\s\S]*?for update/i
    );
    expect(sql).toMatch(
      /exists \([\s\S]*?from public\.ai_usage[\s\S]*?where session_id = p_session_id/i
    );
    expect(sql).toContain("raise exception 'A sessão não pertence ao usuário e tenant informados.'");
    expect(sql).toContain("update public.simulation_sessions");
    expect(sql).toMatch(
      /in \('completed', 'failed', 'abandoned', 'game_over'\)/i
    );
    expect(sql).toContain("insert into public.ai_usage (");
    expect(sql).toContain("insert into public.telemetry_xapi (");
  });

  it("persiste CRM e telemetria somente após travar uma sessão pertencente ao actor", () => {
    const sql = functionBody("record_crm_field_event");

    expect(sql).toMatch(
      /from public\.simulation_sessions[\s\S]*?where id = p_session_id[\s\S]*?and tenant_id = p_tenant_id[\s\S]*?and user_id = p_user_id[\s\S]*?for update/i
    );
    expect(sql).toContain("update public.simulation_sessions");
    expect(sql).toContain("insert into public.telemetry_xapi (");
    expect(sql).toContain("jsonb_array_elements(");
  });

  it("mantém record_ai_usage como compatibilidade server-only com validação de sessão", () => {
    const sql = functionBody("record_ai_usage");

    expect(sql).toMatch(
      /from public\.simulation_sessions[\s\S]*?where id = p_session_id[\s\S]*?and tenant_id = p_tenant_id[\s\S]*?and user_id = p_user_id[\s\S]*?for update/i
    );
    expect(sql).toContain("insert into public.ai_usage (");
  });
});
