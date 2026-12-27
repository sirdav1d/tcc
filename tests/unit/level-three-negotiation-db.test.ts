// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { attemptNegotiationSchema } from "@/lib/validation/simulation";
import { negotiation } from "./support/negotiation";

const binaries = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/16/bin"].find((folder) => existsSync(path.join(folder, "initdb")));
const available = !!binaries && process.getuid?.() !== 0;
const migrationsFolder = path.resolve("supabase/migrations");
const migrations = readdirSync(migrationsFolder).filter((file) => file.endsWith(".sql")).sort();
const migration = "20261226220000_level_three_negotiation.sql";
const termsMigration = "20261227130000_level_three_offer_terms.sql";
const offerTerms = { payment: "em até 3 vezes no cartão", delivery: "em até 15 dias úteis" };
const previousMigrations = migrations.filter((file) => file < migration);
const include = (file: string) => `\\i '${path.join(migrationsFolder, file)}'`;
const TENANT = "00000000-0000-4000-8000-000000000001";
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const jsonLiteral = (value: unknown) => `$json$${JSON.stringify(value)}$json$::jsonb`;
const sellerMetadata = `{"cernify_tenant_id":"${TENANT}","cernify_role":"sdr"}`;
const authBootstrap = `
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
  banned_until timestamptz, email_confirmed_at timestamptz, invited_at timestamptz);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id));
create table auth.refresh_tokens(user_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;

// Progress the server keeps in the attempt while it runs; `at` is the seller's message number.
const acknowledged = { quote: "Entendo a preocupação com o preço.", at: 1 };
const reasonQuote = { quote: "Meu último notebook quebrou em um ano.", at: 2 };
const signQuote = { quote: "Já me dei mal comprando computador antes.", at: 3 };
const start = { messages: 0, acknowledged: null, told: {}, offeredIds: [], mistakes: [], notice: null, convinced: null };
const heard = { ...start, messages: 1, acknowledged };
const known = { ...heard, messages: 2, told: { reason: reasonQuote } };
const signed = { ...known, messages: 3, told: { ...known.told, sign: signQuote }, offeredIds: ["c1"] };
const noticed = { ...heard, notice: "O lead ficou desconfortável com o desconto antecipado." };
const won = {
  ...signed, messages: 4,
  mistakes: [{ kind: "early-discount", quote: "Dou 5% no Pix", at: 2 }],
  convinced: { quote: "Garantia de 2 anos com troca em 48 horas", at: 4 },
};
// Lost without a convinced key: the stored data may omit it.
const lost = {
  messages: 3, acknowledged: null, told: { reason: reasonQuote }, offeredIds: [],
  mistakes: [{ kind: "confrontation", quote: "Você está exagerando", at: 3 }], notice: null,
};

// Attempts whose view the tests read. Active ones need their own seller: one active attempt per user.
const scenarios = [
  { label: "simulation-start", session: 701, user: 7, phase: "simulation", status: "active", progress: start },
  { label: "simulation-heard", session: 702, user: 8, phase: "simulation", status: "active", progress: heard },
  { label: "simulation-known", session: 703, user: 9, phase: "simulation", status: "active", progress: known },
  { label: "simulation-signed", session: 704, user: 10, phase: "simulation", status: "active", progress: signed },
  { label: "simulation-notice", session: 705, user: 11, phase: "simulation", status: "active", progress: noticed },
  { label: "boss-start", session: 706, user: 2, phase: "boss", status: "active", progress: start },
  { label: "boss-signed", session: 707, user: 17, phase: "boss", status: "active", progress: signed },
  { label: "won", session: 708, user: 2, phase: "simulation", status: "completed", progress: won },
  { label: "lost", session: 709, user: 2, phase: "simulation", status: "game_over", progress: lost },
  { label: "offer-terms", session: 711, user: 2, phase: "simulation", status: "completed", progress: won, terms: offerTerms },
  { label: "delivery-only", session: 712, user: 2, phase: "simulation", status: "completed", progress: won, terms: { delivery: offerTerms.delivery } },
  { label: "legacy", session: 710, user: 2, phase: "simulation", status: "completed", progress: undefined },
];

// Users 2 and 17 are admins: the challenge guard applies only to sellers.
const users = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17];
const beforeFixture = `
insert into public.tenants(id, name) values ('${TENANT}', 'Company');
insert into auth.users(id, email, raw_app_meta_data) values
${users.map((n) => `  ('${uid(n)}', 'user${n}@example.test', '${n === 2 || n === 17 ? "{}" : sellerMetadata}')`).join(",\n")};
update public.users set tenant_id = '${TENANT}', role = 'admin' where id in ('${uid(2)}', '${uid(17)}');
insert into public.tenant_config(tenant_id, ideal_customer_profile, market, product_pain_points, icp_criteria)
  values ('${TENANT}', 'Empresas B2B', 'Computadores', '["Editar vídeo"]', '{"segments":["B2B"],"size":null,"redFlags":[]}');
