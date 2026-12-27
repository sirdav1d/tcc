import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { demoTenantConfig } from "@/constants/demo";
import { NEGOTIATION_STORIES, STORY_BRIDGES } from "@/constants/negotiation-stories";
import { LEAD_DISC_PROFILES } from "@/constants/personas";
import { reserveSaleVoice, saleVoiceIsFair } from "@/helpers/ai/opportunity-prompts";
import { includesText } from "@/helpers/game/lead-case";
import { formatPrice } from "@/helpers/game/level-three-progress";
import { openingExample } from "@/helpers/game/negotiation-case";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { AiUsageError } from "@/lib/ai/usage-error";
import { saleVoiceSchema } from "@/lib/validation/simulation";
import { buildAdminActor } from "./support/actors";
import { leadCase } from "./support/lead-case";
import { negotiation } from "./support/negotiation";
import type { SaleSkeleton, SaleVoice } from "@/types/pedagogy";

const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));

const usage = { inputTokens: 10, outputTokens: 5 };
const actor = buildAdminActor();
const persona = buildSimulationPersonaContext({ seed: "n4", levelId: 4, phase: "simulation", lead: buildLeadIdentity({ seed: "n4", levelId: 4 }) });
const scenario = createPedagogyScenario({ seed: "n4", levelId: 4, phase: "simulation", tenantConfig: demoTenantConfig, contact: { name: "Ana", role: "Cliente" }, qualifiedLead: { segment: "B2C" } });

