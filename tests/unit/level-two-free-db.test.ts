// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DIAGNOSIS_SUBMISSIONS } from "@/constants/pedagogy";

const binaries = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/16/bin"].find((folder) => existsSync(path.join(folder, "initdb")));
const available = !!binaries && process.getuid?.() !== 0;
const migrationsFolder = path.resolve("supabase/migrations");
const migrations = readdirSync(migrationsFolder).filter((file) => file.endsWith(".sql")).sort();
const migration = "20261225010000_level_two_free_diagnosis.sql";
const previousMigrations = migrations.filter((file) => file < migration);
const authBootstrap = `
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
  banned_until timestamptz, email_confirmed_at timestamptz, invited_at timestamptz);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id));
create table auth.refresh_tokens(user_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const sellerMetadata = '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001","cernify_role":"sdr"}';
// Rows from before the migration: a finished legacy level 2 attempt and an unfinished one with a pending turn.
const freeBefore = `
insert into public.tenants(id, name) values ('00000000-0000-4000-8000-000000000001', 'Company');
-- The deferred auth trigger creates the public profiles from this managed metadata at commit.
insert into auth.users(id, email, raw_app_meta_data) values
  ('00000000-0000-4000-8000-000000000002', 'admin@example.test', '{}'),
  ('00000000-0000-4000-8000-000000000003', 'seller@example.test', '${sellerMetadata}'),
  ('00000000-0000-4000-8000-000000000005', 'notice@example.test', '${sellerMetadata}'),
  ('00000000-0000-4000-8000-000000000006', 'recent@example.test', '${sellerMetadata}');
update public.users set tenant_id = '00000000-0000-4000-8000-000000000001', role = 'admin' where id = '00000000-0000-4000-8000-000000000002';
insert into public.tenant_config(tenant_id, ideal_customer_profile, market, product_pain_points, icp_criteria)
  values ('00000000-0000-4000-8000-000000000001', 'Empresas B2B', 'Computadores', '["Editar vídeo"]', '{"segments":["B2B"],"size":null,"redFlags":[]}');
insert into public.user_journey(tenant_id, user_id, current_level, phase, consecutive_simulation_wins, recovery_wins_needed)
  values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 2, 'simulation', 2, 1);
insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused, completed_at)
  values ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 2, 'simulation', 'completed', 2, now(), true, now());
insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
  values ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001',
    '{"persona":{"persona":{"name":"Bianca","role":"Gerente","disc":"S"}},"opening":{"text":"Oi, preciso de ajuda com o notebook.","model":"fixture"}}',
    '{"scenario":{"diagnosis":{"symptom":"Engasga","cause":"Pouca memória","consequence":"Perde vendas","impact":{"value":2000,"unit":"BRL","period":"por mês"}}},"ruleVersion":"pedagogy-v2","revealedFactIds":[],"evidence":[]}');
insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
  values ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', gen_random_uuid(), 1, 'fixture', 'committed',
    'Qual o problema?', 'Oi', '{"disclosures":[{"factId":"pain-cause","quote":"Pouca memória."}],"failureCodes":["violated:early-offer"]}', '{}', now());
insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
  values ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 2, 'simulation', 'active', 2, now(), false);
insert into public.simulation_turns(id, session_id, user_id, tenant_id, request_id, ordinal, payload_hash, status, message, expected_journey_version, expected_state_version, crm_version, crm_snapshot, expires_at)
  values (gen_random_uuid(), '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', gen_random_uuid(), 1, 'fixture', 'reserved', 'Ainda pendente', 1, 0, 0, '{}', now() + interval '1 hour');
`;
const fixture = `
\\i '${path.resolve("tests/unit/support/level-two-free.sql")}'
`;
let directory = "";
let started = false;
function runScript(name: string, parts: string[], database = "postgres") {
  const file = path.join(directory, name);
  writeFileSync(file, parts.join("\n"));
  return execFileSync(path.join(binaries!, "psql"), ["-h", directory, "-d", database, "-q", "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } });
}
const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;

describe("level 2 submission caps in the server contract", () => {
  it("matches the caps the attempt view and the reservation hardcode", () => {
    expect(DIAGNOSIS_SUBMISSIONS).toEqual({ simulation: 2, boss: 1 });
  });
});

describe.skipIf(!available)("level 2 free diagnosis database contract", () => {
  beforeAll(() => {
    directory = mkdtempSync("/tmp/pgl");
    execFileSync(path.join(binaries!, "initdb"), ["-D", path.join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
    execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"], { stdio: "pipe" });
    started = true;
    runScript("cluster.sql", ["create role anon;", "create role authenticated;", "create role service_role;", "create database free;"]);
  }, 20000);
  afterAll(() => {
    if (started) execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    if (directory) rmSync(directory, { recursive: true, force: true });
  });
  it("hides the case, stores the diagnosis as a turn, serves the openings and closes the unfinished legacy attempts", () => {
    const output = runScript("free.sql", [authBootstrap, ...previousMigrations.map(include), freeBefore, include(migration), fixture], "free");
    expect(output).toContain("level-two-free-verified");
  }, 60000);
});
