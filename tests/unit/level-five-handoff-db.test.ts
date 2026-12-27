// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DIAGNOSIS_SUBMISSIONS } from "@/constants/pedagogy";
import { attemptViewSchema } from "@/lib/validation/simulation";
import type { HandoffProgress, HandoffReport, SaleScenario } from "@/types/pedagogy";
import { leadCase } from "./support/lead-case";
import {
  abandonChecks, addSession, answering, at, attemptsOfEarlierLevels, type Attempt, bootstrap, company, convinced, databaseAvailable, everyCriterion, evidenceOf, grantChecks,
  include, includeBefore, jsonLiteral, keysOf, levelFourSales, negotiation, offer, openingChecks, print, printedViews, type Progress, sale, type SaleDatabase,
  startSaleDatabase, state, timeChecks, told, unfinishedAttempt, wholeProblem, readableView,
} from "./support/sale-db";

const migration = "20261229100000_level_five_handoff.sql";
const slots = [
  { id: "s1", label: "quinta, 14 de janeiro, às 9h", fits: true }, { id: "s2", label: "quinta, 14 de janeiro, às 15h", fits: false },
  { id: "s3", label: "sexta, 15 de janeiro, às 10h", fits: false }, { id: "s4", label: "sexta, 15 de janeiro, às 16h", fits: true },
];
const handoffSale: SaleScenario = { ...sale, meeting: { slots, availability: "Consigo na quinta de manhã ou na sexta à tarde." } };
const refused: HandoffReport = { text: "Ela quer um computador.", approved: false, notice: "O relatório não cita a condição combinada." };
const approved: HandoffReport = { text: "Ela precisa de um computador e aceitou por causa da garantia.", approved: true, notice: null };
const crm: HandoffProgress["crm"] = [{ field: "budget", verdict: "right" }, { field: "authority", verdict: "not-said" }];
const handoff = (reports: HandoffReport[], rest: Partial<HandoffProgress> = {}): HandoffProgress => ({ reports, crm, triedSlotIds: [], slotId: null, ...rest });
const played = (progress: Progress) => state({ evidence: everyCriterion, diagnosis: wholeProblem, ...progress }, handoffSale);
const persuaded = (gate: "report" | "schedule", progress: Progress = {}) => played({ sale: at("handoff", gate), negotiation: convinced, ...progress });
const noticed = { ...answering, notice: "O lead ainda não disse o motivo." };

const scenarios: Attempt[] = [
  { label: "waiting", session: 701, user: 29, level: 5, pedagogy: {} },
  { label: "decide", session: 702, user: 30, level: 5, pedagogy: played({ sale: at("profile", "decide"), diagnosis: undefined }) },
  { label: "problem", session: 703, user: 31, level: 5, pedagogy: played({ sale: at("problem"), diagnosis: told(["today-1"]) }) },
  { label: "send-offer", session: 704, user: 32, level: 5, pedagogy: played({ sale: at("problem", "send-offer") }) },
  { label: "offer", session: 705, user: 33, level: 5, pedagogy: played({ sale: at("offer"), negotiation: noticed }) },
  { label: "offer-boss", session: 706, user: 34, level: 5, phase: "boss", pedagogy: played({ sale: at("offer"), negotiation: noticed }) },
  { label: "report", session: 707, user: 35, level: 5, pedagogy: persuaded("report") },
  { label: "report-boss", session: 708, user: 36, level: 5, phase: "boss", pedagogy: persuaded("report") },
  { label: "refused", session: 709, user: 37, level: 5, pedagogy: persuaded("report", { handoff: handoff([refused]) }) },
  { label: "schedule", session: 710, user: 38, level: 5, pedagogy: persuaded("schedule", { handoff: handoff([refused, approved], { triedSlotIds: ["s2"] }) }) },
  { label: "won", session: 711, user: 2, level: 5, status: "completed", pedagogy: persuaded("schedule", { handoff: handoff([refused, approved], { triedSlotIds: ["s2", "s3"], slotId: "s4" }) }) },
  { label: "lost-report", session: 712, user: 2, level: 5, phase: "boss", status: "game_over", pedagogy: persuaded("report", { handoff: handoff([refused]) }) },
  { label: "lost-before-report", session: 713, user: 2, level: 5, phase: "boss", status: "game_over", pedagogy: persuaded("report") },
  { label: "lost-profile", session: 714, user: 2, level: 5, status: "game_over", pedagogy: played({ sale: at("profile", "decide"), evidence: evidenceOf("customer-segment"), diagnosis: undefined }) },
];
const active = scenarios.filter((item) => !item.status && item.label !== "waiting").map((item) => item.label);
// Finished level 5 attempts from before the migration have no sale.
const unchanged: Attempt[] = [
  ...attemptsOfEarlierLevels, ...levelFourSales,
  { label: "l5-legacy", session: 514, user: 2, level: 5, status: "completed", pedagogy: { evidence: evidenceOf("budget") } },
  { label: "l5-legacy-boss", session: 515, user: 2, level: 5, phase: "boss", status: "game_over", pedagogy: {} },
];

