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
const levelTwoBefore = `
insert into public.tenants(id, name) values ('00000000-0000-4000-8000-000000000001', 'Company');
-- The deferred auth trigger creates the public profiles from this managed metadata at commit.
insert into auth.users(id, email, raw_app_meta_data) values
  ('00000000-0000-4000-8000-000000000002', 'admin@example.test', '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001","cernify_role":"sdr"}'),
  ('00000000-0000-4000-8000-000000000003', 'seller@example.test', '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001","cernify_role":"sdr"}');
insert into public.tenant_config(tenant_id, ideal_customer_profile, market, product_pain_points, icp_criteria)
  values ('00000000-0000-4000-8000-000000000001', 'Empresas B2B', 'Computadores', '["Editar vídeo"]', '{"segments":["B2B"],"size":null,"redFlags":[]}');
insert into public.user_journey(tenant_id, user_id, current_level, phase, consecutive_simulation_wins, recovery_wins_needed)
  values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 2, 'simulation', 2, 1);
-- Before the migration a level 2 attempt runs with its clock going, a confirmed turn and a pending turn, and no case is stored.
insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
  values ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 2, 'simulation', 'active', 2, now(), false);
insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
  values ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', gen_random_uuid(), 1, 'fixture', 'committed', 'Qual o problema?', 'Oi', '{}', '{}', now());
insert into public.simulation_turns(id, session_id, user_id, tenant_id, request_id, ordinal, payload_hash, status, message, expected_journey_version, expected_state_version, crm_version, crm_snapshot, expires_at)
  values (gen_random_uuid(), '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', gen_random_uuid(), 2, 'fixture', 'reserved', 'Ainda pendente', 1, 0, 0, '{}', now() + interval '1 hour');
insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
  values ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 5, 'simulation', 'active', 2, now(), false);
`;
// Checked before the later migrations, because each one closes the unfinished attempts of its own level.
const otherLevelUntouched = `
do $$ begin
  if not exists(select 1 from public.simulation_sessions where id = '00000000-0000-4000-8000-000000000202' and status = 'active') then
    raise exception 'Level 5 attempt was closed by the level 2 migration';
  end if;
end $$;`;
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
  v_attempt jsonb;
