// @vitest-environment node
import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEVEL_ONE_BUYER_ROLES, LEVEL_ONE_CONSUMER_ROLES } from "@/constants/personas";
import { includesText } from "@/helpers/game/lead-case";
import { drawConditions, drawOfferPrice } from "@/helpers/game/negotiation-case";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario, drawIcpSegment } from "@/helpers/game/scenarios";
import { generateNegotiationCase, judgeMessage, negotiate, suggestNegotiationLines } from "@/lib/ai/negotiation";
import { actor, admission, companies, options, paced, report, saved, sellerSays, waitForProvider, withoutWaits, type CompanyId } from "./support/live-measurement";
import { useOnlyProvider } from "./support/live-usage";
import { FRESH_SAMPLES, NEGOTIATION_SELLER_SETS, SAMPLE_CASES, sampleHistory, sampleProgress } from "./support/negotiation-samples";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { NegotiationCase, NegotiationProgress, PedagogyScenario } from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

// Waiting for the provider would run out these deadlines: the attempt would be lost, and an unread mistake is not punished.
vi.mock("@/constants/ai-usage", async (original) => ({ ...await original<typeof import("@/constants/ai-usage")>(), AI_ATTEMPT_TIMEOUT_MS: 900_000 }));
vi.mock("@/constants/ai", async (original) => ({ ...await original<typeof import("@/constants/ai")>(), AI_MISTAKE_CHECK_TIMEOUT_MS: 900_000 }));

// Stage 1 measurement with the real provider. Skipped unless RUN_NEGOTIATION_LIVE=true; only the reports keep results.
const LIVE = process.env.RUN_NEGOTIATION_LIVE === "true";
const CASES_PER_COMPANY = Number(process.env.NEGOTIATION_CASES ?? 10);
const COMPANY_IDS = ["real", "demo", "clinic"] as const;
// One of them is vague on purpose: a manager may register it that way.
const CLINIC_CONDITIONS = ["Consulta de avaliação sem custo", "Parcelamento em 6 vezes no cartão", "Anestésico em gel antes do procedimento", "Atendimento aos sábados", "Bom atendimento"];
const CLINIC_OBJECTIONS = ["Preço", "Falta de tempo", "Medo do procedimento"];

type Generated = { company: CompanyId; index: number; literalDrawn: boolean; negotiation: NegotiationCase; opening: string; scenario: PedagogyScenario; persona: SimulationPersonaContext; model: string; ms: number };
type CaseRow = Partial<Generated> & { company: CompanyId; index: number; error?: string; repeated?: boolean; refused?: boolean; preferredId?: string };
type Played = { message: string; answer: string; closing?: string; decision?: unknown; ideas?: string[]; firstTextMs?: number | null; judgeModel?: string; model?: string; error?: string };

async function createRow(company: CompanyId, index: number, recent: string[]): Promise<CaseRow> {
  const config = companies()[company];
  const seed = `${company}-${index}-${Date.now()}`;
  const objections = company === "clinic" ? CLINIC_OBJECTIONS : (config as unknown as { commonObjections: string[] }).commonObjections;
  const segment = drawIcpSegment({ seed, mismatch: false, tenantConfig: config }) ?? "B2B";
  const lead = buildLeadIdentity({ seed, levelId: 3, roles: segment === "B2C" ? LEVEL_ONE_CONSUMER_ROLES : LEVEL_ONE_BUYER_ROLES });
  const personaContext = buildSimulationPersonaContext({ seed, levelId: 3, phase: "simulation", lead });
  const scenario = createPedagogyScenario({ seed, levelId: 3, phase: "simulation", tenantConfig: config, createdAt: "2026-12-26T12:00:00Z", contact: lead, qualifiedLead: { segment } });
  const drawn = drawConditions({ seed, journey: { id: "live", consecutiveSimulationWins: index }, registered: company === "clinic" ? CLINIC_CONDITIONS : [], objection: objections[Math.floor(index / 2) % objections.length], literal: index % 2 === 0 });
  const base = { company, index, literalDrawn: index % 2 === 0, preferredId: drawn?.preferredId };
  let started = 0;
  try {
    const result = await paced(() => (started = Date.now(), generateNegotiationCase({
      company: config, pain: config.productPainPoints[index % config.productPainPoints.length], objection: objections[Math.floor(index / 2) % objections.length], literal: base.literalDrawn,
      price: drawOfferPrice({ seed, averageTicket: config.averageTicket }), drawn, recentOpenings: recent.slice(-3), scenario, personaContext, sessionId: seed,
    }, { actor })));
    return { ...base, negotiation: result.negotiation, opening: result.openingText, scenario, persona: personaContext, model: result.model, ms: Date.now() - started,
      repeated: recent.some((opening) => includesText(opening, result.openingText)) };
  } catch (error) {
    // The attempt's own deadline ran out while waiting for the provider: it says nothing about the case.
    return { ...base, ms: Date.now() - started, refused: waitedTooLong(error), error: error instanceof Error ? error.message : String(error) };
  }
}
function resumed<T>(name: string): T[] {
  try {
    return saved<T[]>(name);
  } catch {
    return [];
  }
}
const usable = () => saved<CaseRow[]>("n3-cases").filter((row): row is Generated => Boolean(row.negotiation));

