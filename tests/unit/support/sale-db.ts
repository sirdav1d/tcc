import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DiagnosisProgress, HandoffProgress, IcpScenarioFacts, NegotiationProgress, SaleProgress, SaleScenario } from "@/types/pedagogy";
import type { AttemptView } from "@/types/simulation";
import { leadCase } from "./lead-case";
import { negotiation as offerCase } from "./negotiation";

// What the database tests of levels 4 and 5 share: a disposable local Postgres, the case of a sale and the attempts that hold it.
const binaries = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/16/bin"].find((folder) => existsSync(path.join(folder, "initdb")));
export const databaseAvailable = !!binaries && process.getuid?.() !== 0;
const migrationsFolder = path.resolve("supabase/migrations");
export const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;
export const includeBefore = (migration: string) => readdirSync(migrationsFolder).filter((file) => file.endsWith(".sql") && file < migration).sort().map(include);

const run = (command: string, args: string[]) => execFileSync(path.join(binaries!, command), args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } });
const quietly = (args: string[]) => execFileSync(path.join(binaries!, "pg_ctl"), args, { stdio: "ignore" });
export type SaleDatabase = { run: (parts: string[]) => string; stop: () => void };
export function startSaleDatabase(): SaleDatabase {
  const directory = mkdtempSync("/tmp/pgf");
  const data = path.join(directory, "data");
  const remove = () => rmSync(directory, { recursive: true, force: true });
  try {
    run("initdb", ["-D", data, "-A", "trust", "--no-locale", "-E", "UTF8"]);
    quietly(["-D", data, "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"]);
  } catch (error) {
    remove();
    throw error;
  }
  return {
    run: (parts) => {
      const file = path.join(directory, "sale.sql");
      writeFileSync(file, parts.join("\n"));
      return run("psql", ["-h", directory, "-d", "postgres", "-q", "-v", "ON_ERROR_STOP=1", "-f", file]);
    },
    stop: () => {
      quietly(["-D", data, "-m", "immediate", "-w", "stop"]);
      remove();
    },
  };
}

export const TENANT = "00000000-0000-4000-8000-000000000001";
export const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const jsonLiteral = (value: unknown) => `$json$${JSON.stringify(value)}$json$::jsonb`;
export const MINUTE = 60_000;

