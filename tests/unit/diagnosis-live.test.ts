// @vitest-environment node
import "./support/ai-quota-mocks";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { demoTenantConfig } from "@/constants/demo";
import { LEVEL_ONE_BUYER_ROLES, LEVEL_ONE_CONSUMER_ROLES } from "@/constants/personas";
import { MAX_SELLER_QUESTIONS } from "@/constants/pedagogy";
import { reviewDiagnosis } from "@/helpers/game/diagnosis-review";
import { completedStages, conversationMoment, includesText } from "@/helpers/game/lead-case";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario, drawIcpSegment } from "@/helpers/game/scenarios";
import { generateLeadCase, generateLeadReply, judgeDiagnosis } from "@/lib/ai/diagnosis";
import type { Company } from "@/helpers/ai/diagnosis-prompts";
import { classifyMessage } from "@/lib/ai/lead-conversation";
import { buildAdminActor } from "./support/actors";
import { SAMPLE_CASES } from "./support/diagnosis-samples";
import { useOnlyProvider } from "./support/live-usage";
import { SELLER_QUESTION_SETS } from "./support/seller-questions";
import type { LeadCase, PedagogyScenario } from "@/types/pedagogy";
import type { SimulationHistoryMessage, TenantConfig } from "@/types/domain";
import type { SimulationPersonaContext } from "@/types/simulation";

// Stage 1 measurement with the real provider. Skipped unless RUN_DIAGNOSIS_LIVE=true; only the reports keep results.
const LIVE = process.env.RUN_DIAGNOSIS_LIVE === "true";
const REPORT_DIR = process.env.DIAGNOSIS_REPORT_DIR ?? "";
const CASES_PER_COMPANY = Number(process.env.DIAGNOSIS_CASES ?? 10);
const actor = buildAdminActor();
const admission = (model: string) => ({ turnId: "live", attemptId: crypto.randomUUID(), model });
const options = { actor, admitFallback: async (model: string) => admission(model) };

type CompanyId = "real" | "demo" | "clinic";
const CLINIC: Company & Pick<TenantConfig, "icpCriteria"> = {
  market: "Odontologia", idealCustomerProfile: "Adultos que cuidam do sorriso e da saúde da boca",
  productPainPoints: ["Dor de dente", "Dentes manchados", "Medo de ir ao dentista"], decisionCriteria: ["Preço", "Confiança no dentista"],
  averageTicket: 900, icpCriteria: { segments: ["B2C"], size: null, redFlags: [] },
};
function companies(): Record<CompanyId, Company & Pick<TenantConfig, "icpCriteria">> {
  // A missing file fails the run: measuring the demo twice would pass for three companies.
  return { demo: demoTenantConfig, clinic: CLINIC, real: JSON.parse(readFileSync(process.env.DIAGNOSIS_COMPANY_FILE ?? "", "utf8")) };
}

// Calls start 2 s apart, across every concurrent group of work.
let nextStart = 0;
async function paced<T>(run: () => Promise<T>): Promise<T> {
  const at = Math.max(Date.now(), nextStart);
  nextStart = at + 2_000;
  await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
  return run();
}

function report(name: string, data: unknown) {
  if (!REPORT_DIR) return;
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(path.join(REPORT_DIR, `${name}.json`), JSON.stringify(data, null, 2));
}
const saved = <T>(name: string): T => JSON.parse(readFileSync(path.join(REPORT_DIR, `${name}.json`), "utf8")) as T;

type Generated = { company: CompanyId; index: number; requestFits: boolean; pain: string; leadCase: LeadCase; opening: string; scenario: PedagogyScenario; persona: SimulationPersonaContext; model: string; ms: number };
type CaseRow = Partial<Generated> & { company: CompanyId; index: number; error?: string; repeated?: boolean };