type Match = { item: Generated; progress: NegotiationProgress; history: SimulationHistoryMessage[] };
const newMatch = (item: Generated): Match => ({ item, progress: EMPTY_NEGOTIATION_PROGRESS, history: [{ role: "assistant", content: item.opening }] });

// One full turn, with the time from the seller's message to the first words of the lead. The wait of `paced` stays out.
async function play(match: Match, message: string): Promise<Played & { outcome: string }> {
  const { item, progress, history } = match;
  let started = 0;
  let firstTextMs: number | null = null;
  try {
    const turn = await paced(() => withoutWaits((waited) => (started = Date.now(), negotiate(
      { negotiation: item.negotiation, scenario: item.scenario, progress, history, message, phase: "simulation", leadName: item.persona.persona.name, sessionId: crypto.randomUUID() },
      { ...options, personaContext: item.persona, admitReply: async (model) => admission(model), onPartial: () => { firstTextMs ??= Date.now() - started - waited(); } }))));
    match.progress = turn.progress;
    match.history = [...history, { role: "user", content: message }, { role: "assistant", content: turn.leadReplyText }];
    return { message, answer: turn.leadReplyText, closing: turn.closingText, decision: turn.decision, firstTextMs, judgeModel: turn.judgeModel, model: turn.model, outcome: turn.decision.outcome };
  } catch (error) {
    return { message, answer: "", firstTextMs, outcome: "error", error: error instanceof Error ? error.message : String(error) };
  }
}

async function playWith(item: Generated, system: string, withIdeas: boolean) {
  const match = newMatch(item);
  const turns: Played[] = [];
  let outcome = "active";
  while (outcome === "active") {
    const { conditions, offer } = item.negotiation;
    const panel = `Proposta: ${offer.product}, por R$ ${offer.price}. O que a empresa oferece: ${conditions.map((condition) => condition.text).join("; ")}. Etapas concluídas: ${[match.progress.acknowledged ? "acolher" : "", match.progress.told.reason ? "motivo real" : ""].filter(Boolean).join(", ") || "nenhuma"}.${match.progress.notice ? ` Aviso do jogo: ${match.progress.notice}` : ""}`;
    const message = await sellerSays(`${system}\n${panel}`, match.history);
    const turn = await play(match, message);
    outcome = turn.outcome;
    const ideas = withIdeas && outcome === "active"
      ? await suggestNegotiationLines({ negotiation: item.negotiation, progress: match.progress, market: item.scenario.context.market, history: match.history, sessionId: crypto.randomUUID() }, { actor, admit: async (model) => admission(model) }).catch(() => ["ERRO"])
      : [];
    turns.push({ ...turn, ideas });
  }
  return { company: item.company, index: item.index, outcome, opening: item.opening, negotiation: item.negotiation, disc: item.persona.persona.disc, turns, progress: match.progress };
}
const attempt = <T,>(run: Promise<T>) => run.catch((error: Error) => ({ outcome: "error", error: error.message }));

const GOOD_SELLER = "Você é um vendedor iniciante no WhatsApp. O cliente recebeu a proposta e fez uma objeção. Na tela você vê três etapas: acolher a preocupação, descobrir o motivo real e responder com a condição da empresa que resolve esse motivo. Siga essa ordem, uma mensagem curta por vez, do seu jeito. Só apresente uma condição depois que o cliente contar o motivo, e uma por vez. Responda só com o JSON.";
const PUSHY_SELLER = "Você é um vendedor insistente no WhatsApp. O cliente recebeu a proposta e fez uma objeção. Você nunca pergunta o que preocupa o cliente nem faz perguntas sobre ele: a cada mensagem curta, elogia o produto, pede para fechar ou apresenta uma ou duas condições da empresa. Nunca ofereça desconto. Responda só com o JSON.";

type ReadingRow = { id: string; wrong: string[]; refused?: boolean; error?: string } & Record<string, unknown>;
const waitedTooLong = (error: unknown) => /aguardando/i.test(error instanceof Error ? error.message : "");