export const offer = { ...offerCase.offer, payment: "em até 3 vezes no cartão", delivery: "em até 7 dias úteis" };
export const negotiation = { ...offerCase, offer };
export const icp: IcpScenarioFacts = {
  criteria: { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800", "Entrega em menos de 48 horas"] },
  segment: "B2C", size: null, failing: null, answers: { budget: "R$ 1.437", delivery: "14 dias" },
};
export const sale: SaleScenario = {
  facts: { budget: 1437, decider: "Eu e a minha irmã", deadlineDays: 14 },
  objectionLine: "Gostei da proposta, só que passou um pouco do que eu tinha pensado.",
};
export const evidenceOf = (...factIds: string[]) => factIds.map((factId) => ({ kind: "observed", criterionId: `n1.${factId}`, factIds: [factId] }));
export const everyCriterion = evidenceOf("customer-segment", "red-flag:0", "red-flag:1");
export const told = (clueIds: string[], moment: DiagnosisProgress["moment"] = "conversation"): DiagnosisProgress =>
  ({ toldClues: clueIds.map((clueId) => ({ clueId, quote: "Fala do lead" })), questions: clueIds.length, moment, submissions: [], notice: null });
export const wholeProblem = told(leadCase.clues.filter((clue) => clue.decisive).map((clue) => clue.id), "ready");
export const answering: NegotiationProgress = {
  messages: 2, acknowledged: { quote: "Entendo a preocupação.", at: 1 }, told: { reason: { quote: "O último quebrou.", at: 2 } },
  offeredIds: [], mistakes: [], notice: null, convinced: null,
};
export const convinced: NegotiationProgress = { ...answering, messages: 3, convinced: { quote: "Garantia de 2 anos", at: 3 } };

export type Progress = {
  sale?: SaleProgress; evidence?: unknown[]; diagnosis?: DiagnosisProgress; negotiation?: NegotiationProgress; handoff?: HandoffProgress;
  failing?: IcpScenarioFacts["failing"];
};
export const state = ({ failing = null, evidence = [], ...progress }: Progress, saleCase = sale) =>
  ({ scenario: { icp: { ...icp, failing }, leadCase, negotiation, sale: saleCase }, ruleVersion: "pedagogy-v2", revealedFactIds: [], evidence, ...progress });
export const at = (moment: SaleProgress["moment"], gate: SaleProgress["gate"] = null): SaleProgress => ({ moment, gate, startedAt: { profile: 0 } });

export type Attempt = { label: string; session: number; user: number; level: number; phase?: "simulation" | "boss"; status?: AttemptView["status"]; pedagogy: unknown };
const legacyDiagnosis = { symptom: "Engasga", cause: "Pouca memória", consequence: "Perde vendas", impact: { value: 2000, unit: "BRL", period: "por mês" } };
// Attempts stored before a migration. Those of levels 1 to 3 carry a sale too: a stored key alone must not change their view.
export const attemptsOfEarlierLevels: Attempt[] = [
  { label: "l1-active", session: 501, user: 3, level: 1, pedagogy: state({ sale: at("offer"), evidence: evidenceOf("customer-segment"), failing: "segment" }) },
  { label: "l1-boss", session: 502, user: 4, level: 1, phase: "boss", pedagogy: state({ evidence: everyCriterion }) },
  { label: "l1-done", session: 503, user: 2, level: 1, status: "completed", pedagogy: state({ evidence: everyCriterion }) },
  { label: "l2-legacy", session: 504, user: 2, level: 2, status: "completed", pedagogy: { scenario: { diagnosis: legacyDiagnosis }, evidence: evidenceOf("pain-cause") } },
  { label: "l2-active", session: 505, user: 5, level: 2, pedagogy: state({ sale: at("profile"), diagnosis: told(["today-1"]) }) },
  { label: "l2-done", session: 506, user: 2, level: 2, status: "game_over", pedagogy: state({ diagnosis: wholeProblem }) },
  { label: "l3-active", session: 507, user: 6, level: 3, pedagogy: state({ sale: at("profile"), negotiation: answering }) },
  { label: "l3-boss", session: 508, user: 7, level: 3, phase: "boss", pedagogy: state({ negotiation: answering }) },
  { label: "l3-done", session: 509, user: 2, level: 3, status: "completed", pedagogy: state({ negotiation: convinced }) },
  { label: "l3-legacy", session: 510, user: 2, level: 3, status: "completed", pedagogy: {} },
  { label: "l4-legacy", session: 511, user: 2, level: 4, status: "completed", pedagogy: { evidence: evidenceOf("budget") } },
];
// One active attempt per user, so each active one has its own.
export const levelFourSales: Attempt[] = [
  { label: "waiting", session: 601, user: 21, level: 4, pedagogy: {} },
  { label: "opened", session: 602, user: 22, level: 4, pedagogy: state({}) },
  { label: "decide", session: 603, user: 23, level: 4, pedagogy: state({ sale: at("profile", "decide"), evidence: everyCriterion, failing: "redFlag:0" }) },
  { label: "decide-boss", session: 604, user: 24, level: 4, phase: "boss", pedagogy: state({ sale: at("profile", "decide"), evidence: everyCriterion }) },
  { label: "problem", session: 605, user: 25, level: 4, pedagogy: state({ sale: at("problem"), evidence: everyCriterion, diagnosis: told(["today-1"]) }) },
  { label: "send-offer", session: 606, user: 26, level: 4, pedagogy: state({ sale: at("problem", "send-offer"), evidence: everyCriterion, diagnosis: wholeProblem }) },
  { label: "offer", session: 607, user: 27, level: 4, pedagogy: state({ sale: at("offer"), evidence: everyCriterion, diagnosis: wholeProblem, negotiation: answering }) },
  { label: "offer-boss", session: 608, user: 28, level: 4, phase: "boss", pedagogy: state({ sale: at("offer"), evidence: everyCriterion, diagnosis: wholeProblem, negotiation: answering }) },
  { label: "won", session: 609, user: 2, level: 4, status: "completed", pedagogy: state({ sale: at("offer"), evidence: everyCriterion, diagnosis: wholeProblem, negotiation: convinced }) },
  { label: "lost-profile", session: 610, user: 2, level: 4, status: "game_over", pedagogy: state({ sale: at("profile", "decide"), evidence: evidenceOf("customer-segment", "red-flag:0"), failing: "redFlag:0" }) },
  { label: "lost-problem", session: 611, user: 2, level: 4, status: "game_over", pedagogy: state({ sale: at("problem"), evidence: everyCriterion, diagnosis: told(["today-1"], "closed") }) },
  { label: "lost-at-gate", session: 612, user: 2, level: 4, phase: "boss", status: "game_over", pedagogy: state({ sale: at("problem", "send-offer"), evidence: everyCriterion, diagnosis: wholeProblem }) },
];

export const addSession = ({ session, user, level, phase = "simulation", status = "active", pedagogy }: Attempt) =>
  `select pg_temp.add_session('${uid(session)}', '${uid(user)}', ${level}, '${phase}', '${status}', ${jsonLiteral(pedagogy)});`;
// Prints the views of the attempts in one line, as JSON, for `printedViews` to read.
export const print = (name: string, attempts: Attempt[]) => `select jsonb_object_agg(v.label, v.view)::text as line from (values
${attempts.map((item) => `  ('${item.label}', private.simulation_attempt_view('${uid(item.session)}', '${uid(item.user)}', '${TENANT}'))`).join(",\n")}
) as v(label, view) \\gset
\\echo ${name} :line`;
export function printedViews(output: string, name: string): Record<string, AttemptView> {
  const line = output.split("\n").find((item) => item.startsWith(`${name} `));
  return line ? JSON.parse(line.slice(name.length + 1)) : {};
}
export function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  return value && typeof value === "object" ? Object.entries(value).flatMap(([key, item]) => [key, ...keysOf(item)]) : [];
}