begin
  update public.tenant_config set icp_criteria = '{"segments":["B2B"],"size":null,"redFlags":["Orçamento abaixo de R$ 800"]}';
  v_journey := private.simulation_journey_view('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001');
  v_start := public.start_simulation_attempt('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
  v_session := (v_start #>> '{attempt,id}')::uuid;
  perform public.commit_simulation_opening('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session,
    '{"attemptSeed":"s","behaviorDirectives":[],"persona":{"name":"Carla Dias","role":"Gerente administrativa","disc":"S","mood":"curioso"}}',
    '{"id":"exercise"}', '{"text":"Oi, vocês montam PC?","model":"fixture"}');
  update private.simulation_session_context set pedagogy_state = jsonb_build_object(
    'scenario', jsonb_build_object('icp', jsonb_build_object('criteria', '{"segments":["B2B"],"size":null,"redFlags":["Orçamento abaixo de R$ 800"]}'::jsonb,
      'segment','B2B','size',null,'failing','segment')),
    'evidence','[]'::jsonb) where session_id = v_session;
  v_attempt := public.sync_simulation_clock('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session) -> 'attempt';
  perform pg_temp.check((v_attempt #>> '{checklist,0,id}') = 'segment'
    and (v_attempt #>> '{checklist,0,state}') = 'pending'
    and (v_attempt #>> '{checklist,0,label}') = 'Segmento'
    and (v_attempt #>> '{checklist,0,label}') not like '%B2B%', 'Pending checklist exposed the hidden lead segment');
  update private.simulation_session_context set pedagogy_state = jsonb_set(pedagogy_state, '{evidence}',
    '[{"kind":"observed","criterionId":"n1.segment-confirmed","factIds":["customer-segment"]}]'::jsonb)
    where session_id = v_session;
  v_attempt := public.sync_simulation_clock('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session) -> 'attempt';
  perform pg_temp.check((v_attempt #>> '{checklist,0,state}') = 'verified-blocking'
    and (v_attempt #>> '{checklist,1,state}') = 'pending'
    and (v_attempt -> 'checklist')::text not like '%failing%', 'Observed failing segment or pending red flag state is wrong');
  perform pg_temp.check((select jsonb_agg(item->>'id' order by ordinal) = '["segment","red-flag:0"]'::jsonb
    from jsonb_array_elements(v_attempt->'checklist') with ordinality as items(item, ordinal)),
    'Checklist IDs must contain segment and red flag only when size is unset');
  update private.simulation_session_context set pedagogy_state = jsonb_set(pedagogy_state,
    '{scenario,icp,failing}', '"redFlag:0"'::jsonb) where session_id = v_session;
  v_attempt := public.sync_simulation_clock('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session) -> 'attempt';
  perform pg_temp.check((v_attempt #>> '{checklist,0,state}') = 'verified-ok'
    and (v_attempt #>> '{checklist,1,state}') = 'pending', 'Observed nonfailing segment or pending red flag state is wrong');
  update private.simulation_session_context set pedagogy_state = jsonb_set(pedagogy_state, '{evidence}',
    '[{"kind":"observed","criterionId":"n1.segment-confirmed","factIds":["customer-segment"]},{"kind":"observed","criterionId":"n1.red-flag:0","factIds":["red-flag:0"]}]'::jsonb)
    where session_id = v_session;
  v_attempt := public.sync_simulation_clock('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session) -> 'attempt';
  perform pg_temp.check((v_attempt #>> '{checklist,1,state}') = 'verified-blocking'
    and (v_attempt->'checklist')::text not like '%failing%', 'Observed failing red flag was not marked blocking');
  update private.simulation_session_context set pedagogy_state = jsonb_set(
    jsonb_set(pedagogy_state, '{scenario,icp,criteria,size}', '{"label":"vendedores","minimum":10}'::jsonb),
    '{scenario,icp,failing}', '"size"'::jsonb) where session_id = v_session;
  update private.simulation_session_context set pedagogy_state = jsonb_set(pedagogy_state, '{evidence}',
    '[{"kind":"observed","criterionId":"n1.size-confirmed","factIds":["sales-team-size"]}]'::jsonb)
    where session_id = v_session;
  v_attempt := public.sync_simulation_clock('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session) -> 'attempt';
  perform pg_temp.check((v_attempt #>> '{checklist,1,id}') = 'size'
    and (v_attempt #>> '{checklist,1,state}') = 'verified-blocking', 'Observed failing size was not marked blocking');
  update public.simulation_sessions set level_id = 3 where id = v_session;
  v_attempt := public.sync_simulation_clock('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', v_session) -> 'attempt';
  perform pg_temp.check(jsonb_array_length(v_attempt->'checklist') = 0, 'Non-N1 attempt should expose an empty checklist');
  update public.simulation_sessions set level_id = 1 where id = v_session;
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

do $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v_admin uuid := '00000000-0000-4000-8000-000000000002';
  v_session uuid := gen_random_uuid();
  v_view jsonb;
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
    values (v_session, v_tenant, v_admin, 1, 'boss', 'active', 2, now(), false);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (v_session, v_admin, v_tenant, '{"persona":{"name":"Carla Dias","role":"Gerente administrativa","disc":"S","mood":"curioso"}}',
      jsonb_build_object('scenario', jsonb_build_object('icp', jsonb_build_object(
        'criteria', '{"segments":["B2B"],"size":null,"redFlags":["Orçamento abaixo de R$ 800"]}'::jsonb,
        'segment', 'B2B', 'size', null, 'failing', 'redFlag:0')),
      'evidence', '[{"kind":"observed","criterionId":"n1.segment-confirmed","factIds":["customer-segment"]},{"kind":"observed","criterionId":"n1.red-flag:0","factIds":["red-flag:0"]}]'::jsonb));
  insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
    values (v_session, v_tenant, v_admin, gen_random_uuid(), 1, 'fixture', 'committed', 'Qual o público?', 'Oi',
      '{"disclosures":[{"factId":"customer-segment","quote":"É para a empresa."}],"levelOne":{"vagueFactId":"customer-segment","decisionNotice":"incomplete"}}', '{}', now()),
    (v_session, v_tenant, v_admin, gen_random_uuid(), 2, 'fixture', 'committed', 'Quanto custa?', 'Uns',
      '{"disclosures":[{"factId":"customer-segment","quote":"Outra fala."},{"factId":"red-flag:0","quote":"Uns R$ 500."}]}', '{}', now()),
    (v_session, v_tenant, v_admin, gen_random_uuid(), 3, 'fixture', 'committed', 'Obrigado', 'De nada', '{}', '{}', now());

  v_view := private.simulation_attempt_view(v_session, v_admin, v_tenant);
  perform pg_temp.check(v_view #>> '{checklist,0,state}' = 'answered' and v_view #>> '{checklist,1,state}' = 'answered'
    and v_view::text not like '%verified-%' and v_view -> 'decisionNotices' = 'null', 'Active challenge revealed the verdict');
  perform pg_temp.check(v_view #>> '{checklist,0,answer}' = 'É para a empresa.' and v_view #>> '{checklist,1,answer}' = 'Uns R$ 500.',
    'Checklist lost the first quote of each fact');

  update public.simulation_sessions set status = 'completed', completed_at = now() where id = v_session;
  v_view := private.simulation_attempt_view(v_session, v_admin, v_tenant);
  perform pg_temp.check(v_view #>> '{checklist,0,state}' = 'verified-ok' and v_view #>> '{checklist,1,state}' = 'verified-blocking'
    and v_view -> 'decisionNotices' = '{"incomplete":1,"mismatch":0}', 'Finished challenge hid the verdict or the notices');

  update public.simulation_turns set evaluation = '{}' where session_id = v_session;
  v_view := private.simulation_attempt_view(v_session, v_admin, v_tenant);
  perform pg_temp.check(v_view #> '{checklist,0,answer}' = 'null' and v_view #>> '{checklist,0,state}' = 'verified-ok', 'Attempt without quotes broke the checklist');
end $$;

-- A manager who opens another level starts it from zero; changing only the stage keeps the count.
do $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v_admin uuid := '00000000-0000-4000-8000-000000000002';
  v_version integer;
begin
  insert into public.user_journey(tenant_id, user_id, current_level, phase, consecutive_simulation_wins, recovery_wins_needed)
    values (v_tenant, v_admin, 3, 'simulation', 1, 1) returning version into v_version;
  perform public.transition_journey_v2(v_tenant, v_admin, v_version, 3, 'briefing', true);
  select version into v_version from public.user_journey where user_id = v_admin;
  perform pg_temp.check(exists(select 1 from public.user_journey where user_id = v_admin and phase = 'briefing'
    and consecutive_simulation_wins = 1 and recovery_wins_needed = 1), 'Changing the stage reset the wins of the level');
  perform public.transition_journey_v2(v_tenant, v_admin, v_version, 2, 'simulation', true);
  perform pg_temp.check(exists(select 1 from public.user_journey where user_id = v_admin and current_level = 2
    and consecutive_simulation_wins = 0 and recovery_wins_needed = 0), 'Another level inherited the wins of the previous one');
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
    runScript("cluster.sql", ["create role anon;", "create role authenticated;", "create role service_role;", "create database opening;", "create database diagnosis;"]);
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
  it("opens level 2 with the lead opening and closes the unfinished level 2 attempts", () => {
    const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;
    const migration = "20261223190000_level_two_diagnosis.sql";
    const opening = path.resolve("tests/unit/support/level-two-opening.sql");
    const before = migrations.filter((file) => file < migration).map(include);
    const output = runScript("diagnosis.sql", [authBootstrap, ...before, levelTwoBefore, include(migration), otherLevelUntouched, ...migrations.filter((file) => file > migration).map(include), `\\i '${opening}'`], "diagnosis");
    expect(output).toContain("level-two-opening-verified");
  }, 60000);
});