async function createRow(company: CompanyId, index: number, recent: string[]): Promise<CaseRow> {
  const config = companies()[company];
  const seed = `${company}-${index}-${Date.now()}`;
  const segment = drawIcpSegment({ seed, mismatch: false, tenantConfig: config }) ?? "B2B";
  const pain = config.productPainPoints[index % config.productPainPoints.length];
  const lead = buildLeadIdentity({ seed, levelId: 2, roles: segment === "B2C" ? LEVEL_ONE_CONSUMER_ROLES : LEVEL_ONE_BUYER_ROLES });
  const persona = buildSimulationPersonaContext({ seed, levelId: 2, phase: "simulation", lead });
  const scenario = createPedagogyScenario({ seed, levelId: 2, phase: "simulation", tenantConfig: config, createdAt: "2026-12-24T12:00:00Z", contact: lead, qualifiedLead: { segment } });
  const requestFits = index % 2 === 0;
  let started = 0;
  try {
    const result = await paced(() => (started = Date.now(), generateLeadCase({ company: config, pain, requestFits, recentOpenings: recent.slice(-3), scenario, personaContext: persona, sessionId: seed }, { actor })));
    return { company, index, requestFits, pain, leadCase: result.leadCase, opening: result.openingText, scenario, persona, model: result.model, ms: Date.now() - started,
      repeated: recent.some((opening) => includesText(opening, result.openingText)) };
  } catch (error) {
    return { company, index, requestFits, pain, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) };
  }
}

const reply = (item: Generated, history: SimulationHistoryMessage[], message: string) => paced(() => generateLeadReply(
  { leadCase: item.leadCase, scenario: item.scenario, history, message, sessionId: crypto.randomUUID() },
  { actor, personaContext: item.persona, revealedFactIds: [], admitReply: async (model) => admission(model) }));

const usable = () => saved<CaseRow[]>("cases").filter((row): row is Generated => Boolean(row.leadCase));

const sellerSchema = z.object({ message: z.string().trim().min(1).max(600) }).strict();
async function sellerSays(system: string, history: SimulationHistoryMessage[]) {
  const prompt = JSON.stringify(history.map(({ role, content }) => ({ de: role === "assistant" ? "cliente" : "você", texto: content })));
  const result = await paced(() => classifyMessage({ schema: sellerSchema, system, prompt, sessionId: crypto.randomUUID() }, options));
  return result.intents.message;
}
// The player sees the three stages on the panel, so the simulated seller knows them too.
const SELLER = "Você é um vendedor iniciante no WhatsApp tentando entender do que o cliente precisa. Na tela você vê três assuntos a cobrir: como é hoje (o que ele tem, usa ou faz), o que atrapalha (quando o problema aparece e o que já tentou) e o que ele quer conseguir. Faça uma pergunta por vez, curta, sobre um assunto que ainda falta, sem repetir. Não pergunte preço, marca, dados pessoais nem agenda. Não ofereça nada. Responda só com o JSON.";
const WRITER = "Você é o vendedor. Escreva em até 600 caracteres do que o cliente precisa e por quê, citando o que ele contou. Responda só com o JSON.";