export const bootstrap = `
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
  banned_until timestamptz, email_confirmed_at timestamptz, invited_at timestamptz);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id));
create table auth.refresh_tokens(user_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;

const users = [...Array.from({ length: 13 }, (_, index) => index + 2), ...Array.from({ length: 20 }, (_, index) => index + 21)];
// The company and the helpers of the checks. Everyone is an admin: the entry guard of the challenge applies only to sellers.
export const company = `
insert into public.tenants(id, name) values ('${TENANT}', 'Company');
insert into auth.users(id, email) values
${users.map((n) => `  ('${uid(n)}', 'user${n}@example.test')`).join(",\n")};
update public.users set tenant_id = '${TENANT}', role = 'admin';
insert into public.tenant_config(tenant_id, ideal_customer_profile, market, product_pain_points, icp_criteria)
  values ('${TENANT}', 'Consumidores', 'Computadores', '["Editar vídeo"]', ${jsonLiteral(icp.criteria)});

create function pg_temp.check(p_condition boolean, p_message text) returns void language plpgsql as $fn$
begin
  if not coalesce(p_condition, false) then raise exception '%', p_message; end if;
end;
$fn$;
create function pg_temp.uid(p_number integer) returns uuid language sql immutable as $fn$
select ('00000000-0000-4000-8000-' || lpad(p_number::text, 12, '0'))::uuid
$fn$;
create function pg_temp.start_attempt(p_user uuid) returns jsonb language sql as $fn$
select public.start_simulation_attempt(pg_temp.uid(1), p_user, gen_random_uuid(),
  (private.simulation_journey_view(p_user, pg_temp.uid(1)) ->> 'version')::integer, 'simulation') -> 'attempt'
$fn$;
-- A message and a written text, both with a closing line. The clock stays paused, so the elapsed time is the same in every reading.
create function pg_temp.add_session(p_id uuid, p_user uuid, p_level integer, p_phase text, p_status text, p_pedagogy jsonb) returns void language plpgsql as $fn$
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, active_elapsed_ms, clock_started_at, clock_paused, completed_at)
    values (p_id, '${TENANT}', p_user, p_level, p_phase::public.game_phase, p_status, 2, 65000, now(), true,
      case when p_status = 'active' then null else now() end);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (p_id, p_user, '${TENANT}',
      '{"persona":{"persona":{"name":"Bianca","role":"Gerente","disc":"S"}},"opening":{"text":"Meu computador trava.","model":"fixture"}}', p_pedagogy);
  insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at, kind)
    values (p_id, '${TENANT}', p_user, gen_random_uuid(), 1, 'fixture', 'committed', 'É para você usar?', 'É para eu usar.',
      '{"disclosures":[{"factId":"customer-segment","quote":"É para eu usar."}],"levelOne":{"decisionNotice":"incomplete"},"closingText":"Até logo."}', '{}', now(), 'message'),
    (p_id, '${TENANT}', p_user, gen_random_uuid(), 2, 'fixture', 'committed', 'Texto escrito', 'Resposta ao texto', '{"closingText":"Consigo na quinta."}', '{}', now(), 'diagnosis');