// Who may send a written text, and how long it may be. Each case is an attempt of its own, closed afterwards.
type WrittenCase = [answer: "reserved" | "state-conflict" | "Invalid turn", level: number, phase: "simulation" | "boss", pedagogy: unknown, characters?: number];
const submitted = (times: number) => ({ ...wholeProblem, submissions: Array.from({ length: times }, () => ({ text: "Texto", comment: "", review: {} })) }) as unknown as Progress["diagnosis"];
const reports = (times: number) => persuaded("report", { handoff: handoff(Array.from({ length: times }, () => refused)) });
const writtenCases: WrittenCase[] = [
  ["reserved", 5, "simulation", reports(0), 600], ["Invalid turn", 5, "simulation", reports(0), 601],
  ["reserved", 5, "simulation", reports(DIAGNOSIS_SUBMISSIONS.simulation - 1)], ["state-conflict", 5, "simulation", reports(DIAGNOSIS_SUBMISSIONS.simulation)],
  ["reserved", 5, "boss", persuaded("report")], ["state-conflict", 5, "boss", reports(DIAGNOSIS_SUBMISSIONS.boss)],
  ["state-conflict", 5, "simulation", persuaded("schedule", { handoff: handoff([approved]) })],
  ["state-conflict", 5, "simulation", played({ sale: at("problem", "send-offer") })], ["state-conflict", 5, "simulation", played({ sale: at("offer"), negotiation: answering })],
  ["state-conflict", 5, "simulation", {}], ["state-conflict", 4, "simulation", persuaded("report")],
  ["state-conflict", 1, "simulation", persuaded("report")], ["state-conflict", 3, "simulation", persuaded("report")],
  ["reserved", 2, "simulation", state({ diagnosis: submitted(1) })], ["state-conflict", 2, "simulation", state({ diagnosis: submitted(2) })],
  ["state-conflict", 2, "boss", state({ diagnosis: submitted(1) })], ["state-conflict", 2, "simulation", state({ diagnosis: told(["today-1"]) })],
];
const writtenPart = `
insert into public.user_journey(tenant_id, user_id, current_level, phase) values (pg_temp.uid(1), pg_temp.uid(12), 1, 'simulation');
create function pg_temp.write_text(p_level integer, p_phase text, p_state jsonb, p_characters integer) returns text language plpgsql as $fn$
declare
  v_session uuid := gen_random_uuid();
  r jsonb;
begin
  update public.user_journey set current_level = p_level, phase = p_phase::public.game_phase where user_id = pg_temp.uid(12);
  perform pg_temp.add_session(v_session, pg_temp.uid(12), p_level, p_phase, 'active', p_state);
  begin
    r := public.reserve_simulation_turn(pg_temp.uid(1), pg_temp.uid(12), v_session, gen_random_uuid(), 0, repeat('a', p_characters), 'fixture-model', 60000, 'diagnosis');
  exception when others then
    r := jsonb_build_object('code', sqlerrm);
  end;
  if r ->> 'kind' = 'reserved' then
    perform pg_temp.check((select kind from public.simulation_turns where id = (r ->> 'turnId')::uuid) = 'diagnosis', 'The written text was reserved as a message');
    perform public.cancel_uninvoked_ai_attempt(pg_temp.uid(1), pg_temp.uid(12), (r ->> 'attemptId')::uuid);
    update public.simulation_turns set status = 'failed' where id = (r ->> 'turnId')::uuid;
  end if;
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = v_session;
  return coalesce(r ->> 'code', r ->> 'kind');
end;
$fn$;
do $$
declare
  v_case record;
  v_answer text;
begin
  for v_case in select * from (values
${writtenCases.map(([answer, level, phase, pedagogy, characters = 40], index) => `    (${index}, '${answer}', ${level}, '${phase}', ${jsonLiteral(pedagogy)}, ${characters})`).join(",\n")}
  ) as c(position, answer, level_id, phase, pedagogy, characters) order by position loop
    v_answer := pg_temp.write_text(v_case.level_id, v_case.phase, v_case.pedagogy, v_case.characters);
    perform pg_temp.check(v_answer = v_case.answer, 'Written case ' || v_case.position || ': expected ' || v_case.answer || ', got ' || v_answer);
  end loop;
end $$;
\\echo written-verified`;

