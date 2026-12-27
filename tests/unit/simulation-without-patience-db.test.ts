// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const binaries = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/16/bin"].find((folder) => existsSync(path.join(folder, "initdb")));
const available = !!binaries && process.getuid?.() !== 0;
const migrationsFolder = path.resolve("supabase/migrations");
const migrations = readdirSync(migrationsFolder).filter((file) => file.endsWith(".sql")).sort();
const timeLimitMigration = "20261025120000_remove_patience_and_time_limit.sql";
const authBootstrap = `
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
  banned_until timestamptz, email_confirmed_at timestamptz, invited_at timestamptz);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id));
create table auth.refresh_tokens(user_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
// A level-5 final challenge already running for 10 minutes when the time limit is introduced.
const inProgressChallenge = `
insert into auth.users(id, email) values ('00000000-0000-4000-8000-000000000301', 'progress@example.test');
insert into public.user_journey(tenant_id, user_id, current_level, phase)
  select tenant_id, id, 5, 'boss' from public.users where id = '00000000-0000-4000-8000-000000000301';
insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, active_elapsed_ms, clock_started_at, clock_paused)
  select '00000000-0000-4000-8000-000000000302', tenant_id, id, 5, 'boss', 'active', 2, 600000, now(), false
  from public.users where id = '00000000-0000-4000-8000-000000000301';
insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
  select '00000000-0000-4000-8000-000000000302', tenant_id, id, gen_random_uuid(), 1, 'fixture', 'committed', 'Pergunta', 'Resposta',
    '{"leadReplyText":"Resposta","patienceDelta":-12,"currentPatience":58}',
    '{"evaluation":{"leadReplyText":"Resposta","patienceDelta":-12,"currentPatience":58},"attempt":{"status":"active","patience":58}}', now()
  from public.users where id = '00000000-0000-4000-8000-000000000301';`;
const inProgressChecks = `
do $$
declare
  v_user uuid := '00000000-0000-4000-8000-000000000301';
  v_session uuid := '00000000-0000-4000-8000-000000000302';
  v_attempt jsonb;
begin
  if not exists(select 1 from public.simulation_sessions where id = v_session and status = 'active' and passive_clock_baseline_ms >= 600000) then
    raise exception 'In-progress challenge did not receive the elapsed time as baseline';
  end if;
  v_attempt := public.read_simulation_attempt((select tenant_id from public.users where id = v_user), v_user, v_session);
  if v_attempt ->> 'status' <> 'active' then raise exception 'In-progress challenge expired when the migration was applied'; end if;
  if exists(select 1 from public.simulation_turns where evaluation::text ilike '%patience%' or result::text ilike '%patience%') then
    raise exception 'Turn history kept removed fields';
  end if;
end $$;
\\echo in-progress-challenge-preserved`;
let directory = "";
let started = false;

function include(file: string) {
  return `\\i '${path.join(migrationsFolder, file)}'`;
}

function runScript(database: string, name: string, parts: string[]) {
  const file = path.join(directory, name);
  writeFileSync(file, parts.join("\n"));
  return execFileSync(path.join(binaries!, "psql"), ["-h", directory, "-d", database, "-q", "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } });
}

describe.skipIf(!available)("simulation database without lead patience", () => {
  beforeAll(() => {
    // Unix socket paths are short-lived and limited in length.
    directory = mkdtempSync("/tmp/pgs");
    execFileSync(path.join(binaries!, "initdb"), ["-D", path.join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
    execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"], { stdio: "pipe" });
    started = true;
    runScript("postgres", "cluster.sql", ["create role anon;", "create role authenticated;", "create role service_role;", "create database in_progress;"]);
  }, 20000);
  afterAll(() => {
    if (started) execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    if (directory) rmSync(directory, { recursive: true, force: true });
  });
  it("expires final challenges by active time and keeps the lead profile private while active", () => {
    const fixture = path.resolve("tests/unit/support/simulation-without-patience.sql");
    const output = runScript("postgres", "all-migrations.sql", [authBootstrap, ...migrations.map(include), `\\i '${fixture}'`]);
    expect(output).toContain("simulation-without-patience-verified");
  }, 60000);
  it("keeps final challenges already in progress active when the time limit is introduced", () => {
    // Later migrations close the unfinished attempts of their level, so only the one that brings the limit runs over the challenge.
    const before = migrations.filter((file) => file < timeLimitMigration);
    const output = runScript("in_progress", "in-progress.sql", [authBootstrap, ...before.map(include), inProgressChallenge, include(timeLimitMigration), inProgressChecks]);
    expect(output).toContain("in-progress-challenge-preserved");
  }, 60000);
});
