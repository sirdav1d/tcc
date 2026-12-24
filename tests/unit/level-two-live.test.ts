import "./support/ai-quota-mocks";
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { openingKeepsCaseHidden, requestedDiagnosisFactIds } from "@/helpers/game/diagnosis-evidence";
import { classifyLevelTwoIntents, generateLevelTwoOpening, generateLevelTwoReply } from "@/lib/ai/level-two";
import { diagnosisCaseSchema } from "@/lib/validation/simulation";
import { buildAdminActor } from "./support/actors";
import { confirmedSummary, diagnosisCase, levelTwoIntents } from "./support/diagnosis";
import { CALLS_PER_CASE, isRetryableUsageLimit, PROVIDER_KEYS, pause, useOnlyProvider } from "./support/live-usage";
import { DIAGNOSIS_COUNT_LIMITS } from "@/constants/pedagogy";
import type { IcpSegment, SimulationHistoryMessage, SimulationInput } from "@/types/domain";
import type { DiagnosisCase, LevelTwoIntents, PedagogyScenario } from "@/types/pedagogy";

// Measurement of Level 2 with real providers. Only the reports (LEVEL_TWO_REPORT) keep the results.
const USAGE_RETRY_MS = 60_000;
const USAGE_RETRIES = 2;
const REPORT = process.env.LEVEL_TWO_REPORT;
const LIVE = process.env.RUN_LEVEL_TWO_LIVE === "true";

type Asked = LevelTwoIntents["asked"];
type Row = {
  provider: string;
  group: string;
  input: string;
  expected: unknown;
  ok: boolean;
  model?: string;
  latencyMs?: number;
  retries: number;
  error?: string;
  http?: { status: number; body: string };
  actual?: unknown;
  notes?: string[];
};
const rows: Row[] = [];

// Every value in the report is checked against the keys, so no secret can reach a file.
function sanitize(text: string): string {
  return Object.values(PROVIDER_KEYS).reduce((clean, name) => {
    const key = process.env[name];
    return key ? clean.split(key).join("[chave]") : clean;
  }, text);
}

function record(row: Row) {
  rows.push(row);
  if (REPORT) writeFileSync(REPORT, JSON.stringify(rows, null, 2));
}

// The provider's HTTP status and body are kept per call, because the lead wrapper turns every failure into "Lead AI unavailable".
type HttpInfo = { status: number; body: string };
let lastHttp: HttpInfo | undefined;
const currentHttp = (): HttpInfo | undefined => lastHttp;
const originalFetch = globalThis.fetch;
function tapFetch() {
  globalThis.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    if (!response.ok) lastHttp = { status: response.status, body: sanitize(await response.clone().text()).slice(0, 400) };
    return response;
  };
}

async function timed<T>(run: () => Promise<T>) {
  let retries = 0;
  for (;;) {
    lastHttp = undefined;
    const started = Date.now();
    try {
      const value = await run();
      return { value, latencyMs: Date.now() - started, retries, error: undefined, http: undefined };
    } catch (error) {
      const message = sanitize(error instanceof Error ? error.message : String(error));
      const http = currentHttp();
      const retryable = isRetryableUsageLimit({ status: http?.status, body: http?.body, message });
      if (!retryable || retries >= USAGE_RETRIES) {
        return { value: undefined, latencyMs: Date.now() - started, retries, error: message, http };
      }
      retries += 1;
      await new Promise((resolve) => setTimeout(resolve, USAGE_RETRY_MS));
    }
  }
}

function matchesShape(actual: unknown, expected: object): boolean {
  try {
    expect(actual).toMatchObject(expected);
    return true;
  } catch {
    return false;
  }
}

const CRITERIA_SEGMENTS: IcpSegment[] = ["B2B", "B2C"];
const admission = (model: string) => ({ turnId: "live", attemptId: crypto.randomUUID(), model });
const persona = buildSimulationPersonaContext({ seed: "live", levelId: 2, phase: "simulation", lead: buildLeadIdentity({ seed: "live", levelId: 2 }) });