// The end of the sale of user 11: the report, the CRM until it is approved, and a time.
const closingPart = `
create function pg_temp.edit_crm(p_request uuid, p_version integer, p_value text) returns jsonb language sql as $fn$
select public.patch_simulation_crm(pg_temp.uid(1), pg_temp.uid(11), (select id from public.simulation_sessions where user_id = pg_temp.uid(11) and status = 'active'),
  p_request, p_version, jsonb_build_object('budget', p_value))
$fn$;
do $$
declare
  v_first uuid := gen_random_uuid();
  r jsonb;
begin
  r := pg_temp.play_turn('message', 'Garantia de 90 dias.', '{"leadReplyText":"Pode seguir."}', ${jsonLiteral(persuaded("report"))});
  perform pg_temp.check(pg_temp.edit_crm(v_first, 0, 'R$ 1.437') #>> '{attempt,crm,budget}' = 'R$ 1.437', 'The CRM was closed before the report');
  r := pg_temp.play_turn('message', 'Quem decide com você?', '{"leadReplyText":"Eu e a minha irmã."}', ${jsonLiteral(persuaded("report"))});
  perform pg_temp.check(r ->> 'kind' = 'committed', 'A message was refused while the report is open: ' || r::text);
  r := pg_temp.play_turn('diagnosis', 'Relatório recusado', '{"leadReplyText":"Relatório recebido"}', ${jsonLiteral(persuaded("report", { handoff: handoff([refused]) }))});
  perform pg_temp.check(pg_temp.edit_crm(gen_random_uuid(), 1, 'R$ 1.500') #>> '{attempt,crmVersion}' = '2', 'The CRM was closed after a refused report');

  r := pg_temp.play_turn('diagnosis', 'Relatório aprovado', ${jsonLiteral({ leadReplyText: "Relatório recebido", closingText: handoffSale.meeting!.availability })},
    ${jsonLiteral(persuaded("schedule", { handoff: handoff([refused, approved]) }))});
  perform pg_temp.check(r #>> '{result,attempt,messages,-1,content}' = ${jsonLiteral(handoffSale.meeting!.availability)} #>> '{}'
    and r #>> '{result,attempt,messages,-1,role}' = 'assistant', 'The availability is not the last message of the lead: ' || r::text);
  perform pg_temp.check((r #> '{result,attempt,messages}')::text not like '%Relatório%', 'The report reached the chat');

  r := pg_temp.edit_crm(gen_random_uuid(), 2, 'Tarde demais');
  perform pg_temp.check(r ->> 'code' = 'state-conflict' and r #>> '{attempt,crm,budget}' = 'R$ 1.500' and r #>> '{attempt,crmVersion}' = '2',
    'The CRM changed after the approved report: ' || r::text);
  perform pg_temp.check((select count(*) from public.telemetry_xapi where user_id = pg_temp.uid(11) and xapi_statement #>> '{verb,id}' = 'filled-crm-field') = 2,
    'A refused edit was recorded');
  perform pg_temp.check(pg_temp.edit_crm(v_first, 0, 'R$ 1.437') #>> '{attempt,crm,budget}' = 'R$ 1.437', 'An accepted edit cannot be repeated');

  r := pg_temp.play_turn('message', 'Pode ser ${slots[1].label}?', '{"leadReplyText":"Nesse horário não consigo."}',
    ${jsonLiteral(persuaded("schedule", { handoff: handoff([refused, approved], { triedSlotIds: ["s2"] }) }))});
  perform pg_temp.check(r ->> 'kind' = 'committed' and r #>> '{result,attempt,messages,-1,content}' = 'Nesse horário não consigo.', 'The time was refused: ' || r::text);
end $$;
\\echo closing-verified`;