insert into public.user_journey(tenant_id, user_id, current_level, phase, consecutive_simulation_wins, recovery_wins_needed) values
  ('${TENANT}', '${uid(5)}', 3, 'simulation', 0, 2),
  ('${TENANT}', '${uid(14)}', 3, 'simulation', 0, 2);
insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused, completed_at) values
  ('${uid(101)}', '${TENANT}', '${uid(3)}', 1, 'simulation', 'completed', 2, now(), true, now()),
  ('${uid(102)}', '${TENANT}', '${uid(4)}', 2, 'simulation', 'completed', 2, now(), true, now()),
  ('${uid(103)}', '${TENANT}', '${uid(4)}', 2, 'simulation', 'active', 2, now(), false, null),
  ('${uid(201)}', '${TENANT}', '${uid(5)}', 3, 'simulation', 'active', 2, now(), false, null);
insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state) values
  ('${uid(101)}', '${uid(3)}', '${TENANT}',
    '{"persona":{"persona":{"name":"Bianca","role":"Gerente","disc":"S"}},"opening":{"text":"Oi, sou da empresa.","model":"fixture"}}',
    '{"scenario":{"icp":{"criteria":{"segments":["B2B"],"size":null,"redFlags":[]},"segment":"B2B","size":null,"failing":null}}}'),
  ('${uid(102)}', '${uid(4)}', '${TENANT}',
    '{"persona":{"persona":{"name":"Bianca","role":"Gerente","disc":"S"}},"opening":{"text":"Oi, meu notebook engasga nos jogos.","model":"fixture"}}',
    '{"scenario":{"diagnosis":{"symptom":"Engasga","cause":"Pouca memória","consequence":"Perde vendas","impact":{"value":2000,"unit":"BRL","period":"por mês"}}},"ruleVersion":"pedagogy-v2","revealedFactIds":[],"evidence":[]}'),
  ('${uid(103)}', '${uid(4)}', '${TENANT}', '{"opening":{"text":"Oi","model":"fixture"}}', '{}'),
  ('${uid(201)}', '${uid(5)}', '${TENANT}', '{"opening":{"text":"Oi","model":"fixture"}}', '{}');
insert into public.simulation_turns(id, session_id, user_id, tenant_id, request_id, ordinal, payload_hash, status, message, expected_journey_version, expected_state_version, crm_version, crm_snapshot, expires_at)
  values (gen_random_uuid(), '${uid(201)}', '${uid(5)}', '${TENANT}', gen_random_uuid(), 1, 'fixture', 'reserved', 'Ainda pendente', 1, 0, 0, '{}', now() + interval '1 hour');
insert into public.level_two_material(tenant_id, config_version, content) values ('${TENANT}', now(), '{"fixture":true}');
`;

// The views of the levels 1 and 2 that must not change; the server clock is the only moving key.
const levelOneAndTwoViews = `select 'level-one' as label, private.simulation_attempt_view('${uid(101)}', '${uid(3)}', '${TENANT}') - 'serverNow' as view
union all select 'level-two', private.simulation_attempt_view('${uid(102)}', '${uid(4)}', '${TENANT}') - 'serverNow'`;
const captureBefore = `
create temp table level_three_before as ${levelOneAndTwoViews};
create temp table level_three_journey_before as select private.simulation_journey_view('${uid(5)}', '${TENANT}') as journey;
`;

// Run after the migration: the scenario attempts, then their views, printed as one JSON line.
const scenarioPart = `
create function pg_temp.negotiation_case() returns jsonb language sql immutable as $fn$
select ${jsonLiteral(negotiation)}
$fn$;
create function pg_temp.negotiation_state(p_progress jsonb, p_terms jsonb default '{}'::jsonb) returns jsonb language sql as $fn$
select jsonb_build_object('scenario', jsonb_build_object('negotiation', jsonb_set(pg_temp.negotiation_case(), '{offer}', (pg_temp.negotiation_case() -> 'offer') || p_terms)),
  'ruleVersion', 'pedagogy-v2', 'revealedFactIds', '[]'::jsonb, 'evidence', '[]'::jsonb, 'negotiation', p_progress)