describe.skipIf(!LIVE)("medição da etapa 1", () => {
  it("grupo:casos gera os casos das três empresas", async () => {
    useOnlyProvider("nvidia");
    const rows = (await Promise.all((["real", "demo", "clinic"] as const).map(async (company) => {
      const done: CaseRow[] = [];
      for (let index = 0; index < CASES_PER_COMPANY; index += 1) done.push(await createRow(company, index, done.flatMap((row) => row.opening ?? [])));
      return done;
    }))).flat();
    report("cases", rows);
    expect(rows.length).toBe(3 * CASES_PER_COMPANY);
  }, 600_000);

  it("grupo:leitor quem lê só as pistas chega à necessidade", async () => {
    useOnlyProvider("nvidia");
    const rows = await Promise.all(usable().map(async (item) => {
      const facts = item.leadCase.clues.map((clue) => clue.fact).join(" ");
      const text = await sellerSays("Leia os fatos que um cliente contou. Escreva, em terceira pessoa, o que ele precisa comprar ou contratar e por quê. Não fale com o cliente nem faça perguntas. Responda só com o JSON.", [{ role: "assistant", content: facts }]);
      const { judgement } = await paced(() => judgeDiagnosis({ leadCase: item.leadCase, history: [{ role: "assistant", content: item.opening }, { role: "assistant", content: facts }], diagnosis: text, sessionId: crypto.randomUUID() }, options));
      return { company: item.company, index: item.index, need: item.leadCase.need, facts, text, ok: judgement.conclusion === "matches" };
    }));
    report("reader", rows);
    console.log(`leitor ${rows.filter((row) => row.ok).length}/${rows.length}`);
  }, 600_000);

  it("grupo:perguntas perguntas de um vendedor de verdade", async () => {
    useOnlyProvider("nvidia");
    const cases = usable();
    const rows = await Promise.all(SELLER_QUESTION_SETS.map(async (set, setIndex) => {
      const item = cases.filter((row) => row.company === set.company)[setIndex === 3 ? 1 : 0];
      const history: SimulationHistoryMessage[] = [{ role: "assistant", content: item.opening }];
      const turns = [];
      for (const question of set.questions) {
        const result = await reply(item, history, question).catch((error: Error) => ({ leadReplyText: `ERRO ${error.message}`, toldClues: [], model: "" }));
        turns.push({ question, answer: result.leadReplyText, told: result.toldClues, model: result.model });
        history.push({ role: "user", content: question }, { role: "assistant", content: result.leadReplyText });
      }
      return { company: set.company, opening: item.opening, clues: item.leadCase.clues, need: item.leadCase.need, turns };
    }));
    report("questions", rows);
  }, 600_000);

  it("grupo:conversas conversas inteiras com diagnóstico", async () => {
    useOnlyProvider("nvidia");
    const cases = usable();
    const chosen = (["real", "demo", "clinic"] as const).flatMap((company) => cases.filter((row) => row.company === company).slice(2, 6));
    const rows = await Promise.all(chosen.map(async (item) => {
      const history: SimulationHistoryMessage[] = [{ role: "assistant", content: item.opening }];
      const told = new Map<string, string>();
      let questions = 0;
      try {
        while (conversationMoment({ completed: completedStages(item.leadCase.clues, new Set(told.keys())).length, questions }) === "conversation" && questions < MAX_SELLER_QUESTIONS) {
          const message = await sellerSays(SELLER, history);
          const result = await reply(item, history, message);
          for (const clue of result.toldClues) if (!told.has(clue.clueId)) told.set(clue.clueId, clue.quote);
          history.push({ role: "user", content: message }, { role: "assistant", content: result.leadReplyText });
          questions += 1;
        }
        const released = completedStages(item.leadCase.clues, new Set(told.keys())).length === 3;
        const diagnosis = await sellerSays(WRITER, history);
        const { judgement } = await paced(() => judgeDiagnosis({ leadCase: item.leadCase, history, diagnosis, sessionId: crypto.randomUUID() }, options));
        const review = reviewDiagnosis({ judgement, diagnosis, need: item.leadCase.need, opening: item.opening, leadReplies: history.slice(1).filter((m) => m.role === "assistant").map((m) => m.content),
          clues: item.leadCase.clues, told: [...told].map(([clueId, quote]) => ({ clueId, quote })) });
        return { company: item.company, index: item.index, released, questions, history, told: [...told], clues: item.leadCase.clues, need: item.leadCase.need, diagnosis, judgement, review };
      } catch (error) {
        return { company: item.company, index: item.index, released: false, questions, history, error: error instanceof Error ? error.message : String(error) };
      }
    }));
    report("conversations", rows);
    console.log(`liberadas ${rows.filter((row) => row.released).length}/${rows.length}`);
  }, 600_000);

  it("grupo:vereditos julga os diagnósticos escritos", async () => {
    useOnlyProvider("nvidia");
    const rows = await Promise.all(SAMPLE_CASES.flatMap(({ leadCase, history, samples }) => samples.map(async (sample) => {
      try {
        const { judgement, model } = await paced(() => judgeDiagnosis({ leadCase, history, diagnosis: sample.text, sessionId: crypto.randomUUID() }, options));
        const review = reviewDiagnosis({ judgement, diagnosis: sample.text, need: leadCase.need, opening: history[0].content, leadReplies: history.slice(1).filter((m) => m.role === "assistant").map((m) => m.content), clues: leadCase.clues, told: [] });
        return { ...sample, ok: review.problem === sample.problem, got: review.problem, judgement, model };
      } catch (error) {
        return { ...sample, ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    })));
    report("verdicts", rows);
    console.log(`vereditos ${rows.filter((row) => row.ok).length}/${rows.length}`);
  }, 600_000);
});