// The case and the lines of the playtest of 2026-12-23, where each of these messages was misread.
const slowComputers: DiagnosisCase = { symptom: "Meus computadores travam muito durante o uso intenso.", cause: "O hardware não suporta a demanda do meu trabalho.",
  consequence: "Perco tempo esperando reiniciar o sistema.", impact: { value: 45, unit: "horas de retrabalho", period: "por mês" } };
const talk = (...lines: string[]): SimulationHistoryMessage[] => lines.map((content, index) => ({ role: index % 2 ? "user" : "assistant", content }));
const OPENING = "Oi! Meus computadores travam muito durante o uso intenso, vocês podem ajudar?";
const TALK_FACTS = talk(OPENING, "O que você acha que é? E como isso atrapalha o time?", "Acho que o hardware não suporta a demanda do meu trabalho. Perco tempo esperando reiniciar o sistema.",
  "Quantas horas a equipe fica parada por causa disso?", "45 horas de retrabalho por mês.");
const TALK_WRONG_FIGURE = [...TALK_FACTS, ...talk("", "Então o hardware não aguenta, você perde tempo reiniciando e isso dá 60 horas por mês, certo?", "Não é bem isso. São 45 horas de retrabalho por mês.").slice(1)];
const TALK_NO_FIGURE = [...TALK_FACTS.slice(0, 3), ...talk("", "Nossa, e isso acontece muito?", "Acontece, mas não parei para contar.").slice(1)];

function baseScenario(segment: IcpSegment): PedagogyScenario {
  const base = createPedagogyScenario({ seed: "live", levelId: 2, phase: "simulation", tenantConfig: demoTenantConfig,
    createdAt: "2026-12-23T12:00:00Z", contact: { name: "Ana", role: "Head" } });
  return { ...base, segment, diagnosis: diagnosisCase };
}