$fn$;
create function pg_temp.add_session(p_id uuid, p_user uuid, p_phase text, p_status text, p_pedagogy jsonb) returns void language plpgsql as $fn$
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused, completed_at)
    values (p_id, '${TENANT}', p_user, 3, p_phase::public.game_phase, p_status, 2, now(), false,
      case when p_status = 'active' then null else now() end);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (p_id, p_user, '${TENANT}',
      jsonb_build_object('persona', jsonb_build_object('persona', jsonb_build_object('name', 'Bianca', 'role', 'Gerente', 'disc', 'S')),
        'opening', jsonb_build_object('text', 'Achei caro.', 'model', 'fixture')),
      p_pedagogy);
end;
$fn$;
${scenarios.map((s) => `select pg_temp.add_session('${uid(s.session)}', '${uid(s.user)}', '${s.phase}', '${s.status}', ${s.progress === undefined ? "'{}'::jsonb" : `pg_temp.negotiation_state(${jsonLiteral(s.progress)}, ${jsonLiteral(s.terms ?? {})})`});`).join("\n")}
create temp table level_three_after as ${levelOneAndTwoViews};
create temp table level_three_journey_after as select private.simulation_journey_view('${uid(5)}', '${TENANT}') as journey;
select jsonb_object_agg(v.label, v.view)::text as line from (values
${scenarios.map((s) => `  ('${s.label}', private.simulation_attempt_view('${uid(s.session)}', '${uid(s.user)}', '${TENANT}'))`).join(",\n")}
) as v(label, view) \\gset
\\echo views-json :line
`;

let directory = "";
let started = false;
let output = "";
let views: Record<string, { negotiation?: unknown; [key: string]: unknown }> = {};
function runScript(name: string, parts: string[], database = "postgres") {
  const file = path.join(directory, name);
  writeFileSync(file, parts.join("\n"));
  return execFileSync(path.join(binaries!, "psql"), ["-h", directory, "-d", database, "-q", "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } });
}
function negotiationOf(label: string) {
  const view = views[label];
  expect(view, `missing view ${label}`).toBeDefined();
  return view.negotiation as Record<string, unknown> | null | undefined;
}
const conditionText = (id: string) => negotiation.conditions.find((condition) => condition.id === id)?.text;

describe.skipIf(!available)("level 3 negotiation database contract", () => {
  beforeAll(() => {
    directory = mkdtempSync("/tmp/pgl");
    execFileSync(path.join(binaries!, "initdb"), ["-D", path.join(directory, "data"), "-A", "trust", "--no-locale", "-E", "UTF8"], { stdio: "pipe" });
    execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-l", path.join(directory, "postgres.log"), "-o", `-h '' -k ${directory}`, "-w", "start"], { stdio: "pipe" });
    started = true;
    runScript("cluster.sql", ["create role anon;", "create role authenticated;", "create role service_role;", "create database negotiation;"]);
    output = runScript("negotiation.sql", [
      authBootstrap,
      ...previousMigrations.map(include),
      beforeFixture,
      captureBefore,
      include(migration),
      include(termsMigration),
      scenarioPart,
      `\\i '${path.resolve("tests/unit/support/level-three.sql")}'`,
    ], "negotiation");
    const line = output.split("\n").find((item) => item.startsWith("views-json "));
    views = line ? JSON.parse(line.slice("views-json ".length)) : {};
  }, 120000);
  afterAll(() => {
    if (started) execFileSync(path.join(binaries!, "pg_ctl"), ["-D", path.join(directory, "data"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    if (directory) rmSync(directory, { recursive: true, force: true });
  });

  it("não entrega o caso enquanto a partida está ativa", () => {
    for (const label of ["simulation-signed", "boss-signed"]) {
      const view = JSON.stringify(views[label]);
      for (const secret of [negotiation.reason, negotiation.sign, '"answerId"', '"literal"', '"sign"']) expect(view).not.toContain(secret);
      expect(negotiationOf(label)?.result).toBeNull();
    }
  });

  it("depois da abertura, sem progresso guardado, nenhuma etapa está feita", () => {
    expect(negotiationOf("simulation-start")).toMatchObject({
      stages: [{ id: "acknowledge", done: false }, { id: "reason", done: false }, { id: "answer", done: false }],
      hint: negotiation.hints.acknowledge,
      notice: null,
      result: null,
    });
  });

  it("mostra a ideia da etapa atual só na simulação", () => {
    expect(negotiationOf("simulation-start")?.hint).toBe(negotiation.hints.acknowledge);
    expect(negotiationOf("simulation-heard")?.hint).toBe(negotiation.hints.reason);
    expect(negotiationOf("simulation-known")?.hint).toBeNull();
    expect(negotiationOf("boss-start")?.hint).toBeNull();
  });

  it("mostra aviso e etapas de novo ao reler a partida", () => {
    const negotiationView = negotiationOf("simulation-notice");
    expect(negotiationView?.notice).toBe(noticed.notice);
    expect(negotiationView?.stages).toEqual([
      { id: "acknowledge", done: true },
      { id: "reason", done: false },
      { id: "answer", done: false },
    ]);
  });

  it("abre o caso no resultado, com os trechos e os erros", () => {
    expect(negotiationOf("lost")?.result).toEqual({
      objection: negotiation.objection,
      literal: negotiation.literal,
      reason: negotiation.reason,
      answer: conditionText(negotiation.answerId),
      quotes: { acknowledge: null, reason: reasonQuote.quote, answer: null },
      mistakes: [{ kind: "confrontation", quote: "Você está exagerando" }],
    });
    expect(negotiationOf("won")?.result).toEqual({
      objection: negotiation.objection,
      literal: negotiation.literal,
      reason: negotiation.reason,
      answer: conditionText(negotiation.answerId),
      quotes: { acknowledge: acknowledged.quote, reason: reasonQuote.quote, answer: won.convinced.quote },
      mistakes: [{ kind: "early-discount", quote: "Dou 5% no Pix" }],
    });
  });

  it("o resultado segue o formato que as telas esperam", () => {
    expect(attemptNegotiationSchema.safeParse(negotiationOf("won")).success).toBe(true);
    expect(attemptNegotiationSchema.safeParse(negotiationOf("lost")).success).toBe(true);
    expect(attemptNegotiationSchema.safeParse(negotiationOf("simulation-start")).success).toBe(true);
  });

  it("entrega os termos da proposta, e só os que o caso tem", () => {
    expect(negotiationOf("offer-terms")?.offer).toEqual({ ...negotiation.offer, ...offerTerms });
    expect(negotiationOf("delivery-only")?.offer).toEqual({ ...negotiation.offer, delivery: offerTerms.delivery });
    expect(negotiationOf("won")?.offer).toEqual(negotiation.offer);
    expect(attemptNegotiationSchema.safeParse(negotiationOf("offer-terms")).success).toBe(true);
  });

  it("não cria a chave em partidas antigas sem caso", () => {
    expect(views.legacy).not.toHaveProperty("negotiation");
  });

  it("prepara e grava a abertura do Nível 3", () => {
    expect(output).toContain("level-three-opening-verified");
  });

  it("a abertura do Nível 3 pode chamar o mesmo modelo de novo depois de concluir a chamada", () => {
    expect(output).toContain("level-three-admission-verified");
  });

  it("recusa mensagem no Nível 3 antes da abertura e aceita depois", () => {
    expect(output).toContain("level-three-reservation-verified");
  });

  it("lê as últimas aberturas do nível da partida", () => {
    expect(output).toContain("level-three-recent-verified");
  });

  it("encerra a partida antiga do Nível 3 sem mudar a jornada nem outro nível", () => {
    expect(output).toContain("level-three-abandon-verified");
  });

  it("guarda um material por nível para a mesma empresa", () => {
    expect(output).toContain("level-three-material-verified");
  });

  it("a visão dos Níveis 1 e 2 não muda", () => {
    expect(output).toContain("level-three-unchanged-verified");
  });
});
