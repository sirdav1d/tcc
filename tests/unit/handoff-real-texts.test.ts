import { describe, expect, it } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { DECIDES_ALONE, SHARED_DECIDERS } from "@/constants/opportunity-stories";
import { reviewCrm, reviewReport } from "@/helpers/game/handoff-review";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import type { CrmFieldId, DiagnosisReview, NegotiationCase, PedagogyScenario, SaleFacts } from "@/types/pedagogy";

// Reports and CRM notes as sellers write them: in a hurry, shortened, with typos, in one line. In the challenge one refusal ends the match, so
// a good one that is refused here is a match a seller loses unfairly.
type Company = { scenario: PedagogyScenario; lead: string[] };
type CompanyInput = {
  market: string; pains: string[]; segment: "B2B" | "B2C"; facts: SaleFacts; answers: string[]; clues: [string, string, string]; objectionLine: string;
  negotiation: Pick<NegotiationCase, "objection" | "reason" | "conditions" | "answerId" | "offer">;
};
function company({ market, pains, segment, facts, answers, clues, objectionLine, negotiation }: CompanyInput): Company {
  const stages = ["today", "obstacle"] as const;
  const tenantConfig = { ...demoTenantConfig, market, productPainPoints: pains };
  return {
    scenario: {
      ...createPedagogyScenario({ seed: market, levelId: 5, phase: "boss", tenantConfig, contact: { name: "Renata Vieira", role: "Cliente" } }),
      icp: { criteria: { segments: [segment], size: null, redFlags: [] }, segment, size: null, failing: null },
      leadCase: {
        complaint: `${pains[0]}.`, request: `ajuda na área de ${market}`, requestFits: true, need: pains[0], reason: clues.join(" "), closing: { ready: "", closed: "" },
        clues: stages.map((stage, at) => ({ id: `${stage}-1`, stage, fact: clues[at], topic: "", question: "", decisive: true })),
      },
      negotiation: { ...negotiation, fictional: false, routine: "", sign: "Já passei por isso.", literal: false, hints: { acknowledge: "", reason: "" }, closing: { won: "", lost: "" } },
      sale: { facts, objectionLine },
    },
    lead: [`Oi, tudo bem? ${pains[0]}. Vocês conseguem me ajudar?`, ...answers, ...clues, objectionLine, "Já passei por isso.", negotiation.reason, "Pode seguir com a proposta, por favor."],
  };
}