const offer = { product: "", price: 1600, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" };
const skeleton: SaleSkeleton = {
  icp: { criteria: { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800"] }, segment: "B2C", size: null, failing: null, answers: { budget: "R$ 1.480", delivery: "duas semanas" } },
  leadCase, negotiation: { ...negotiation, offer },
  facts: { budget: 1480, decider: "Decido junto com a minha irmã Patrícia", deadlineDays: 14 },
  pain: "Não consegue rodar jogos em alta resolução",
};
const about = (over: Partial<SaleSkeleton["negotiation"]>): SaleSkeleton => ({ ...skeleton, negotiation: { ...skeleton.negotiation, ...over } });
const voice: SaleVoice = {
  opening: "Oi! Meus jogos em alta resolução viram uma novela. Vocês me ajudam?", objection: "Gostei, só que R$ 1.600 passou do que eu tinha pensado.",
  product: "computador para jogos", routine: "Chego em casa, ligo o jogo e fico olhando a tela congelar.", problem: "Trava no meio da partida!", impact: "Ontem perdi a final por causa disso.", closing: { won: "Fechado, pode seguir.", lost: "Vou deixar para depois." },
};
const isFair = (over: Partial<SaleVoice>, from = skeleton, used: string[] = []) => saleVoiceIsFair({ ...voice, ...over }, from, used);

const written = ({ opening, ...rest }: SaleVoice) => ({ leadReplyText: opening, ...rest });
const streamed = (output: Record<string, unknown>) => ({ partialOutputStream: (async function* () { /* no partials */ })(), output: Promise.resolve(output), totalUsage: Promise.resolve(usage) });
const generateVoice = async (recentOpenings: string[] = []) => {
  const { generateSaleVoice } = await import("@/lib/ai/opportunity-voice");
  return generateSaleVoice({ skeleton, market: "Computadores", recentOpenings, scenario, personaContext: persona, sessionId: "s" }, { actor });
};

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("o problema escrito pela IA", () => {
  const tells = (problem: string) => isFair({ problem });
  it.each(["Trava no meio da partida! 😩", "Fecha sozinho.", "Fica lento quando abro dois programas."])("aceita o que dá errado: %s", (problem) => expect(tells(problem)).toBe(true));
  it.each(["Trava, e eu perco a partida.", "Ontem travou no meio da partida."])("recusa o problema que já conta a perda ou o dia: %s", (problem) => expect(tells(problem)).toBe(false));
  it.each(["Semana passada perdi uma hora de edição.", "Perco a tarde esperando 😩"])("aceita o impacto, com um exemplo: %s", (impact) => expect(isFair({ impact })).toBe(true));
  it.each([["o problema de novo", voice.problem!], ["data que ainda vai chegar", "Vou perder a final na semana que vem."], ["o que resolveria", "Perco a tarde, por isso quero um com garantia."], ["o exemplo do texto", "Ontem molhou o armário inteiro."]])(
    "recusa o impacto com %s", (_, impact) => expect(isFair({ impact })).toBe(false));
  it.each([
    ["data que ainda vai chegar", "Trava, e tenho uma final na semana que vem."], ["dia da semana que ainda vem", "Trava, e preciso entregar um vídeo até sexta."], ["dinheiro da compra", "Trava, e só posso gastar R$ 900 nisso."], ["o que resolveria", "Trava sempre, por isso quero um com garantia."],
    ["o exemplo do texto", "Pinga a noite toda e molhou o armário."], ["uma pergunta", "Trava toda hora, vocês consertam?"], ["o que a rotina já disse", voice.routine], ["um texto longo", "Trava ".repeat(41).trim()],
  ])("recusa %s", (_, problem) => expect(tells(problem)).toBe(false));
  it("exige a pista do dinheiro quando o que resolve é o parcelamento ou o desconto", () => {
    const paying = about({ conditions: [{ id: "x", text: "parcelamento em até 10x sem juros" }, ...skeleton.negotiation.conditions.slice(1)], answerId: "x" });
    expect(isFair({ impact: "Ontem perdi a final." }, paying)).toBe(false);
    expect(isFair({ impact: "Já gastei com conserto e continua igual." }, paying)).toBe(true);
  });
  it("quem compra para a empresa não fala de lazer", () => {
    const company = { ...skeleton, icp: { ...skeleton.icp, segment: "B2B" as const } };
    expect(isFair({ routine: "Faço planilhas e jogo para descontrair." }, company)).toBe(false);
    expect(isFair({ routine: "Faço planilhas e relatórios no Excel." }, company)).toBe(true);
  });
  it("recusa o motivo que só vem depois da objeção", () => expect(tells(skeleton.negotiation.reason)).toBe(false));
});

describe("voz do caso escrita pela IA", () => {
  it("vem de uma chamada só, sem segunda leitura", async () => {
    stream.mockReturnValue(streamed(written(voice)));
    expect(await generateVoice()).toMatchObject({ voice, model: "primary" });
    expect(stream).toHaveBeenCalledTimes(1);
    expect(generate).not.toHaveBeenCalled();
  });
  it.each([
    ["a abertura conta o orçamento", { opening: "Oi! Meus jogos travam e tenho R$ 1.480. Vocês me ajudam?" }],
    ["o produto vem sem acento", { product: "estacao de edicao" }],
    ["a objeção pergunta", { objection: "R$ 1.600? Tem como melhorar?" }],
  ])("passa para o próximo modelo quando %s", async (_, over) => {
    stream.mockImplementation(({ model }) => streamed(written(model === "primary" ? { ...voice, ...over } : voice)));
    expect(await generateVoice()).toMatchObject({ voice, model: "fallback" });
  });
  it("tira do problema a perda que a IA emendou, sem gastar outro modelo", async () => {
    stream.mockReturnValue(streamed(written({ ...voice, problem: `${voice.problem} Ontem perdi tudo.` })));
    expect(await generateVoice()).toMatchObject({ voice, model: "primary" });
  });
  it("recusa a abertura já usada e o exemplo do prompt", async () => {
    stream.mockReturnValue(streamed(written(voice)));
    await expect(generateVoice([voice.opening])).rejects.toThrow();
    stream.mockReturnValue(streamed(written({ ...voice, objection: openingExample("Preço", persona.persona.disc) })));
    await expect(generateVoice()).rejects.toThrow();
  });
  it("para no limite mensal, sem tentar outro modelo", async () => {
    stream.mockImplementation(() => { throw new AiUsageError("ai-limit-reached"); });
    await expect(generateVoice()).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(stream).toHaveBeenCalledTimes(1);
  });
  it("lê a dor, a proposta e as aberturas usadas, e nunca as condições nem qual delas resolve", async () => {
    stream.mockReturnValue(streamed(written(voice)));
    await generateVoice(["Oi, abertura antiga"]);
    const { system } = stream.mock.calls[0][0];
    for (const text of [skeleton.pain, offer.payment, offer.delivery, "Oi, abertura antiga", skeleton.facts.decider, skeleton.negotiation.reason]) expect(system).toContain(text);
    for (const { text } of skeleton.negotiation.conditions) expect(system).not.toContain(text);
  });
  it("escreve primeiro a abertura e por último as despedidas, com todos os campos obrigatórios", () => {
    const { properties, required } = z.toJSONSchema(saleVoiceSchema) as { properties: Record<string, unknown>; required: string[] };
    const fields = Object.keys(properties);
    expect([fields[0], fields.at(-1)]).toEqual(["leadReplyText", "closing"]);
    expect(new Set(required)).toEqual(new Set(fields));
  });
});

describe("abertura que não conta nada além da dor", () => {
  it("aceita a dor nas palavras do lead", () => expect(isFair({})).toBe(true));
  it.each([
    ["o orçamento", "Oi! Meus jogos travam e só posso gastar pouco. Me ajudam?"],
    ["um número", "Oi! Meus jogos travam faz 3 anos. Me ajudam?"],
    ["a data", "Oi! Meus jogos travam e preciso resolver até sexta. Me ajudam?"],
    ["que é para uma empresa", "Oi! Os jogos da minha empresa travam. Me ajudam?"],
    ["que é para uso próprio", "Oi! Os jogos travam, e é para uso pessoal. Me ajudam?"],
    ["quem decide", "Oi! Eu e a Patrícia, minha irmã, sofremos com os jogos. Me ajudam?"],
    ["um fato do problema", "Oi! Já formatei e não mudou nada nos jogos. Me ajudam?"],
    ["o motivo real", "Oi! Meu notebook quebrou e tenho medo dos jogos. Me ajudam?"],
    ["a objeção", "Oi! Meus jogos travam e acho tudo caro. Me ajudam?"],
  ])("recusa quando conta %s", (_, opening) => expect(isFair({ opening })).toBe(false));
  it("deixa o lead usar as palavras que o gestor escreveu na dor", () => {
    const opening = "Olá! Minha equipe demora para vender. Vocês me ajudam?";
    expect(isFair({ opening })).toBe(false);
    expect(isFair({ opening }, { ...skeleton, pain: "Equipe que demora para vender" })).toBe(true);
  });
  it("não toma o pedido de ajuda por um fato do problema", () => {
    const clues = [{ ...leadCase.clues[0], fact: "Já tentei resolver sem ajuda e fiquei sem saber o que fazer." }];
    expect(isFair({ opening: "Oi! Meus jogos travam. Vocês ajudam a resolver?" }, { ...skeleton, leadCase: { ...leadCase, clues } })).toBe(true);
  });
});

describe("objeção que reclama do que está na proposta", () => {
  it.each([
    ["o valor", "Preço", "R$ 1.600 é caro."], ["as parcelas", "Preço", "Gostei, mas dividir em 3 vezes fica pesado."],
    ["a entrega", "Prazo de entrega", "7 dias para chegar é muito."], ["outra objeção ligada ao valor", "Já tenho fornecedor", "Já tenho fornecedor, e R$ 1.600 não compensa a troca."],
  ])("aceita %s", (_, objection, line) => expect(isFair({ objection: line }, about({ objection }))).toBe(true));
  it.each([
    ["não cita nada da proposta", "Preço", "Não era bem o que eu esperava."],
    ["cita um número que não está nela", "Preço", "R$ 1.900 é caro."],
    ["fala da entrega quando a objeção é o preço", "Preço", "7 dias para chegar é muito."],
    ["fala do preço quando a objeção é o prazo", "Prazo de entrega", "R$ 1.600 é caro."],
    ["traz duas objeções", "Preço", "R$ 1.600 é caro, e 7 dias para chegar é muito."],
    ["passa de 20 palavras", "Preço", `R$ 1.600 é caro ${"demais ".repeat(18)}`],
    ["conta o motivo real", "Preço", "R$ 1.600 é caro, e meu último notebook quebrou."],
  ])("recusa quando %s", (_, objection, line) => expect(isFair({ objection: line }, about({ objection }))).toBe(false));
  it("recusa a entrega que a proposta não traz", () => {
    const line = { objection: "Já tenho fornecedor, e a entrega demora." };
    expect(isFair(line, about({ objection: "Já tenho fornecedor" }))).toBe(true);
    expect(isFair(line, about({ objection: "Já tenho fornecedor", offer: { product: "", price: 1600 } }))).toBe(false);
  });
});

describe("o resto da voz", () => {
  it.each([
    ["o dia a dia conta uma pista", { routine: `Jogo todo dia. ${leadCase.clues[3].fact}` }],
    ["o dia a dia conta o motivo real", { routine: negotiation.reason }],
    ["a despedida pergunta", { closing: { won: "Fechado?", lost: "Tchau." } }],
    ["a despedida diz o gênero de quem compra", { closing: { won: "Fechado.", lost: "Obrigado, fica para depois." } }],
    ["uma fala tem travessão", { routine: "Jogo à noite — quase sempre." }],
  ])("é recusado quando %s", (_, over) => expect(isFair(over)).toBe(false));
});

describe("voz pronta, sem IA", () => {
  const objections = ["Preço", "Prazo de entrega", "Qualidade", "Preciso pensar", "Já tenho fornecedor"];
  const topics = ["price", "delivery", "trust", "opinion", "general"] as const;
  it.each(objections)("serve em qualquer perfil e história, com a dor na abertura: %s", (objection) => {
    const bridge = STORY_BRIDGES[topics[objections.indexOf(objection)]];
    for (const disc of LEAD_DISC_PROFILES) for (const { sign, reason } of Object.values(NEGOTIATION_STORIES).flat()) {
      const from = about({ objection, sign, reason: `${reason} ${bridge}`.trim() });
      const reserve = reserveSaleVoice(from, disc, "Computadores");
      expect(saleVoiceIsFair(reserve, from, []), `${reserve.opening} | ${reserve.objection} | ${reason}`).toBe(true);
      expect(includesText(reserve.opening, "rodar jogos em alta resolução")).toBe(true);
    }
  });
  it("cita o valor na objeção de preço e o prazo na de entrega", () => {
    for (const disc of LEAD_DISC_PROFILES) {
      expect(reserveSaleVoice(skeleton, disc, "Computadores").objection).toContain(formatPrice(1600).replace(",00", ""));
      expect(reserveSaleVoice(about({ objection: "Prazo de entrega" }), disc, "Computadores").objection).toContain("7 dias");
    }
  });
  it("fala mesmo quando a proposta não traz a entrega", () => {
    for (const disc of LEAD_DISC_PROFILES) for (const objection of objections) {
      const line = reserveSaleVoice(about({ objection, offer: { product: "", price: 1600 } }), disc, "Computadores").objection;
      expect(line).not.toMatch(/[{}]|undefined/);
    }
  });
  it("cada perfil fala e se despede do seu jeito", () => {
    const voices = LEAD_DISC_PROFILES.map((disc) => reserveSaleVoice(skeleton, disc, "Computadores"));
    for (const said of [voices.map((item) => item.opening), voices.map((item) => item.objection), voices.map((item) => item.closing.won)]) expect(new Set(said).size).toBe(4);
  });
  it("não repete a abertura recente, e responde mesmo quando todas já foram usadas", () => {
    for (const disc of LEAD_DISC_PROFILES) {
      const first = reserveSaleVoice(skeleton, disc, "Computadores").opening;
      const second = reserveSaleVoice(skeleton, disc, "Computadores", [first]).opening;
      expect(second).not.toBe(first);
      expect(reserveSaleVoice(skeleton, disc, "Computadores", [first, second]).opening).toBeTruthy();
    }
  });
});