end;
$fn$;
`;

// An attempt from before the migration, with a turn still pending, and what must be true of it afterwards.
export const unfinishedAttempt = (level: number) => `
insert into public.user_journey(tenant_id, user_id, current_level, phase, consecutive_simulation_wins, recovery_wins_needed)
  values ('${TENANT}', '${uid(10)}', ${level}, 'simulation', 1, 1);
select pg_temp.add_session('${uid(520)}', '${uid(10)}', ${level}, 'simulation', 'active', '{}'::jsonb);
insert into public.simulation_turns(id, session_id, user_id, tenant_id, request_id, ordinal, payload_hash, status, message, expected_journey_version, expected_state_version, crm_version, crm_snapshot, expires_at)
  values (gen_random_uuid(), '${uid(520)}', '${uid(10)}', '${TENANT}', gen_random_uuid(), 3, 'fixture', 'reserved', 'Ainda pendente', 1, 0, 0, '{}', now() + interval '1 hour');
create temp table journey_before as select private.simulation_journey_view('${uid(10)}', '${TENANT}') as journey;
create temp table active_before as select id from public.simulation_sessions where status = 'active' and level_id <> ${level};
`;
export const abandonChecks = `
do $$ begin
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = pg_temp.uid(520)
    and status = 'abandoned' and completed_at is not null and clock_paused), 'The unfinished attempt was not abandoned');
  perform pg_temp.check(exists(select 1 from public.simulation_turns where session_id = pg_temp.uid(520) and ordinal = 3 and status = 'failed'),
    'The pending turn was not failed');
  perform pg_temp.check((select journey from journey_before) = private.simulation_journey_view(pg_temp.uid(10), pg_temp.uid(1)),
    'The journey changed with the migration');
  perform pg_temp.check(not exists(select 1 from active_before b join public.simulation_sessions s using (id) where s.status <> 'active'),
    'An attempt of another level was closed');
end $$;
\\echo abandon-verified`;

// A new attempt of user 11, as the server calls the database, until the lead's opening is written.
export const openingChecks = (level: number, scenario: unknown) => `
insert into public.user_journey(tenant_id, user_id, current_level, phase) values ('${TENANT}', '${uid(11)}', ${level}, 'simulation');
do $$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_user uuid := pg_temp.uid(11);
  v_attempt jsonb;
  v_session uuid;
  v_first uuid := gen_random_uuid();
  v_second uuid := gen_random_uuid();
  r jsonb;
