// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { attemptViewSchema } from "@/lib/validation/simulation";
import { leadCase } from "./support/lead-case";
import {
  abandonChecks, addSession, answering, at, attemptsOfEarlierLevels, type Attempt, bootstrap, company, convinced, databaseAvailable, everyCriterion, grantChecks, include,
  includeBefore, keysOf, levelFourSales as scenarios, MINUTE, negotiation, offer, openingChecks, print, printedViews, sale, type SaleDatabase, startSaleDatabase, state, TENANT,
  timeChecks, uid, unfinishedAttempt, wholeProblem, jsonLiteral, readableView,
} from "./support/sale-db";

const migration = "20261228100000_level_four_sale.sql";
const activeSales = scenarios.filter((item) => !item.status && item.label !== "waiting").map((item) => item.label);
// This migration leaves level 5 alone, even an attempt with a sale stored.
const unchanged: Attempt[] = [
  ...attemptsOfEarlierLevels,
  { label: "l5-active", session: 512, user: 8, level: 5, pedagogy: state({ sale: at("offer"), evidence: everyCriterion, diagnosis: wholeProblem, negotiation: answering }) },
  { label: "l5-boss", session: 513, user: 9, level: 5, phase: "boss", pedagogy: state({ evidence: everyCriterion }) },
  { label: "l5-done", session: 514, user: 2, level: 5, status: "completed", pedagogy: state({ evidence: everyCriterion, negotiation: convinced }) },
];

const levelFivePart = `
insert into public.user_journey(tenant_id, user_id, current_level, phase) values ('${TENANT}', '${uid(12)}', 5, 'simulation');
do $$
declare
  v_level_five uuid := (pg_temp.start_attempt(pg_temp.uid(12)) ->> 'id')::uuid;
begin
  perform pg_temp.check(not (select clock_paused from public.simulation_sessions where id = v_level_five), 'Level 5 waited for an opening');
  perform pg_temp.check(public.prepare_simulation_opening(pg_temp.uid(1), pg_temp.uid(12), v_level_five) ->> 'code' = 'state-conflict',
    'Level 5 accepted the lead opening');
end $$;
\\echo level-five-verified`;

const turnPart = `
do $$
declare
  v_state jsonb := ${jsonLiteral(state({ sale: at("problem") }))};
  r jsonb;
begin
  r := pg_temp.play_turn('diagnosis', 'Ela precisa de algo.', '{"leadReplyText":"Oi"}', v_state);
  perform pg_temp.check(r ->> 'code' = 'state-conflict', 'Level 4 accepted a written diagnosis');
  r := pg_temp.play_turn('message', 'Conseguimos te atender!', '{"leadReplyText":"Que bom! Pode perguntar."}', v_state);
  perform pg_temp.check(r #>> '{result,attempt,sale,moment}' = 'problem', 'The turn was not kept with its moment: ' || r::text);
end $$;
\\echo turn-verified`;

let database: SaleDatabase | undefined;
let output = "";
const viewOf = (label: string) => {
  const view = printedViews(output, "sale-json")[label];
  expect(view, `missing view ${label}`).toBeDefined();
  return view;
};