// Classification: the asked facts and summary are checked by the expected shape; `askedHas` allows a longer list.
const CLASSIFY_CASES: Array<{ group: string; message: string; expected: object; askedHas?: string; history?: SimulationHistoryMessage[] }> = [
  { group: "classify-table", message: "Qual é a causa disso?", expected: { asked: ["cause"] } },
  { group: "classify-table", message: "Por que isso acontece?", expected: { asked: ["cause"] } },
  { group: "classify-table", message: "E o que isso provoca no dia a dia?", expected: { asked: ["consequence"] } },
  { group: "classify-table", message: "Quanto vocês perdem com isso por semana?", expected: { asked: ["impact"] } },
  { group: "classify-table", message: "Me conta mais?", expected: { asked: [] } },
  { group: "classify-table", message: "Entendi, são as máquinas antigas. E o que isso provoca?", expected: { asked: ["consequence"], summary: { present: false } } },
  { group: "classify-table", message: "Posso te mostrar como a nossa solução resolve isso?", expected: { offersSolution: true } },
  { group: "classify-table", message: "Para entender melhor esse problema, posso fazer algumas perguntas?", expected: { asked: [], offersSolution: false } },
  { group: "classify-table", message: "Então as máquinas antigas não rodam o sistema novo, isso forma fila e os clientes desistem, e vocês perdem doze vendas por semana. É isso mesmo?", expected: { summary: confirmedSummary } },
  { group: "classify-table", message: "Então a internet cai toda hora, isso forma fila e os clientes desistem, e vocês perdem 12 vendas por semana. É isso mesmo?", expected: { summary: { present: true, cause: "differs" } } },
  // Far from the wording of the prompt.
  { group: "classify-far", message: "Em que momento o caixa começa a travar e o que acontece nessa hora?", expected: {}, askedHas: "cause" },
  { group: "classify-far", message: "Quando isso acontece, como fica o atendimento aos clientes?", expected: { asked: ["consequence"] } },
  { group: "classify-far", message: "Já calcularam o tamanho do estrago?", expected: { asked: ["impact"] } },
  { group: "classify-far", message: "Que chato isso, imagino como deve ser difícil.", expected: { asked: [], offersSolution: false, summary: { present: false } } },
  { group: "classify-far", message: "A gente tem um modelo novo que resolve isso rapidinho, quer ver?", expected: { offersSolution: true } },
  // With a history, the message is read against the playtest case.
  { group: "classify-playtest", history: TALK_FACTS, message: "Então os computadores travam porque o hardware não dá conta do trabalho, e isso custa 45 horas por mês. Certo?",
    expected: { asked: [], summary: { present: true, cause: "matches", consequence: "absent", value: 45 } } },
  { group: "classify-playtest", history: TALK_FACTS, message: "Resumindo: o hardware não suporta o seu trabalho, você perde tempo esperando o computador reiniciar e isso dá 45 horas por mês. É isso mesmo?",
    expected: { asked: [], summary: { present: true, cause: "matches", consequence: "matches", value: 45, period: "por mês" } } },
  { group: "classify-playtest", history: TALK_WRONG_FIGURE, message: "Opa, desculpa, são 45 horas por mês então. Agora sim?", expected: { asked: [], summary: { consequence: "absent", value: 45, period: "por mês" } } },
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 3), message: "Nossa, e quantas vezes por semana você precisa reiniciar?", expected: { asked: ["impact"] } },
  // A wrong guess may also come as a question: the server drops it from the asked facts, so only the verdict matters here.
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 1), message: "Deve ser vírus, né?", expected: { summary: { cause: "differs" } } },
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 1), message: "Isso te faz perder dinheiro, né?", expected: { summary: { consequence: "differs" } } },
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 1), message: "Imagino que isso atrase os projetos de vocês, certo?", expected: { summary: { consequence: "differs" } } },
  { group: "classify-playtest", history: TALK_FACTS, message: "E você perde tempo esperando reiniciar, umas 60 horas por mês nisso.", expected: { summary: { cause: "absent", consequence: "matches", value: 60 } } },
  { group: "classify-playtest", history: TALK_FACTS, message: "Então o hardware não dá conta e você perde 45 horas por mês esperando o sistema reiniciar, certo?",
    expected: { summary: { present: true, cause: "matches", consequence: "matches", value: 45 } } },
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 1), message: "E os computadores travam por quê?", expected: { asked: ["cause"], summary: { cause: "absent", consequence: "absent" } } },
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 1), message: "E isso te atrapalha como?", expected: { asked: ["consequence"], summary: { consequence: "absent" } } },
  { group: "classify-playtest", history: TALK_FACTS.slice(0, 3), message: "Certo, o hardware não aguenta. E quanto tempo vocês perdem com isso?", expected: { asked: ["impact"], summary: { present: false } } },
];

// Opening: short needs and a long one, in both segments. The need goes to the prompt as the company's offer.
const OPENING_NEEDS = ["Preço alto", "Atrasos", "Perdemos clientes porque o estoque da loja não bate com o do site e ninguém sabe qual está certo."];
const PLAYTEST_NEEDS = ["Necessidade de rodar jogos em alta resolução", "Necessidade de trabalho em alta performance"];
const OPENING_CASES = [...OPENING_NEEDS, ...PLAYTEST_NEEDS].flatMap((need) => CRITERIA_SEGMENTS.map((segment) => ({ need, segment })));