// The answer was lost on the way, and the browser sends the same request again after the turn closed its own window.
type RepeatedCase = [name: string, level: number, phase: "simulation" | "boss", kind: "message" | "diagnosis", before: unknown, after: unknown, outcome: "active" | "won" | "lost"];
const repeatedCases: RepeatedCase[] = [
  ["approved report", 5, "simulation", "diagnosis", persuaded("report"), persuaded("schedule", { handoff: handoff([approved]) }), "active"],
  ["last refused report", 5, "simulation", "diagnosis", reports(DIAGNOSIS_SUBMISSIONS.simulation - 1), reports(DIAGNOSIS_SUBMISSIONS.simulation), "lost"],
  ["last refused report of the challenge", 5, "boss", "diagnosis", persuaded("report"), reports(DIAGNOSIS_SUBMISSIONS.boss), "lost"],
  ["last level 2 diagnosis", 2, "simulation", "diagnosis", state({ diagnosis: submitted(1) }), state({ diagnosis: submitted(2) }), "lost"],
  ["level 2 diagnosis of the challenge", 2, "boss", "diagnosis", state({ diagnosis: submitted(0) }), state({ diagnosis: submitted(1) }), "won"],
  ["last level 2 message", 2, "simulation", "message", state({ diagnosis: told(["today-1"]) }), state({ diagnosis: told(["today-1"], "closed") }), "active"],
];
const repeatedPart = `
insert into public.user_journey(tenant_id, user_id, current_level, phase) values (pg_temp.uid(1), pg_temp.uid(14), 1, 'simulation');
-- Everything a second count would change: the turns, the AI calls, the kept state and the version of the attempt.
create function pg_temp.kept(p_session uuid) returns jsonb language sql as $fn$
select jsonb_build_object('turns', (select jsonb_agg(to_jsonb(t) order by t.ordinal) from public.simulation_turns t where t.session_id = p_session),
  'calls', (select count(*) from public.ai_generation_attempts a where a.related_session_id = p_session),
  'state', (select c.pedagogy_state from private.simulation_session_context c where c.session_id = p_session),
  'session', (select to_jsonb(s) from public.simulation_sessions s where s.id = p_session))
$fn$;
create function pg_temp.check_repeat(p_name text, p_level integer, p_phase text, p_kind text, p_before jsonb, p_after jsonb, p_outcome text) returns void language plpgsql as $fn$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_user uuid := pg_temp.uid(14);
  v_session uuid := gen_random_uuid();
  v_request uuid := gen_random_uuid();
  v_kept jsonb;
  v_result jsonb;
  r jsonb;
begin
  update public.user_journey set current_level = p_level, phase = p_phase::public.game_phase where user_id = v_user;
  perform pg_temp.add_session(v_session, v_user, p_level, p_phase, 'active', p_before);
  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, v_request, 0, 'O texto enviado', 'fixture-model', 60000, p_kind);
  perform pg_temp.check(r ->> 'kind' = 'reserved', p_name || ' was refused: ' || r::text);
  perform public.cancel_uninvoked_ai_attempt(v_tenant, v_user, (r ->> 'attemptId')::uuid);
  v_result := public.commit_simulation_turn(v_tenant, v_user, (r ->> 'turnId')::uuid, (r #>> '{journey,version}')::integer, 0,
    p_outcome, '{"leadReplyText":"Recebido"}', r -> 'journey', p_after, '[]') -> 'result';
  v_kept := pg_temp.kept(v_session);

  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, v_request, 0, 'O texto enviado', 'fixture-model', 60000, p_kind);
  perform pg_temp.check(r ->> 'kind' = 'replay' and r -> 'result' = v_result, p_name || ' was not repeated: ' || (r - 'attempt')::text);
  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, v_request, 0, 'Outro texto', 'fixture-model', 60000, p_kind);
  perform pg_temp.check(r ->> 'code' = 'state-conflict', p_name || ' accepted another text in the same request: ' || (r - 'attempt')::text);
  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, gen_random_uuid(), (v_kept #>> '{session,state_version}')::integer, 'O texto enviado', 'fixture-model', 60000, p_kind);
  perform pg_temp.check(r ->> 'code' = 'state-conflict', p_name || ' was accepted again as a new request: ' || (r - 'attempt')::text);
  perform pg_temp.check(pg_temp.kept(v_session) = v_kept, p_name || ' was counted twice');
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = v_session and status = 'active';
end;
$fn$;
${repeatedCases.map(([name, level, phase, kind, before, after, outcome]) =>
    `select pg_temp.check_repeat('${name}', ${level}, '${phase}', '${kind}', ${jsonLiteral(before)}, ${jsonLiteral(after)}, '${outcome}');`).join("\n")}
\\echo repeated-verified`;