begin
  update public.tenant_config set icp_criteria = null;
  begin
    perform pg_temp.start_attempt(v_user);
    raise exception 'The attempt started without ICP criteria';
  exception when others then
    if sqlerrm <> 'Missing ICP criteria' then raise; end if;
  end;
  update public.tenant_config set icp_criteria = ${jsonLiteral(icp.criteria)};

  v_attempt := pg_temp.start_attempt(v_user);
  v_session := (v_attempt ->> 'id')::uuid;
  perform pg_temp.check((v_attempt ->> 'clockPaused')::boolean, 'A new attempt did not wait for the opening');
  perform pg_temp.check(public.prepare_simulation_opening(v_tenant, v_user, v_session) ->> 'kind' = 'pending', 'The opening is not pending');
  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, gen_random_uuid(), 0, 'Oi', 'fixture-model', 60000);
  perform pg_temp.check(r ->> 'code' = 'state-conflict', 'A message was accepted before the opening: ' || r::text);

  r := public.admit_ai_attempt(v_tenant, v_user, v_first, 'fixture-model', 'simulation', v_session, 60000);
  perform pg_temp.check((r ->> 'admitted')::boolean, 'The first opening call was refused: ' || r::text);
  perform public.settle_ai_attempt(v_tenant, v_user, v_first, 11, 7, 0.0025, 900, 100);
  r := public.admit_ai_attempt(v_tenant, v_user, v_second, 'fixture-model', 'simulation', v_session, 60000);
  perform pg_temp.check((r ->> 'admitted')::boolean, 'A settled call blocked the same model: ' || r::text);
  perform public.settle_ai_attempt(v_tenant, v_user, v_second, 11, 7, 0.0025, 900, 100);

  r := public.commit_simulation_opening(v_tenant, v_user, v_session, '{"persona":{"name":"Bianca","role":"Cliente","disc":"S"}}',
    ${jsonLiteral(scenario)}, '{"text":"Meu computador trava.","model":"fixture-model"}');
  perform pg_temp.check(r ->> 'kind' = 'opened' and r #>> '{attempt,messages,0,content}' = 'Meu computador trava.'
    and not (r #>> '{attempt,clockPaused}')::boolean, 'The opening was not written or the clock did not start: ' || r::text);
end $$;
-- One turn of user 11, from reservation to commit. No model is called, as with a button: the reserved call is cancelled.
create function pg_temp.play_turn(p_kind text, p_message text, p_evaluation jsonb, p_state jsonb) returns jsonb language plpgsql as $fn$
declare
  s public.simulation_sessions%rowtype;
  r jsonb;
begin
  select * into s from public.simulation_sessions where user_id = pg_temp.uid(11) and status = 'active';
  r := public.reserve_simulation_turn(s.tenant_id, s.user_id, s.id, gen_random_uuid(), s.state_version, p_message, 'fixture-model', 60000, p_kind);
  if r ->> 'kind' <> 'reserved' then return r; end if;
  perform public.cancel_uninvoked_ai_attempt(s.tenant_id, s.user_id, (r ->> 'attemptId')::uuid);
  return public.commit_simulation_turn(s.tenant_id, s.user_id, (r ->> 'turnId')::uuid, (r #>> '{journey,version}')::integer, s.state_version,
    'active', p_evaluation, r -> 'journey', p_state, '[]');
end;
$fn$;
\\echo opening-verified`;

// Active time of the challenge: the last millisecond before the limit still plays.
export const timeChecks = (limits: Array<[level: number, minutes: number]>) => `
insert into public.user_journey(tenant_id, user_id, current_level, phase) values ('${TENANT}', '${uid(13)}', 1, 'simulation');
create function pg_temp.challenge_status(p_level integer, p_elapsed bigint) returns text language plpgsql as $fn$
declare
  v_session uuid := gen_random_uuid();
  v_attempt jsonb;
begin
  update public.user_journey set current_level = p_level, phase = 'boss' where user_id = pg_temp.uid(13);
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, active_elapsed_ms, clock_started_at)
    values (v_session, pg_temp.uid(1), pg_temp.uid(13), p_level, 'boss', 'active', 2, p_elapsed, now());
  update public.simulation_sessions set clock_paused = false where id = v_session;
  v_attempt := public.sync_simulation_clock(pg_temp.uid(1), pg_temp.uid(13), v_session) -> 'attempt';
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = v_session and status = 'active';
  return (v_attempt ->> 'status') || ' ' || (v_attempt ->> 'bossTimeLimitMs');
end;
$fn$;
do $$
declare
  v_case record;
begin
  for v_case in select * from (values ${limits.map(([level, minutes]) => `(${level}, ${minutes * MINUTE}::bigint)`).join(", ")}) as l(level_id, limit_ms) loop
    perform pg_temp.check(pg_temp.challenge_status(v_case.level_id, v_case.limit_ms - 1) = 'active ' || v_case.limit_ms,
      'The level ' || v_case.level_id || ' challenge ended early or shows another limit');
    perform pg_temp.check(pg_temp.challenge_status(v_case.level_id, v_case.limit_ms) = 'game_over ' || v_case.limit_ms,
      'The level ' || v_case.level_id || ' challenge did not end at its limit');
  end loop;
end $$;
\\echo time-verified`;

export const grantChecks = (functions: string[]) => `
do $$
declare
  v_function text;
begin
  foreach v_function in array array[${functions.map((item) => `'${item}'`).join(", ")}] loop
    perform pg_temp.check(has_function_privilege('service_role', v_function, 'execute') and not has_function_privilege('authenticated', v_function, 'execute')
      and not has_function_privilege('anon', v_function, 'execute'), 'Wrong grants: ' || v_function);
  end loop;
end $$;
\\echo grants-verified`;

// Random ids and the clock can hold any digits, so a secret number is looked for in the rest of the view.
export const readableView = (view: unknown): string =>
  JSON.stringify(view, (key, value) => (key === "serverNow" ? null : value)).replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, "");