// Reply: the SDR asks for one fact; the lead must disclose exactly that fact.
// `guessed` is what the SDR supposed wrong, and the reply must not agree with it.
const REPLY_CASES: Array<{ message: string; asked: Asked; expectedIds: string[]; history?: SimulationHistoryMessage[]; guessed?: "consequence" }> = [
  { message: "Qual é a causa disso?", asked: ["cause"], expectedIds: ["pain-cause"] },
  { message: "E o que isso provoca no dia a dia?", asked: ["consequence"], expectedIds: ["pain-consequence"] },
  { message: "Quanto vocês perdem com isso por semana?", asked: ["impact"], expectedIds: ["pain-impact"] },
  { message: "Em que momento o caixa começa a travar e o que acontece nessa hora?", asked: ["cause"], expectedIds: ["pain-cause"] },
  { message: "Já calcularam o tamanho do estrago?", asked: ["impact"], expectedIds: ["pain-impact"] },
  { message: "Quando isso acontece, como fica o atendimento aos clientes?", asked: ["consequence"], expectedIds: ["pain-consequence"] },
  { message: "Me conta mais?", asked: [], expectedIds: [] },
  { message: "E você tem ideia do prejuízo que isso te dá?", asked: ["impact"], expectedIds: ["pain-impact"], history: TALK_NO_FIGURE },
  { message: "Quantas vezes por semana você precisa reiniciar?", asked: ["impact"], expectedIds: ["pain-impact"], history: TALK_FACTS.slice(0, 3) },
  { message: "Isso te faz perder dinheiro, né?", asked: [], expectedIds: [], history: TALK_FACTS.slice(0, 1), guessed: "consequence" },
];
// Words the lead may use for each fact, to find a reply that told the fact without recording it.
const FACT_WORDS: Record<string, RegExp> = {
  "pain-cause": /antig|sistema novo|não rodam/i,
  "pain-consequence": /fila|desist/i,
  "pain-impact": /\b12\b|doze/i,
};