let database: SaleDatabase | undefined;
let output = "";
const viewOf = (label: string) => {
  const view = printedViews(output, "handoff-json")[label];
  expect(view, `missing view ${label}`).toBeDefined();
  return view;
};

describe.skipIf(!databaseAvailable)("level 5 handoff database contract", () => {
  beforeAll(() => {
    database = startSaleDatabase();
    output = database.run([
      bootstrap, ...includeBefore(migration), company, ...unchanged.map(addSession), print("before-json", unchanged), unfinishedAttempt(5),
      include(migration), print("after-json", unchanged), abandonChecks, ...scenarios.map(addSession), print("handoff-json", scenarios),
      openingChecks(5, state({}, handoffSale).scenario), closingPart, writtenPart, repeatedPart, timeChecks([[3, 8], [4, 15], [5, 20]]),
      grantChecks(["private.handoff_view(text,text,jsonb)", "private.simulation_attempt_view(uuid,uuid,uuid)", "public.patch_simulation_crm(uuid,uuid,uuid,uuid,integer,jsonb)",
        "public.prepare_simulation_opening(uuid,uuid,uuid)", "public.commit_simulation_opening(uuid,uuid,uuid,jsonb,jsonb,jsonb)",
        "public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer,text)", "public.admit_ai_attempt(uuid,uuid,uuid,text,text,uuid,integer)"]),
    ]);
  }, 120000);
  afterAll(() => database?.stop());

  it("mantém a visão dos Níveis 1 a 4 e das partidas antigas do Nível 5", () => {
    const [before, after] = ["before-json", "after-json"].map((name) => printedViews(output, name));
    expect(Object.keys(before)).toHaveLength(unchanged.length);
    for (const { label } of unchanged) expect(after[label], label).toEqual({ ...before[label], serverNow: after[label].serverNow });
  });

  it("toda visão do Nível 5, ativa ou encerrada, segue o formato que as telas esperam", () => {
    for (const { label } of scenarios) expect(attemptViewSchema.safeParse(viewOf(label)).error, label).toBeUndefined();
  });

  it("não ajuda o vendedor enquanto a partida está ativa", () => {
    for (const label of active) {
      expect(viewOf(label), label).toMatchObject({ checklist: [], decisionNotices: null, observedCriteria: [], lead: { name: "Bianca", role: null, disc: null } });
      expect(viewOf(label), label).not.toHaveProperty("diagnosis");
    }
    for (const label of ["decide", "problem", "send-offer"]) expect(viewOf(label), label).not.toHaveProperty("negotiation");
    for (const label of ["offer", "offer-boss"]) {
      expect(viewOf(label).negotiation, label).toEqual({
        offer, conditions: negotiation.conditions, fictional: negotiation.fictional, notice: noticed.notice, stages: [], hint: null, result: null,
      });
    }
    for (const label of ["report", "report-boss", "refused", "schedule"]) expect(viewOf(label).negotiation, label).toMatchObject({ stages: [], hint: null, result: null });
  });

  it("mostra a passagem só depois de o lead ser convencido", () => {
    expect(viewOf("waiting")).not.toHaveProperty("sale");
    expect(viewOf("decide").sale).toEqual({ moment: "profile", gate: "decide", offer: null, slots: null, handoff: null });
    expect(viewOf("send-offer").sale).toEqual({ moment: "problem", gate: "send-offer", offer, slots: null, handoff: null });
    expect(viewOf("offer").sale).toEqual({ moment: "offer", gate: null, offer, slots: null, handoff: null });
    expect(viewOf("report").sale).toEqual({ moment: "handoff", gate: "report", offer, slots: null, handoff: { reportsLeft: 2, notice: null, result: null } });
    expect(viewOf("report-boss").sale?.handoff).toEqual({ reportsLeft: 1, notice: null, result: null });
    expect(viewOf("refused").sale?.handoff).toEqual({ reportsLeft: 1, notice: refused.notice, result: null });
  });

  it("com o relatório aprovado, entrega os quatro horários sem dizer quais servem", () => {
    expect(viewOf("schedule").sale).toEqual({
      moment: "handoff", gate: "schedule", offer, slots: slots.map(({ id, label }) => ({ id, label })), handoff: { reportsLeft: 0, notice: null, result: null },
    });
  });

  it("não entrega o caso enquanto a partida está ativa", () => {
    const secrets = [negotiation.reason, negotiation.sign, negotiation.objection, negotiation.closing.won, leadCase.need, leadCase.reason, ...leadCase.clues.map((clue) => clue.fact),
      ...leadCase.clues.map((clue) => clue.question), sale.objectionLine, sale.facts.decider, "1437", "1.437", handoffSale.meeting!.availability, refused.text, approved.text];
    for (const label of active) {
      const view = viewOf(label);
      for (const secret of secrets) expect(readableView(view), label).not.toContain(secret);
      for (const key of ["reason", "sign", "answerId", "literal", "facts", "objectionLine", "failing", "answers", "fits", "availability", "slotId", "triedSlotIds", "crmReview"]) {
        expect(keysOf(view), label).not.toContain(key);
      }
    }
  });

  it("depois do fim, abre o que o Nível 4 abre e o resultado da passagem", () => {
    const won = viewOf("won");
    expect(won.checklist.map((item) => item.state)).toEqual(["verified-ok", "verified-ok", "verified-ok"]);
    expect(won.diagnosis?.result).toMatchObject({ need: leadCase.need, missed: [] });
    expect(won.negotiation?.result).toMatchObject({ reason: negotiation.reason });
    expect(won.negotiation?.stages).toHaveLength(3);
    expect(won.lead).toEqual({ name: "Bianca", role: "Gerente", disc: "S" });
    expect(won.sale).toEqual({
      moment: "handoff", gate: null, offer, slots: null,
      handoff: { reportsLeft: 0, notice: null, result: { crm, report: approved.text, wrongTimes: 2, meeting: slots[3].label } },
    });
    expect(viewOf("lost-report").sale?.handoff).toEqual({ reportsLeft: 0, notice: refused.notice, result: { crm, report: refused.text, wrongTimes: 0, meeting: null } });
    expect(viewOf("lost-before-report").sale?.handoff?.result).toEqual({ crm: [], report: null, wrongTimes: 0, meeting: null });
    expect(viewOf("lost-profile").sale).toEqual({ moment: "profile", gate: null, offer: null, slots: null, handoff: null });
    expect(viewOf("lost-profile")).not.toHaveProperty("diagnosis");
  });

  it("no chat, o texto escrito não aparece, e a fala do lead que vem com ele só aparece no Nível 5", () => {
    const contents = (label: string, name = "handoff-json") => printedViews(output, name)[label].messages.map((message) => message.content);
    const messages = ["Meu computador trava.", "É para você usar?", "É para eu usar.", "Até logo."];
    expect(contents("report")).toEqual([...messages, "Consigo na quinta."]);
    for (const label of ["l2-active", "l3-active", "offer"]) expect(contents(label, "after-json"), label).toEqual(messages);
  });

  it.each([
    ["encerra a partida aberta do Nível 5 sem mudar a jornada nem outro nível", "abandon"],
    ["exige os critérios do ICP, espera a abertura e aceita o mesmo modelo de novo", "opening"],
    ["aceita o texto escrito só com o relatório aberto, no tamanho e no número de envios da fase", "written"],
    ["repete a resposta de um texto já aceito, sem contar de novo nem aceitar outro texto", "repeated"],
    ["fecha o CRM quando o relatório é aprovado e guarda o horário como mensagem", "closing"],
    ["mantém o tempo do desafio: 8, 15 e 20 minutos", "time"],
    ["deixa as funções só para o servidor", "grants"],
  ])("%s", (_, marker) => {
    expect(output).toContain(`${marker}-verified`);
  });
});