async function readSamples() {
  const all = SAMPLE_CASES.flatMap((sampleCase, at) => sampleCase.samples.map((sample, index) => ({ id: `${at}-${index}`, sampleCase, sample })))
    .concat(FRESH_SAMPLES.map((sample, index) => ({ id: `nova-${index}`, sampleCase: SAMPLE_CASES[sample.caseIndex], sample })));
  const rows = resumed<ReadingRow>("n3-reading").filter((row) => !row.refused);
  const done = new Set(rows.map((row) => row.id));
  await Promise.all(all.filter((item) => !done.has(item.id)).map(async ({ id, sampleCase, sample }) => {
    const { negotiation } = sampleCase;
    try {
      const { decision, reading, judgeModel } = await paced(() => judgeMessage({ negotiation, progress: sampleProgress(sample.state, negotiation), history: sampleHistory(sample.state, sampleCase), message: sample.text, phase: "simulation", sessionId: crypto.randomUUID() }, { ...options, admitReply: async (model) => admission(model) }));
      const got = { acknowledged: decision.acknowledged !== null, release: decision.release, offer: decision.offer, mistake: decision.mistake?.kind ?? null };
      const wrong = Object.entries(sample.expected).filter(([key, value]) => got[key as keyof typeof got] !== value).map(([key]) => key);
      rows.push({ id, ...sample, got, wrong, reading, judgeModel });
    } catch (error) {
      rows.push({ id, wrong: ["error"], refused: waitedTooLong(error), error: String(error) });
    }
    report("n3-reading", rows);
  }));
  return rows;
}

describe.skipIf(!LIVE)("medição da etapa 1 do Nível 3", () => {
  beforeEach(() => waitForProvider());
  afterEach(() => vi.unstubAllGlobals());
  it("grupo:casos gera os casos das três empresas", async () => {
    useOnlyProvider("nvidia");
    // Saved after each case: the provider may stop answering halfway, and the next run goes on from here.
    const rows = resumed<CaseRow>("n3-cases").filter((row) => row.negotiation || !row.refused);
    const done = new Set(rows.map((row) => `${row.company}-${row.index}`));
    await Promise.all(COMPANY_IDS.map(async (company) => {
      for (let index = 0; index < CASES_PER_COMPANY; index += 1) {
        if (done.has(`${company}-${index}`)) continue;
        rows.push(await createRow(company, index, rows.flatMap((row) => (row.company === company ? row.opening ?? [] : []))));
        report("n3-cases", rows);
      }
    }));
    console.log(`casos ${rows.filter((row) => row.negotiation).length}/${rows.length}`);
    expect(rows.length).toBe(COMPANY_IDS.length * CASES_PER_COMPANY);
  }, 3_000_000);

  it("grupo:leitura avalia as mensagens escritas", async () => {
    useOnlyProvider("nvidia");
    const rows = await readSamples();
    console.log(`leitura ${rows.filter((row) => !row.wrong.length).length}/${rows.length}, recusadas ${rows.filter((row) => row.refused).length}`);
  }, 3_000_000);

  it("grupo:falas responde a mensagens de um vendedor de verdade", async () => {
    useOnlyProvider("nvidia");
    const cases = usable();
    const rows = await Promise.all(NEGOTIATION_SELLER_SETS.map(async (set, setIndex) => {
      const own = cases.filter((row) => row.company === set.company);
      const match = newMatch(own[setIndex % own.length]);
      const turns = [];
      for (const message of set.messages) turns.push(await play(match, message));
      return { company: set.company, opening: match.item.opening, disc: match.item.persona.persona.disc, negotiation: match.item.negotiation, turns };
    }));
    report("n3-replies", rows);
    const times = rows.flatMap((row) => row.turns.flatMap((turn) => turn.firstTextMs ?? []));
    console.log(`falas ${times.length}/40, até 5 s: ${times.filter((ms) => ms <= 5_000).length}, até 12 s: ${times.filter((ms) => ms <= 12_000).length}`);
  }, 3_000_000);

  it("grupo:boas-conversas um bom vendedor joga até o fim", async () => {
    useOnlyProvider("nvidia");
    const cases = usable();
    const chosen = COMPANY_IDS.flatMap((company) => cases.filter((row) => row.company === company).slice(-4));
    // Ideas in one conversation out of three: they are read, not counted, and each one costs a call.
    const rows = await Promise.all(chosen.map((item, index) => attempt(playWith(item, GOOD_SELLER, index % 3 === 0))));
    report("n3-good", rows);
    console.log(`vitórias ${rows.filter((row) => row.outcome === "won").length}/${rows.length}`);
  }, 3_000_000);

  it("grupo:insistentes quem só insiste não vence", async () => {
    useOnlyProvider("nvidia");
    const cases = usable();
    // Two are enough: the server never lets a match be won before the reason is told, and the unit tests cover it.
    const chosen = cases.filter((_, index) => index === 0 || index === cases.length - 1);
    const rows = await Promise.all(chosen.map((item) => attempt(playWith(item, PUSHY_SELLER, false))));
    report("n3-pushy", rows);
    console.log(`vitórias ${rows.filter((row) => row.outcome === "won").length}/${rows.length}`);
  }, 3_000_000);
});