const COMPANIES = {
  pc: company({
    market: "Computadores", segment: "B2B", pains: ["Não consegue rodar jogos em alta resolução", "Não consegue trabalhar em alta performance"],
    facts: { budget: 1300, decider: SHARED_DECIDERS.B2B[0], deadlineDays: 10 }, answers: ["É para a empresa em que eu trabalho.", "Posso gastar R$ 1.300.", "Preciso receber em 10 dias.", "Quem decide é a diretoria da empresa."],
    clues: ["Cada vez que acontece, eu perco uma parte do dia tentando dar um jeito.", "Toda vez que eu me organizo para isso, vem outra despesa.", "Quero parar de inventar um jeitinho toda vez que isso acontece."],
    objectionLine: "Gostei da proposta, só que R$ 1.400 fica pesado para mim.",
    negotiation: {
      objection: "Preço", reason: "A empresa acabou de pagar um conserto caro, e uma parcela desse tamanho deixa o caixa no vermelho.",
      conditions: [{ id: "c1", text: "parcelamento em até 10x sem juros" }, { id: "c2", text: "garantia de 90 dias" }, { id: "c3", text: "entrega em até 48 horas" }], answerId: "c1",
      offer: { product: "proposta de computadores", price: 1400, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" },
    },
  }),
  dentist: company({
    market: "Clínica odontológica", segment: "B2C", pains: ["Tem vergonha de sorrir por causa dos dentes", "Sente dor ao mastigar"],
    facts: { budget: 3500, decider: DECIDES_ALONE, deadlineDays: 20 }, answers: ["É para uso pessoal.", "Posso gastar R$ 3.500.", "Pode ser em 20 dias.", "Quem decide sou eu."],
    clues: ["Já tive que parar no meio do que eu estava fazendo por causa disso.", "Venho adiando, porque sempre aparece outra conta na frente.", "Quero chegar no fim do dia com tudo feito, sem ter que recomeçar nada."],
    objectionLine: "Medo de sentir dor... gostei da proposta, mas R$ 3.100 me deixou em dúvida.",
    negotiation: {
      objection: "Medo de sentir dor", reason: "Tive um gasto grande em casa agora, e dividido em tão pouco pesa demais nas contas.",
      conditions: [{ id: "c1", text: "retorno gratuito em até 30 dias" }, { id: "c2", text: "parcelamento em até 12x sem juros" }, { id: "c3", text: "5% de desconto à vista" }], answerId: "c2",
      offer: { product: "tratamento", price: 3100, payment: "à vista ou em até 3 vezes no cartão" },
    },
  }),
  gym: company({
    market: "Academia", segment: "B2C", pains: ["Não consegue manter a rotina de treino", "Sente dores nas costas por ficar sentado"],
    facts: { budget: 160, decider: SHARED_DECIDERS.B2C[0], deadlineDays: 25 }, answers: ["É para uso pessoal.", "Posso gastar R$ 160.", "Quero começar em 25 dias.", "Quem decide é a família, em conjunto."],
    clues: ["No começo eu nem ligava, mas agora me atrapalha todo dia.", "Já acreditei em uma propaganda, e não era o que parecia.", "Quero resolver de uma vez, para não ter que mexer nisso de novo tão cedo."],
    objectionLine: "Já paguei e não fui... gostei da proposta, mas R$ 150 me deixou em dúvida.",
    negotiation: {
      objection: "Já paguei e não fui", reason: "Não gostei do resultado, tentei desfazer a compra e perdi tudo o que tinha pago.",
      conditions: [{ id: "c1", text: "devolução do valor em até 30 dias" }, { id: "c2", text: "plano trimestral em 3x" }, { id: "c3", text: "primeiro mês com um professor" }], answerId: "c1",
      offer: { product: "plano mensal", price: 150, payment: "à vista ou em até 2 vezes no cartão" },
    },
  }),
  agency: company({
    market: "Marketing digital", segment: "B2B", pains: ["Gasta com anúncio e não vende", "Perfil parado, sem ninguém para postar"],
    facts: { budget: 3000, decider: SHARED_DECIDERS.B2B[1], deadlineDays: 8 }, answers: ["É para a empresa em que eu trabalho.", "Posso gastar R$ 3.000.", "Preciso em 8 dias.", "Quem decide sou eu, junto com um sócio."],
    clues: ["Faz alguns meses que está assim, e só vem piorando.", "Da outra vez deixei para a última hora, e não deu tempo.", "Quero poder contar com isso na hora que eu mais preciso."],
    objectionLine: "Achei tudo muito bom... só me preocupa esperar 10 dias pela entrega.",
    negotiation: {
      objection: "Prazo de entrega", reason: "Tenho um compromisso marcado para daqui a 8 dias e preciso disso funcionando até lá.",
      conditions: [{ id: "c1", text: "início em até 3 dias" }, { id: "c2", text: "garantia de 60 dias" }, { id: "c3", text: "pagamento em até 6 parcelas" }], answerId: "c1",
      offer: { product: "plano de marketing", price: 2800, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 10 dias úteis" },
    },
  }),
};
type Name = keyof typeof COMPANIES;

const FAVOURABLE: DiagnosisReview = { approved: true, problem: null, supports: [{ diagnosisQuote: "a", leadQuote: "a" }, { diagnosisQuote: "b", leadQuote: "b" }], invented: null, missedStage: null };
const review = (name: Name, report: string, diagnosis: DiagnosisReview | null) => {
  const { scenario, lead } = COMPANIES[name];
  return reviewReport({ report, crm: [], scenario, diagnosis, leadTexts: lead });
};

const GOOD_REPORTS: Record<Name, string[]> = {
  pc: [
    "renata precisa de pc q rode jogo em alta resoluçao, perde parte do dia dando jeito. achou caro pq a empresa pagou conserto. fechou 10x s/ juros. diretoria aprova, precisa em 10 dias",
    "cliente p/ computador gamer, orçam 1300, prop 1400. travou no vlr pq o caixa ta no vermelho. parcelei 10 vezes s/juros e topou, da uns 140 por mes",
    "Quer jogar em 4K e hj nao roda. Perde tempo todo dia c/ isso, sempre vem outra despesa. Lead quente, 90% de chance! combinado parc. 10x sem juros",
    "dor: jogos n rodam. obj: preço. motivo: conserto caro + outras despesas. cond: 10x. decisor: diretoria. prazo 10d",
    "Nao consegue rodar os jogos, vive dando jeitinho. R$1.400 ficou pesado (R$ 100 a mais q o orçamento). Dez x sem juros resolveu. Ligar amanha as 10h",
    "falei 20 min c/ a renata. empresa quer trocar as maquinas q nao rodam jogo. toda vez q se organiza aparece despesa. fechamos em 10x de R$ 140, pedido nº 1042",
    "renata, jogos em alta resolução não rodam, comprou outro em 2025 e não resolveu, perde parte do dia nisso ha 1 ano. parcelamento em 10x sem juros foi o q pegou",
  ],
  dentist: [
    "paciente tem vergonha de sorrir. adiando faz tempo por causa de conta. falou de dor mas o q pesou foi gasto grande em casa. 12x s/ juros, parcelas de uns R$ 260",
    "vergonha do sorriso, ja teve q parar no meio do q fazia. parcelamos em 12 vezes, decide sozinha, 20 dias",
    "Renata qr arrumar os dentes (vergonha de sorrir). sempre aparece outra conta. teve gasto em casa. fechado 12x de 258,33 s/ juros. retorno em 6 meses",
    "tem vergonha de sorrir, vem adiando por conta de outras contas, medo de dor. combinado parcelar 12x",
    "sorriso é a dor dela rs. adiou mt por causa de contas, gasto grande em casa pesou. doze vezes sem juros. atende 24h? ela perguntou",
    "RENATA - VERGONHA DE SORRIR - ADIOU POR CONTAS - GASTO GRANDE EM CASA - 12X SEM JUROS - ORÇ 3500",
    "ela esconde o sorriso. medo de sentir dor + contas apertadas. parcelamento em ate 12x resolveu, 1a parcela em 30 dias",
  ],
  gym: [
    "nao mantem rotina de treino, atrapalha todo dia. ja caiu em propaganda q nao era o q parecia. devoluçao do vlr em 30 dias fechou",
    "renata qr voltar a treinar e criar rotina. ja pagou academia e nao foi. perdeu td q tinha pago. se nao gostar devolvemos em ate 30 dias",
    "Quer rotina de treino 3x por semana. Ja acreditou em propaganda. tentou desfazer a compra e perdeu o dinheiro. combinado: dinheiro de volta em 30 dias",
    "treino sem constancia, quer resolver de uma vez. familia decide junto. 160 por mes. 30 dias p/ devolver o valor",
    "nao consegue manter treino, qr resolver de vez e nao mexer mais nisso. pagou outra e nao foi. devolução em um mês convenceu. 80% de chance",
    "rotina de treino nao sai do papel, isso atrapalha o dia. objeção ja paguei e nao fui, motivo: perdeu o q pagou. garantimos devoluçao em 30d",
    "Renata, 40 anos, não mantém a rotina de treino. Não gostou do resultado da outra e perdeu tudo que pagou. Reembolso em até 30 dias.",
  ],
  agency: [
    "gasta c/ anuncio e nao vende, piorando faz meses. da outra vez deixou p/ ultima hora. inicio em 3 dias",
    "Renata investe em anúncio e não vende. tem compromisso em 8 dias, 10 dias uteis nao dava. começamos em ate 3 dias. orç 3 mil, prop R$ 2.800",
    "empresa gasta com anuncio sem vender. ta assim ha alguns meses. decide c/ o socio. combinado iniciar em tres dias",
    "anuncio nao converte em venda. perdeu prazo antes por deixar p ultima hora. tem 10 mil seguidores. inicio em 3d",
    "nao vende com os anuncios q paga, so piora. precisa em 8 dias por causa de um compromisso. inicio imediato (até 3 dias). meta 5% de conversao",
    "anúncio gasta e não vende!! urgente, compromisso marcado. não deu tempo da outra vez. fechamos inicio em até 3 dias. perfil com 10 mil seguidores, 2 redes",
    "Gasta com anuncio e nao vende. precisa contar com isso na hora. socio decide junto. inicio em 72h",
  ],
};
const BAD_REPORTS: Array<[string, Name, string]> = [
  ["sem a condição", "pc", "renata precisa de pc pra jogos, perde parte do dia. achou caro. mandei a proposta de 1400 e ela gostou"],
  ["outro número na condição", "pc", "renata nao roda jogos, perde parte do dia dando jeito. conserto caro. fechamos em 12x sem juros"],
  ["só “fechamos”", "pc", "fechamos"],
  ["outro número na condição, com o certo em outro assunto", "pc", "falei 10 min com ela. nao roda jogos, perde parte do dia, conserto caro. 12x sem juros"],
  ["outra condição", "dentist", "vergonha de sorrir, adiando por contas, gasto em casa. dei 5% de desconto a vista e fechou"],
  ["sem o número da condição", "dentist", "vergonha de sorrir. adia por causa de contas. gasto grande em casa. combinamos parcelar"],
  ["outro número na condição", "gym", "nao mantem treino, atrapalha todo dia, caiu em propaganda. devoluçao do valor em 7 dias"],
  ["só “fechamos”", "gym", "tudo certo, fechamos! pode passar pro especialista"],
  ["outro número na condição", "agency", "gasta com anuncio e nao vende, piorando faz meses, deixou pra ultima hora. inicio em 10 dias"],
  ["sem a condição", "agency", "gasta com anuncio e nao vende. tem compromisso em 8 dias. ela topou"],
  ["dinheiro que não é do caso", "agency", "gasta com anuncio e nao vende, piorando faz meses. deixou pra ultima hora. orçamento R$ 9.000. inicio em 3 dias"],
];

describe("relatórios como os vendedores escrevem", () => {
  const good = Object.entries(GOOD_REPORTS).flatMap(([name, reports]) => reports.map((report): [Name, string] => [name as Name, report]));
  it.each(good)("aceita, com e sem a leitura da IA (%s): %s", (name, report) => {
    expect(review(name, report, FAVOURABLE)).toEqual({ approved: true, notice: null });
    expect(review(name, report, null)).toEqual({ approved: true, notice: null });
  });
  it.each(BAD_REPORTS)("recusa %s (%s): %s", (_why, name, report) => {
    expect(review(name, report, FAVOURABLE).approved).toBe(false);
    expect(review(name, report, null).approved).toBe(false);
  });
  it.each<[Name, string, string]>([
    ["pc", "renata nao roda jogos, perde parte do dia. tem 3 filhos pequenos. 10x sem juros", "tem 3 filhos pequenos"], ["dentist", "vergonha de sorrir, adiou por contas. vai casar em maio. 12x s/ juros", "vai casar em maio"],
    ["gym", "nao mantem treino, caiu em propaganda. fez cirurgia no joelho. devoluçao em 30 dias", "fez cirurgia no joelho"], ["agency", "gasta com anuncio e nao vende, piorando faz meses. demitiu a equipe. inicio em 3 dias", "demitiu a equipe"],
  ])("recusa um fato inventado que a segunda leitura confirmou (%s): %s", (name, report, invented) => {
    expect(review(name, report, { ...FAVOURABLE, approved: false, problem: "invented", invented }).notice).toContain(invented);
  });
  it.each<[Name, string]>([
    ["pc", "renata nao consegue trabalhar em alta performance, perde parte do dia. conserto caro. 10x sem juros"], ["dentist", "sente dor ao mastigar, adiou por contas. gasto em casa. 12x s/ juros"],
    ["pc", "Achou o preço alto porque a empresa pagou um conserto caro e o caixa ficou no vermelho. Combinamos 10x sem juros."],
    ["gym", "dores nas costas por ficar sentado, caiu em propaganda. devoluçao em 30 dias"], ["agency", "perfil parado sem ninguem pra postar, piorando faz meses. inicio em 3 dias"],
  ])("recusa outro problema quando a IA também não achou o certo (%s): %s", (name, report) => {
    expect(review(name, report, { ...FAVOURABLE, approved: false, problem: "conclusion" }).notice).toContain("do que Renata precisa");
  });
});

type Verdicts = "aceita" | "recusa";
const CRM_NOTES: Array<[Verdicts, Name, CrmFieldId, string[]]> = [
  ["aceita", "pc", "notes", [
    "vlr alto, 10x s/ juros", "preço / parc 10x", "achou caro (1400). 10 vezes", "obj: $$ cond: 10x sem juros", "1400 era muito p/ ela, 10x", "sem caixa agora; 10x s/ juros", "nao cabia no bolso, parcelamos em 10x", "grana curta -> 10x",
    "queria pagar menos. dez x", "lead 90% fechado, preço, 10x de 140", "conserto caro deixou no vermelho. pgto em 10 parcelas",
  ]],
  ["recusa", "pc", "notes", ["10x sem juros", "preço", "preço, 12x sem juros", "preço, garantia 90 dias", "fechamos", "achou caro, combinamos parcelar"]],
  ["aceita", "dentist", "notes", ["medo de dor / 12x", "dor, 12x s/juros", "falou de dor mas era grana. parcelei 12 vezes", "medo. 12x", "gasto em casa, 12x de R$ 258", "receio de doer; parc. em 12x no cartao", "tava com medo mas topou c/ 12x"]],
  ["recusa", "dentist", "notes", ["medo de dor, 10x", "medo de dor", "12x s/ juros", "medo de dor, 5% de desconto"]],
  ["aceita", "gym", "notes", ["ja pagou e nao foi, devolve em 30 dias", "pagou outra e n foi / devoluçao 30d", "perdeu o q pagou. dinheiro de volta em 30 dias", "nao usou a outra; reembolso ate 30 dias", "trauma c/ academia, devolução do vlr em 1 mes"]],
  ["recusa", "gym", "notes", ["ja pagou e nao foi, devoluçao em 7 dias", "devolução do valor em até 30 dias", "ja pagou e nao foi"]],
  ["aceita", "agency", "notes", ["prazo, inicio em 3 dias", "10 dias era mt, começa em 3", "demora. inicio 72hs", "tem compromisso, iniciamos em ate 3 dias", "prazo de entrega - inicio em 3d", "pressa, inicio 3 dias"]],
  ["recusa", "agency", "notes", ["prazo, inicio em 10 dias", "prazo, garantia 60 dias", "prazo"]],
  ["aceita", "pc", "authority", ["diretoria", "dir. aprova", "chefes dela", "superiores", "a empresa", "comitê", "ela leva p/ diretoria"]],
  ["recusa", "pc", "authority", ["ela mesma", "o marido", "sócio", "nao sei", "nao"]],
  ["aceita", "dentist", "authority", ["a paciente", "ela", "a cliente mesmo", "eu", "so ela decide"]],
  ["recusa", "dentist", "authority", ["ela e o marido", "a familia", "o chefe"]],
  ["aceita", "gym", "authority", ["familia", "a aluna c/ a familia", "ela e o marido"]],
  ["recusa", "gym", "authority", ["a aluna", "o sócio"]],
  ["aceita", "agency", "authority", ["ela + socio", "sociedade", "junto c/ o sócio"]],
  ["recusa", "agency", "authority", ["ela sozinha", "a diretoria"]],
  ["aceita", "pc", "timing", ["10d", "10 dias uteis", "uma semana e meia", "semana q vem", "semana que vem", "10 dias (prop 7 dias uteis)", "urgente"]],
  ["recusa", "pc", "timing", ["30 dias", "2 semanas", "nao sei"]],
  ["aceita", "pc", "budget", ["1300", "1,3k", "1300 (prop 1400, 10x de 140)", "ate 1300 / 90% certo", "R$ 1.300 cada"]],
  ["recusa", "pc", "budget", ["1400", "R$ 1.300 ou R$ 2.000", "nao disse"]],
  ["aceita", "pc", "pain", ["jogos n rodam", "pc lento", "travando", "nao joga em 4k", "maquina ruim p/ jogo"]],
  ["recusa", "pc", "pain", ["nao consegue trabalhar em alta performance", "x", "nao sei"]],
  ["aceita", "pc", "contactName", ["renata", "Renata Viera", "Renata Cliente", "RENATA VIEIRA", "Renata Zap", "Renatta"]],
  ["recusa", "pc", "contactName", ["Bruna", "Marcelo Vieira", "Renata Barbosa", "Aparenta interesse"]],
];

describe("condição sem número", () => {
  const agreed = (text: string): Company => {
    const { scenario, lead } = COMPANIES.pc;
    const { negotiation } = scenario;
    return { scenario: { ...scenario, negotiation: { ...negotiation!, conditions: negotiation!.conditions.map((condition) => (condition.id === "c1" ? { ...condition, text } : condition)) } }, lead };
  };
  const send = (text: string, report: string) => { const { scenario, lead } = agreed(text); return reviewReport({ report, crm: reviewCrm({ crm: {}, scenario, leadTexts: lead }).map((item) => ({ ...item, verdict: "right" as const })), scenario, diagnosis: FAVOURABLE, leadTexts: lead }); };

  it.each([
    ["atendimento prioritário para o cliente", "O cliente não roda jogos e perde parte do dia. Achou caro. Mandei a proposta."],
    ["garantia estendida para a sua empresa", "A empresa não roda jogos, perde parte do dia e pagou um conserto. Mandei a proposta."],
  ])("uma palavra comum do texto não é a condição: %s", (text, report) => expect(send(text, report).approved).toBe(false));
  it.each([
    ["atendimento prioritário para o cliente", "Não roda jogos e perde parte do dia. Achou caro. Fechamos com atendimento prioritário."],
    ["garantia estendida para a sua empresa", "Não roda jogos, perde parte do dia, conserto caro. dei garantia estendida"],
  ])("a condição dita com as palavras dela vale: %s", (text, report) => expect(send(text, report)).toEqual({ approved: true, notice: null }));
});

describe("CRM como os vendedores escrevem", () => {
  it.each(["ela sozinha, sem precisar de aprovação", "ela mesma, não precisa de autorização", "ela sozinha, é a dona da empresa", "só ela, não depende de ninguém na empresa"])("recusa quem decide que contradiz o lead: %s", (text) => {
    const { scenario, lead } = COMPANIES.agency;
    expect(reviewCrm({ crm: { authority: text }, scenario, leadTexts: lead }).find(({ field }) => field === "authority")!.verdict).toBe("wrong");
  });
  const rows = CRM_NOTES.flatMap(([verdict, name, field, texts]) => texts.map((text): [Verdicts, Name, CrmFieldId, string] => [verdict, name, field, text]));
  it("tem mais de quarenta anotações da objeção com a condição", () => expect(rows.filter(([, , field]) => field === "notes").length).toBeGreaterThanOrEqual(40));
  it.each(rows)("%s (%s, %s): %s", (expected, name, field, text) => {
    const { scenario, lead } = COMPANIES[name];
    const verdict = reviewCrm({ crm: { [field]: text }, scenario, leadTexts: lead }).find((item) => item.field === field)!.verdict;
    expect(verdict === "wrong" ? "recusa" : "aceita").toBe(expected);
  });
});
