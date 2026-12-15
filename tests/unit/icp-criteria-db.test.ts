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
insert into public.tenants(id, name) values ('00000000-0000-4000-8000-000000000001', 'Company');
insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-000000000002', 'admin@example.test'),
  ('00000000-0000-4000-8000-000000000003', 'seller@example.test');
insert into public.users(id, tenant_id, role, email) values
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'admin', 'admin@example.test'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'sdr', 'seller@example.test');
insert into public.tenant_config(tenant_id, ideal_customer_profile) values ('00000000-0000-4000-8000-000000000001', 'Empresas B2B');
insert into public.user_journey(tenant_id, user_id, current_level, phase)
  values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 1, 'simulation');

do $$
declare
  v_invalid jsonb;
  v_valid jsonb := '{"segments":["B2B"],"size":null,"redFlags":[]}';
begin
  foreach v_invalid in array array[
    '{"segments":[]}', '{"segments":["B2B","B2B"],"size":null,"redFlags":[]}',
    '{"segments":["B2X"],"size":null,"redFlags":[]}', '{"segments":["B2B"],"redFlags":[]}',
    '{"segments":["B2B"],"size":{"label":"x","minimum":5},"redFlags":[]}',
    '{"segments":["B2B"],"size":{"label":"Médias","minimum":0},"redFlags":[]}',
    '{"segments":["B2B"],"size":{"label":"Médias","minimum":1.5},"redFlags":[]}',
    '{"segments":["B2B"],"size":null,"redFlags":["aa","bb","cc","dd"]}',
    '{"segments":["B2B"],"size":null,"redFlags":["a"]}',
    '{"size":null,"redFlags":[]}', '{"segments":["B2B"],"size":null}',
    '{"segments":["B2B"],"size":{},"redFlags":[]}',
    '{"segments":["B2B"],"size":{"minimum":5},"redFlags":[]}',
    '{"segments":["B2B"],"size":{"label":"Médias"},"redFlags":[]}']::jsonb[]
  loop
    begin
      update public.tenant_config set icp_criteria = v_invalid;
      raise exception 'Invalid criteria accepted: %', v_invalid;
    exception when check_violation then null;
    end;
  end loop;
  update public.tenant_config set icp_criteria = v_valid;
  update public.tenant_config set icp_criteria = '{"segments":["B2B","B2C"],"size":{"label":"Médias empresas","minimum":50},"redFlags":["Sem orçamento"]}';
  update public.tenant_config set icp_criteria = null;
end $$;

do $$
declare
  v_valid jsonb := '{"segments":["B2C"],"size":null,"redFlags":["Sem orçamento"]}';
begin
  perform public.save_tenant_config_with_audit('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    jsonb_build_object('sales_framework', 'BANT', 'ideal_customer_profile', 'Empresas B2C', 'market', 'Varejo', 'average_ticket', 1000, 'product_pain_points', '[]'::jsonb, 'common_objections', '[]'::jsonb,
      'decision_criteria', '[]'::jsonb, 'icp_criteria', v_valid));
  perform pg_temp.check((select icp_criteria from public.tenant_config) = v_valid, 'Saved ICP criteria were not persisted');
end $$;

do $$
declare
  v_journey jsonb;
  v_start jsonb;
  v_session uuid;
  v_criteria jsonb;
begin
  v_journey := private.simulation_journey_view('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001');
  v_start := public.start_simulation_attempt('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
  v_session := (v_start #>> '{attempt,id}')::uuid;
  select icp_criteria into v_criteria from public.tenant_config;
  perform pg_temp.check((select scenario_snapshot #> '{tenantConfig,icpCriteria}' from private.simulation_session_context
    where session_id = v_session) = v_criteria, 'Scenario snapshot lacks the ICP criteria');
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = v_session;
end $$;

do $$
declare
  v_journey jsonb;
begin
  update public.tenant_config set icp_criteria = null;
  v_journey := private.simulation_journey_view('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001');
  begin
    perform public.start_simulation_attempt('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
      gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
    raise exception 'Level 1 started without ICP criteria';
  exception when others then
    if sqlerrm <> 'Missing ICP criteria' then raise; end if;
  end;
end $$;
do $$
declare
  v_journey jsonb;
  v_start jsonb;
  v_reserved jsonb;
  v_session uuid;
  v_reply uuid := gen_random_uuid();
begin
  update public.tenant_config set icp_criteria = '{"segments":["B2B"],"size":null,"redFlags":[]}';
  v_journey := private.simulation_journey_view('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001');
  v_start := public.start_simulation_attempt('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
  v_session := (v_start #>> '{attempt,id}')::uuid;
  perform public.commit_simulation_opening('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session,
    '{"attemptSeed":"s","behaviorDirectives":[],"persona":{"name":"Carla Dias","role":"Gerente administrativa","disc":"S","mood":"curioso"}}',
    '{"id":"exercise"}', '{"text":"Oi, vocês montam PC?","model":"fixture"}');
  v_reserved := public.reserve_simulation_turn('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    v_session, gen_random_uuid(), 1, 'Olá', 'fixture-model', 60000);
  begin
    perform public.admit_simulation_reply('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
      (v_reserved ->> 'turnId')::uuid, v_reply, 'fixture-model', 60000);
    raise exception 'Reply admitted while the previous attempt was unsettled';
  exception when others then
    if sqlerrm <> 'Previous invocation not settled' then raise; end if;
  end;
  update public.ai_generation_attempts set state = 'settled', settled_at = now() where id = (v_reserved ->> 'attemptId')::uuid;
  perform pg_temp.check((public.admit_simulation_reply('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    (v_reserved ->> 'turnId')::uuid, v_reply, 'fixture-model', 60000) ->> 'admitted')::boolean, 'Reply with the same model was refused after settlement');
  perform pg_temp.check(has_function_privilege('service_role', 'public.admit_simulation_reply(uuid,uuid,uuid,uuid,text,integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.admit_simulation_reply(uuid,uuid,uuid,uuid,text,integer)', 'execute'), 'Reply admission grants are wrong');
end $$;
rollback;
\\echo icp-criteria-verified`;
let directory = "";
let started = false;

function runScript(name: string, parts: string[], database = "postgres") {
  const file = path.join(directory, name);
  writeFileSync(file, parts.join("\n"));
  return execFileSync(path.join(binaries!, "psql"), ["-h", directory, "-d", database, "-q", "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } });
}

describe.skipIf(!available)("ICP criteria database contract", () => {
  beforeAll(() => {
    directory = mkdtempSync("/tmp/pgi");
    execFileSync(path.join(binaries!, "initdb"), ["-D", path.join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
    execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"], { stdio: "pipe" });
    started = true;
    runScript("cluster.sql", ["create role anon;", "create role authenticated;", "create role service_role;", "create database opening;"]);
  }, 20000);
  afterAll(() => {
    if (started) execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    if (directory) rmSync(directory, { recursive: true, force: true });
  });
  it("validates the format, persists on save, snapshots on start and blocks level 1 without criteria", () => {
    const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;
    const output = runScript("icp.sql", [authBootstrap, ...migrations.map(include), fixture]);
    expect(output).toContain("icp-criteria-verified");
  }, 60000);
  it("lets the lead open level 1 before any turn and keeps the first opening", () => {
    const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;
    const opening = path.resolve("tests/unit/support/level-one-opening.sql");
    const output = runScript("opening.sql", [authBootstrap, ...migrations.map(include), `\\i '${opening}'`], "opening");
    expect(output).toContain("level-one-opening-verified");
  }, 60000);
});