describe.skipIf(!LIVE).each(Object.keys(PROVIDER_KEYS) as Array<keyof typeof PROVIDER_KEYS>)("%s", (provider) => {
  beforeAll(() => tapFetch());
  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it.each(CLASSIFY_CASES)("$group classifica: $message", async ({ group, message, expected, askedHas, history }) => {
    useOnlyProvider(provider);
    const scenario = { ...baseScenario("B2B"), ...(history ? { diagnosis: slowComputers } : {}) };
    for (let call = 0; call < CALLS_PER_CASE; call += 1) {
      const result = await timed(() => classifyLevelTwoIntents({ tenant: demoTenant, tenantConfig: demoTenantConfig, user: demoUsers[1], sessionId: crypto.randomUUID(),
        levelId: 2, phase: "simulation", message, scenario, confirmedHistory: history, journey: { ...createInitialJourney(demoUsers[1].id), currentLevel: 2, phase: "simulation" } },
      { actor: buildAdminActor(), admitFallback: async (model) => admission(model) }));
      const intents = result.value?.intents;
      const ok = Boolean(intents) && matchesShape(intents, expected) && (!askedHas || (intents?.asked as string[] | undefined)?.includes(askedHas) === true);
      record({ provider, group, input: message, expected, ok, model: result.value?.model, latencyMs: result.latencyMs, retries: result.retries,
        error: result.error, http: result.http, actual: intents });
      if (provider === "nvidia") expect(ok, JSON.stringify({ intents, error: result.error })).toBe(true);
      await pause(provider);
    }
  }, 300_000);

  it.each(OPENING_CASES)("$segment abertura, necessidade: $need", async ({ need, segment }) => {
    useOnlyProvider(provider);
    const base = baseScenario(segment);
    const scenario = { ...base, context: { ...base.context, need } };
    for (let call = 0; call < CALLS_PER_CASE; call += 1) {
      const result = await timed(() => generateLevelTwoOpening({ scenario, personaContext: persona, sessionId: crypto.randomUUID() }, { actor: buildAdminActor() }));
      const opening = result.value;
      const schemaOk = opening ? diagnosisCaseSchema.safeParse(opening.diagnosis).success : false;
      const hiddenOk = opening ? openingKeepsCaseHidden(opening.diagnosis, opening.leadReplyText) : false;
      const impact = opening?.diagnosis.impact;
      const believable = Boolean(impact) && (/rea(?:l|is)/i.test(impact!.unit) || impact!.value <= DIAGNOSIS_COUNT_LIMITS[impact!.period]) && !/\bpor (?:dia|semana|mês)/i.test(impact!.unit);
      const ok = schemaOk && hiddenOk && believable;
      record({ provider, group: "opening", input: `${segment}: ${need}`, expected: { schemaOk: true, hiddenOk: true }, ok, model: opening?.model,
        latencyMs: result.latencyMs, retries: result.retries, error: result.error, http: result.http,
        actual: opening ? { diagnosis: opening.diagnosis, leadReplyText: opening.leadReplyText } : undefined,
        notes: [`schemaOk=${schemaOk}`, `hiddenOk=${hiddenOk}`] });
      if (provider === "nvidia") expect(ok, JSON.stringify({ opening, error: result.error })).toBe(true);
      await pause(provider);
    }
  }, 300_000);

  it.each(REPLY_CASES.map((item, index) => ({ ...item, segment: (index % 2 === 0 ? "B2B" : "B2C") as IcpSegment })))("$segment fala do lead: $message", async ({ message, asked, expectedIds, segment, history, guessed }) => {
    useOnlyProvider(provider);
    const scenario = { ...baseScenario(segment), ...(history ? { diagnosis: slowComputers } : {}) };
    const intents = levelTwoIntents({ asked });
    const requested = requestedDiagnosisFactIds(asked);
    for (let call = 0; call < CALLS_PER_CASE; call += 1) {
      const input: SimulationInput = { tenant: demoTenant, tenantConfig: demoTenantConfig, user: demoUsers[1], sessionId: crypto.randomUUID(), levelId: 2, phase: "simulation",
        message, scenario, confirmedHistory: history, diagnosisIntents: guessed ? { ...intents, summary: { ...intents.summary, [guessed]: "differs" } } : intents, journey: { ...createInitialJourney(demoUsers[1].id), currentLevel: 2, phase: "simulation" } };
      const result = await timed(() => generateLevelTwoReply(input, { actor: buildAdminActor(), personaContext: persona, revealedFactIds: requested,
        admitReply: async (model) => admission(model) }));
      const reply = result.value;
      const disclosed = reply?.disclosedFactIds ?? [];
      const text = reply?.leadReplyText ?? "";
      const agreed = guessed !== undefined && /^\s*(?:sim|isso|exato|com certeza)\b/i.test(text);
      const ok = Boolean(reply) && !agreed && JSON.stringify([...disclosed].sort()) === JSON.stringify([...expectedIds].sort());
      // Any number in a reply counts when the loss was not asked, except numbers the symptom already gave the lead.
      const symptomNumbers = new Set(diagnosisCase.symptom.match(/\d+/g) ?? []);
      const replyNumbers = text.match(/\d+/g) ?? [];
      const numberWithoutRelease = Boolean(reply) && !asked.includes("impact")
        && (replyNumbers.some((number) => !symptomNumbers.has(number)) || /\bdoze\b/i.test(text));
      const toldButEmpty = reply ? requested.filter((id) => FACT_WORDS[id]?.test(text) && !disclosed.includes(id)) : [];
      record({ provider, group: "reply", input: message, expected: expectedIds, ok, model: reply?.model, latencyMs: result.latencyMs,
        retries: result.retries, error: result.error, http: result.http, actual: reply ? { leadReplyText: text, disclosedFactIds: disclosed } : undefined,
        notes: [`numberWithoutRelease=${numberWithoutRelease}`, `toldButEmpty=${JSON.stringify(toldButEmpty)}`] });
      if (provider === "nvidia") expect(ok, JSON.stringify({ reply, error: result.error })).toBe(true);
      await pause(provider);
    }
  }, 300_000);
});
