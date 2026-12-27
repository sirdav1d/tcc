// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const binaries = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/16/bin"].find((folder) => existsSync(path.join(folder, "initdb")));
const available = !!binaries && process.getuid?.() !== 0;
const migrationsFolder = path.resolve("supabase/migrations");
const migrations = readdirSync(migrationsFolder).filter((file) => file.endsWith(".sql")).sort();
const authBootstrap = `
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
  banned_until timestamptz, email_confirmed_at timestamptz, invited_at timestamptz);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id));
create table auth.refresh_tokens(user_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const fixture = `
begin;
create function pg_temp.check(p_condition boolean, p_message text) returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then raise exception '%', p_message; end if;
end;
$$;
insert into public.tenants(id, name) values ('00000000-0000-4000-8000-000000000001', 'Company'), ('00000000-0000-4000-8000-000000000004', 'Other company');
insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-000000000002', 'admin@example.test'),
  ('00000000-0000-4000-8000-000000000003', 'seller@example.test'),
  ('00000000-0000-4000-8000-000000000005', 'other-admin@example.test');
insert into public.users(id, tenant_id, role, email) values
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'admin', 'admin@example.test'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'sdr', 'seller@example.test'),
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000004', 'admin', 'other-admin@example.test');
insert into public.tenant_config(tenant_id, ideal_customer_profile) values ('00000000-0000-4000-8000-000000000001', 'Empresas B2B');
insert into public.user_journey(tenant_id, user_id, current_level, phase)
  values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 1, 'simulation');

do $$
declare
  v_invalid jsonb;
  v_valid jsonb;
  v_nine jsonb := (select jsonb_agg('Condição ' || g) from generate_series(1, 9) g);
begin
  foreach v_invalid in array array['{"text":"Garantia de 1 ano"}', '"Garantia de 1 ano"', '[1]', '["Garantia de 1 ano",5]',
    '["ab"]', jsonb_build_array(repeat('x', 121)), v_nine]::jsonb[]
  loop
    begin
      update public.tenant_config set offer_conditions = v_invalid where tenant_id = '00000000-0000-4000-8000-000000000001';
      raise exception 'Invalid offer conditions accepted: %', v_invalid;
    exception when check_violation then null;
    end;
  end loop;
  foreach v_valid in array array['[]', '["Garantia de 1 ano"]',
    jsonb_build_array('abc', repeat('x', 120), 'Condição 3', 'Condição 4', 'Condição 5', 'Condição 6', 'Condição 7', 'Condição 8')]::jsonb[]
  loop
    update public.tenant_config set offer_conditions = v_valid where tenant_id = '00000000-0000-4000-8000-000000000001';
  end loop;
end $$;

do $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v_admin uuid := '00000000-0000-4000-8000-000000000002';
  v_conditions jsonb := '["Garantia de 1 ano","12x sem juros","Entrega em 5 dias"]';
  v_config jsonb := '{"sales_framework":"BANT","ideal_customer_profile":"Empresas B2C","market":"Varejo","average_ticket":1000,
    "product_pain_points":[],"common_objections":[],"decision_criteria":[],"icp_criteria":{"segments":["B2C"],"size":null,"redFlags":["Sem orçamento"]}}';
begin
  perform public.save_tenant_config_with_audit(v_tenant, v_admin, v_config || jsonb_build_object('offer_conditions', v_conditions));
  perform public.save_tenant_config_with_audit(v_tenant, v_admin, v_config);
  perform pg_temp.check((select offer_conditions = v_conditions from public.tenant_config where tenant_id = v_tenant), 'An old save erased the conditions');
  perform public.save_tenant_config_with_audit('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000005', v_config);
  perform pg_temp.check((select offer_conditions = '[]' from public.tenant_config where tenant_id = '00000000-0000-4000-8000-000000000004'),
    'A first save without conditions did not store an empty list');
  perform pg_temp.check(has_function_privilege('service_role', 'public.save_tenant_config_with_audit(uuid,uuid,jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.save_tenant_config_with_audit(uuid,uuid,jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.save_tenant_config_with_audit(uuid,uuid,jsonb)', 'execute'), 'Save grants are wrong');
  perform pg_temp.check(not has_function_privilege('authenticated', 'private.attach_icp_criteria_snapshot()', 'execute'), 'Snapshot function is exposed');
end $$;

do $$
declare
  v_journey jsonb;
  v_start jsonb;
  v_session uuid;
  v_snapshot jsonb;
  v_snapshot_after jsonb;
begin
  v_journey := private.simulation_journey_view('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001');
  v_start := public.start_simulation_attempt('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
  v_session := (v_start #>> '{attempt,id}')::uuid;
  select scenario_snapshot into v_snapshot from private.simulation_session_context where session_id = v_session;
  perform pg_temp.check(v_snapshot #> '{tenantConfig,offerConditions}' = '["Garantia de 1 ano","12x sem juros","Entrega em 5 dias"]',
    'The snapshot lacks the conditions');
  update public.tenant_config set offer_conditions = '[]' where tenant_id = '00000000-0000-4000-8000-000000000001';
  select scenario_snapshot into v_snapshot_after from private.simulation_session_context where session_id = v_session;
  perform pg_temp.check(v_snapshot_after = v_snapshot, 'An open attempt changed with the company context');
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = v_session;
end $$;

do $$
declare
  v_journey jsonb;
begin
  update public.tenant_config set icp_criteria = null where tenant_id = '00000000-0000-4000-8000-000000000001';
  v_journey := private.simulation_journey_view('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001');
  begin
    perform public.start_simulation_attempt('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
      gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
    raise exception 'Level 1 started without ICP criteria';
  exception when others then
    if sqlerrm <> 'Missing ICP criteria' then raise; end if;
  end;
end $$;
rollback;
\\echo offer-conditions-verified`;
let directory = "";
let started = false;

function runScript(name: string, parts: string[], database = "postgres") {
  const file = path.join(directory, name);
  writeFileSync(file, parts.join("\n"));
  return execFileSync(path.join(binaries!, "psql"), ["-h", directory, "-d", database, "-q", "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } });
}

describe.skipIf(!available)("offer conditions database contract", () => {
  beforeAll(() => {
    directory = mkdtempSync("/tmp/pgo");
    execFileSync(path.join(binaries!, "initdb"), ["-D", path.join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
    execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"], { stdio: "pipe" });
    started = true;
    runScript("cluster.sql", ["create role anon;", "create role authenticated;", "create role service_role;"]);
  }, 20000);
  afterAll(() => {
    if (started) execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    if (directory) rmSync(directory, { recursive: true, force: true });
  });
  it("validates the conditions, keeps them on save and copies them into the attempt snapshot", () => {
    const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;
    const output = runScript("offer.sql", [authBootstrap, ...migrations.map(include), fixture]);
    expect(output).toContain("offer-conditions-verified");
  }, 60000);
});