describe.skipIf(!databaseAvailable)("level 4 sale database contract", () => {
  beforeAll(() => {
    database = startSaleDatabase();
    output = database.run([
      bootstrap, ...includeBefore(migration), company, ...unchanged.map(addSession), print("before-json", unchanged), unfinishedAttempt(4),
      include(migration), print("after-json", unchanged), abandonChecks, ...scenarios.map(addSession), print("sale-json", scenarios), levelFivePart,
      openingChecks(4, state({}).scenario), turnPart, timeChecks([[1, 8], [2, 8], [3, 8], [4, 15], [5, 20]]),
      grantChecks(["private.boss_time_limit_ms(integer)", "private.sale_view(text,jsonb)", "private.simulation_attempt_view(uuid,uuid,uuid)",
        "private.sync_simulation_passive_clock_locked(uuid,uuid,uuid)", "public.prepare_simulation_opening(uuid,uuid,uuid)",
        "public.commit_simulation_opening(uuid,uuid,uuid,jsonb,jsonb,jsonb)", "public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer,text)",
        "public.admit_ai_attempt(uuid,uuid,uuid,text,text,uuid,integer)"]),
    ]);
  }, 120000);
  afterAll(() => database?.stop());

  it("mantém a visão dos outros níveis e das partidas antigas do Nível 4", () => {
    const [before, after] = ["before-json", "after-json"].map((name) => printedViews(output, name));
    expect(Object.keys(before)).toHaveLength(unchanged.length);
    for (const { label, level } of unchanged) {
      // The server clock moves, and the limit of the challenge is the only change of levels 4 and 5.
      const limit = level === 4 ? 15 * MINUTE : level === 5 ? 20 * MINUTE : before[label].bossTimeLimitMs;
      expect(after[label], label).toEqual({ ...before[label], serverNow: after[label].serverNow, bossTimeLimitMs: limit });
    }
  });

  it("toda visão do Nível 4 segue o formato que as telas esperam", () => {
    for (const { label } of scenarios) expect(attemptViewSchema.safeParse(viewOf(label)).error, label).toBeUndefined();
  });

  it("antes da abertura não há venda nem critérios", () => {
    expect(viewOf("waiting")).toMatchObject({ checklist: [], decisionNotices: null });
    expect(viewOf("waiting")).not.toHaveProperty("sale");
  });

  it("começa no perfil, com todos os critérios pendentes", () => {
    const view = viewOf("opened");
    expect(view.sale).toEqual({ moment: "profile", gate: null, offer: null });
    expect(view.checklist.map(({ id, state: itemState }) => [id, itemState])).toEqual([["segment", "pending"], ["red-flag:0", "pending"], ["red-flag:1", "pending"]]);
  });

  it("guarda a resposta de cada critério, sem o veredito no desafio", () => {
    expect(viewOf("decide").sale).toEqual({ moment: "profile", gate: "decide", offer: null });
    expect(viewOf("decide").checklist.map((item) => item.state)).toEqual(["verified-ok", "verified-blocking", "verified-ok"]);
    expect(viewOf("decide-boss").checklist.map((item) => item.state)).toEqual(["answered", "answered", "answered"]);
    expect(viewOf("decide").checklist[0].answer).toBe("É para eu usar.");
  });

  it("abre cada parte só a partir do momento dela, e os critérios ficam", () => {
    const parts = (label: string) => ["diagnosis", "negotiation"].filter((key) => key in viewOf(label));
    for (const label of ["opened", "decide", "decide-boss", "lost-profile"]) expect(parts(label), label).toEqual([]);
    for (const label of ["problem", "send-offer", "lost-problem", "lost-at-gate"]) expect(parts(label), label).toEqual(["diagnosis"]);
    for (const label of ["offer", "offer-boss", "won"]) expect(parts(label), label).toEqual(["diagnosis", "negotiation"]);
    for (const { label } of scenarios.slice(1)) expect(viewOf(label).checklist, label).toHaveLength(3);
  });

  it("entrega a proposta inteira quando o vendedor já pode enviá-la", () => {
    expect(viewOf("problem").sale?.offer).toBeNull();
    expect(viewOf("send-offer").sale).toEqual({ moment: "problem", gate: "send-offer", offer });
    expect(viewOf("offer").sale).toEqual({ moment: "offer", gate: null, offer });
  });

  it("não entrega o caso enquanto a partida está ativa", () => {
    const untold = (label: string) => leadCase.clues.filter((clue) => !(label === "problem" && clue.id === "today-1")).map((clue) => clue.fact);
    const secrets = [negotiation.reason, negotiation.sign, negotiation.closing.won, leadCase.need, leadCase.reason, sale.objectionLine, sale.facts.decider, "1437", "1.437"];
    for (const label of activeSales) {
      const view = viewOf(label);
      const text = readableView(view);
      for (const secret of [...secrets, ...untold(label)]) expect(text, label).not.toContain(secret);
      for (const key of ["reason", "sign", "answerId", "literal", "facts", "objectionLine", "failing", "answers"]) expect(keysOf(view), label).not.toContain(key);
      expect(view.lead, label).toEqual({ name: "Bianca", role: null, disc: null });
      expect(view.decisionNotices, label).toBeNull();
    }
  });

  it("depois do fim, abre o caso só dos momentos jogados e fecha o botão", () => {
    expect(viewOf("won").negotiation?.result).toMatchObject({ reason: negotiation.reason, answer: negotiation.conditions[0].text });
    expect(viewOf("won").diagnosis?.result).toMatchObject({ need: leadCase.need, missed: [] });
    expect(viewOf("lost-problem").diagnosis?.result?.missed).toEqual(leadCase.clues.filter((clue) => clue.decisive && clue.id !== "today-1").map((clue) => clue.fact));
    expect(viewOf("lost-problem").sale).toEqual({ moment: "problem", gate: null, offer: null });
    expect(viewOf("lost-at-gate").sale).toEqual({ moment: "problem", gate: null, offer });
    expect(viewOf("lost-profile")).toMatchObject({
      sale: { moment: "profile", gate: null, offer: null }, decisionNotices: { incomplete: 1, mismatch: 0 },
      lead: { role: "Gerente", disc: "S" }, checklist: [{ state: "verified-ok" }, { state: "verified-blocking" }, { state: "pending" }],
    });
  });

  it.each([
    ["encerra a partida aberta do Nível 4 sem mudar a jornada nem outro nível", "abandon"],
    ["exige os critérios do ICP, espera a abertura e aceita o mesmo modelo de novo", "opening"],
    ["guarda cada botão como mensagem e recusa o texto escrito", "turn"],
    ["deixa o Nível 5 como estava", "level-five"],
    ["termina o desafio em 15 minutos no Nível 4, 20 no 5 e 8 nos outros", "time"],
    ["deixa as funções só para o servidor", "grants"],
  ])("%s", (_, marker) => {
    expect(output).toContain(`${marker}-verified`);
  });
});
