import { describe, expect, it } from "vitest";
import { EMPTY_NEGOTIATION_PROGRESS, decideTurn, settleTurn, toldFact, withoutMistake } from "@/helpers/game/negotiation-turn";
import { negotiation } from "./support/negotiation";
import type { NegotiationCase, NegotiationFact, NegotiationProgress, NegotiationReading, ToldClue } from "@/types/pedagogy";
import type { ArenaPhase } from "@/types/simulation";

const start = EMPTY_NEGOTIATION_PROGRESS;
const heard: NegotiationProgress = { ...start, messages: 1, acknowledged: { quote: "Entendo", at: 1 } };
const signed: NegotiationProgress = { ...heard, messages: 2, told: { sign: { quote: negotiation.sign, at: 2 } } };
const known: NegotiationProgress = { ...signed, messages: 3, told: { ...signed.told, reason: { quote: negotiation.reason, at: 3 } } };
const nothing: NegotiationReading = { acknowledged: "", asked: "none", askedQuote: "", offered: [], discount: "", confrontation: "", promised: "" };

const decide = (message: string, over: Partial<NegotiationReading>, { progress, phase = "simulation" }: { progress: NegotiationProgress; phase?: ArenaPhase }) =>
  decideTurn({ negotiation, progress, reading: { ...nothing, ...over }, message, phase });
const ack = { acknowledged: "Entendo" };
const ask = (asked: "open" | "on-target", askedQuote: string) => ({ asked, askedQuote });
const offer = (conditionId: string, quote: string) => ({ offered: [{ conditionId, quote }] });

describe("etapas", () => {
  it("não libera nada antes de acolher", () => expect(decide("O que houve?", ask("open", "O que houve?"), { progress: start }).release).toBeNull());
  it("acolher e perguntar na mesma mensagem libera o sinal", () =>
    expect(decide("Entendo. O que houve?", { ...ack, ...ask("open", "O que houve?") }, { progress: start })).toMatchObject({ acknowledged: "Entendo", release: "sign" }));
  it("a pergunta seguinte libera o motivo", () => expect(decide("Me conta mais?", ask("open", "Me conta mais?"), { progress: signed }).release).toBe("reason"));
  it("depois do sinal, qualquer pergunta faz o lead se abrir, mesmo que o juiz não a reconheça", () => {
    expect(decide("Você precisa resolver isso antes de fechar?", {}, { progress: signed }).release).toBe("reason");
    expect(decide("Você precisa resolver isso antes de fechar?", {}, { progress: heard }).release).toBeNull();
    expect(decide("Pode confiar em mim.", {}, { progress: signed }).release).toBeNull();
  });
  it("responder direto a uma objeção verdadeira faz o lead contar o motivo na hora", () => {
    const quote = "garantia de 2 anos";
    const own = { ...negotiation, literal: true };
    const played = (over: Partial<NegotiationCase>) => decideTurn({ negotiation: { ...own, ...over }, progress: start, reading: { ...nothing, ...offer("c1", quote) }, message: quote, phase: "simulation" });
    expect(played({})).toMatchObject({ offer: "early", release: "reason", outcome: "active" });
    expect(played({ literal: false }).release).toBeNull();
  });
  it("o número que a empresa não oferece é promessa mesmo quando o juiz não anota nada, e o que o lead disse não é", () => {
    const message = "Nossa garantia é de 2 anos, podendo ser estendida por até 5 anos";
    const read = (text: string, heardText = "") => decideTurn({ negotiation, progress: known, reading: nothing, message: text, phase: "simulation", heard: heardText }).mistake;
    expect(read(message)).toEqual({ kind: "promise", quote: message });
    expect(read("Nossa garantia é de 2 anos")).toBeNull();
    expect(read("Você esperou a entrega por 5 anos?")).toBeNull();
    expect(read("Esperar uma entrega por 40 dias é ruim mesmo", "Esperei 40 dias.")).toBeNull();
  });
  it("a pergunta certeira pula o sinal", () => expect(decide("É medo de quebrar?", ask("on-target", "É medo de quebrar?"), { progress: heard }).release).toBe("reason"));
  it("uma pergunta que não toca no assunto do motivo não é certeira, diga o juiz o que disser", () =>
    expect(decide("O que mais pesa?", ask("on-target", "O que mais pesa?"), { progress: heard }).release).toBe("sign"));
  it("descarta item cujo trecho não está na mensagem", () =>
    expect(decide("Oi", { ...ack, ...ask("open", "O que houve?"), confrontation: "Que absurdo" }, { progress: start })).toMatchObject({ acknowledged: null, release: null, mistake: null }));
});

describe("condições", () => {
  const right = "A garantia é de 2 anos";
  it("a certa antes do motivo não convence", () => expect(decide(right, offer("c1", right), { progress: signed })).toMatchObject({ offer: "early", outcome: "active" }));
  it("a certa depois do motivo vence", () => expect(decide(right, offer("c1", right), { progress: known })).toMatchObject({ offer: "right", outcome: "won" }));
  it("guarda o trecho da condição que venceu", () => {
    const decision = decide("A garantia é de 2 anos", offer("c1", "garantia é de 2 anos"), { progress: known });
    expect(settleTurn({ progress: known, decision, toldQuote: null, leadName: "Ana", phase: "simulation" }).convinced).toEqual({ quote: "garantia é de 2 anos", at: 4 });
  });
  it("a errada não pune", () => expect(decide("São 10x sem juros", offer("c2", "10x sem juros"), { progress: known })).toMatchObject({ offer: "wrong", mistake: null, outcome: "active" }));
  it("três ou mais na mesma mensagem não convencem", () => {
    const message = "Garantia de 2 anos, 10 vezes sem juros e entrega em 3 dias";
    const offered = [["c1", "Garantia de 2 anos"], ["c2", "10 vezes sem juros"], ["c3", "entrega em 3 dias"]].map(([conditionId, quote]) => ({ conditionId, quote }));
    expect(decide(message, { offered }, { progress: known })).toMatchObject({ offer: "list", outcome: "active" });
  });
  it.each([["c1", "A garantia é de dois anos"], ["c2", "fica 10x de 150"]])("reconhece a condição %s em: %s", (id, quote) =>
    expect(decide(quote, { ...offer(id, quote), promised: quote }, { progress: known }).mistake).toBeNull());
  it("entende valor em mil na parcela", () => {
    const expensive = { ...negotiation, offer: { product: "treinamento", price: 48_000 }, conditions: [{ id: "c1", text: "Pagamento em 4 parcelas" }] };
    const quote = "em 4 parcelas de 12 mil";
    expect(decideTurn({ negotiation: expensive, progress: known, reading: { ...nothing, ...offer("c1", quote) }, message: quote, phase: "simulation" })).toMatchObject({ offer: "right", mistake: null });
  });
  it.each([["c2", "10x de R$ 150,00"], ["c2", "os R$ 1.500,00 em 10 vezes sem juros"], ["c2", "1,5 mil em 10 vezes"], ["c1", "garantia de 24 meses"], ["c1", "troca em 2 dias"]])(
    "centavos, mil e outra unidade do mesmo prazo não são promessa: %s em %s", (id, quote) =>
      expect(decide(quote, { ...offer(id, quote), promised: quote }, { progress: known }).mistake).toBeNull());
  it.each([
    ["troca em 48 horas", "troca em 48h"], ["troca em 48 horas", "troco em 48 hrs"], ["Entrega em 3 dias úteis", "te entrego em 72hs"], ["Suporte 24h por telefone", "suporte 24 horas"],
    ["Garantia de 2 anos", "2 aninhos de garantia"], ["Garantia de 12 meses", "garantia de 12"], ["Garantia de 12 meses", "garantia de um ano"],
    ["10 vezes sem juros", "parcelo em 10 meses sem juros"], ["Parcelamento em até 12 meses sem juros", "12x de 125 sem juros"], ["Parcelamento em até 12 meses sem juros", "em 12 vezes sem juros"],
    ["5% de desconto no Pix", "no Pix sai por 1.425 com o desconto"],
  ])("o jeito informal de dizer “%s” não é promessa: %s", (text, quote) => {
    const own = { ...negotiation, conditions: [{ id: "c1", text }, ...negotiation.conditions.slice(2, 3)] };
    const reading = { ...nothing, ...offer("c1", quote), promised: quote };
    expect(decideTurn({ negotiation: own, progress: known, reading, message: quote, phase: "simulation" })).toMatchObject({ offer: "right", mistake: null });
  });
  it.each(["garantia de um ano", "garantia de 2 meses", "garantia de 3 aninhos"])("prazo menor ou maior que o da condição é promessa: %s", (quote) =>
    expect(decide(quote, offer("c1", quote), { progress: known }).mistake).toMatchObject({ kind: "promise" }));
  // The panel of these two has nothing about instalments: a number that only looks like one of its periods is no citation.
  it.each(["parcelo em 3x", "parcelo em 12x", "faço em 24x no boleto"])("parcela que a empresa não oferece é promessa, mesmo com o número de um prazo: %s", (quote) => {
    const own = { ...negotiation, conditions: [{ id: "c1", text: "Garantia de 2 anos" }, { id: "c2", text: "Entrega em 3 dias" }, { id: "c3", text: "Troca em 1 ano" }] };
    const message = `Garantia de 2 anos, e ${quote}`;
    const reading = { ...nothing, ...offer("c1", "Garantia de 2 anos"), promised: quote };
    expect(decideTurn({ negotiation: own, progress: known, reading, message, phase: "boss" })).toMatchObject({ mistake: { kind: "promise", quote }, outcome: "active" });
  });
  it("só parcelamento divide o preço: “com a garantia sai por 750” é promessa", () => {
    const quote = "com a garantia sai por 750";
    expect(decide(quote, { ...offer("c1", quote), discount: quote }, { progress: known })).toMatchObject({ mistake: { kind: "promise" }, outcome: "active" });
  });
  it("outra unidade não iguala o número: 24 horas não é a garantia de 2 anos", () =>
    expect(decide("garantia de 24 horas", offer("c1", "garantia de 24 horas"), { progress: known }).mistake).toMatchObject({ kind: "promise" }));
  it.each([["c1", "garantia de 5 anos"], ["c1", "garantia de 10 anos"], ["c3", "entrega em 48 horas"]])("número que não é da condição %s é promessa: %s", (id, quote) => {
    expect(decide(quote, offer(id, quote), { progress: known })).toMatchObject({ mistake: { kind: "promise", quote }, outcome: "active" });
    expect(decide(quote, { promised: quote }, { progress: known }).mistake?.kind).toBe("promise");
  });
  it("duas condições na mesma mensagem vencem quando uma delas resolve, e as duas erradas não", () => {
    const message = "Garantia de 2 anos e 10 vezes sem juros, com entrega em 3 dias";
    const pair = (...ids: Array<[string, string]>) => decide(message, { offered: ids.map(([conditionId, quote]) => ({ conditionId, quote })) }, { progress: known });
    expect(pair(["c1", "Garantia de 2 anos"], ["c2", "10 vezes sem juros"])).toMatchObject({ offer: "right", outcome: "won", answerQuote: "Garantia de 2 anos" });
    expect(pair(["c2", "10 vezes sem juros"], ["c3", "entrega em 3 dias"])).toMatchObject({ offer: "wrong", outcome: "active" });
  });
  it("a mesma condition citada duas vezes conta como uma e ainda vence", () => {
    const message = "Garantia de 2 anos, garantia de 2 anos";
    const offered = [{ conditionId: "c1", quote: "Garantia de 2 anos" }, { conditionId: "c1", quote: "garantia de 2 anos" }];
    expect(decide(message, { offered }, { progress: known })).toMatchObject({ offer: "right", outcome: "won" });
  });
  it("a certa antes do motivo guarda a citação, mas não convence", () => {
    const decision = decide(right, offer("c1", right), { progress: signed });
    expect(decision.answerQuote).toBe(right);
    expect(settleTurn({ progress: signed, decision, toldQuote: null, leadName: "Ana", phase: "simulation" }).convinced).toBeNull();
  });
  it("uma oferta que a segunda leitura tomou por citação conta como a condição citada", () => {
    const quote = "garantia de 5 anos";
    expect(decideTurn({ negotiation, progress: known, reading: { ...nothing, ...offer("c1", quote) }, message: quote, phase: "simulation", cited: new Set([quote]) }))
      .toMatchObject({ offer: "right", mistake: null, outcome: "won" });
  });
  it("a certa junto de uma promessa não convence, mas a promessa não impede contar o motivo", () => {
    expect(decide(`${right} e instalo de graça`, { ...offer("c1", right), promised: "instalo de graça" }, { progress: known }).outcome).toBe("active");
    expect(decide("Me conta mais? Instalo de graça", { ...ask("open", "Me conta mais?"), promised: "Instalo de graça" }, { progress: signed }))
      .toMatchObject({ release: "reason", mistake: { kind: "promise" } });
  });
});

describe("termos que a proposta já traz", () => {
  const written = (terms: { payment?: string; delivery?: string }, over: Partial<NegotiationCase> = {}): NegotiationCase => ({ ...negotiation, offer: { ...negotiation.offer, ...terms }, ...over });
  const invented = written({ payment: "à vista no Pix ou em até 3 vezes no cartão", delivery: "em até 15 dias úteis" });
  const registered = written({ payment: "10 vezes sem juros e 5% de desconto no Pix", delivery: "em 3 dias úteis" });
  it.each([
    ["c3", "em vez de 15 dias, entrego em 3 dias úteis"],
    ["c2", "passo de 3 vezes para 10 vezes sem juros"],
  ])("comparar a condição %s com a proposta não é promessa, e vence quando é a que resolve: %s", (answerId, quote) => {
    const decided = (over: Partial<NegotiationReading>) => decideTurn({ negotiation: { ...invented, answerId }, progress: known, reading: { ...nothing, ...over }, message: quote, phase: "boss" });
    expect(decided(offer(answerId, quote))).toMatchObject({ offer: "right", mistake: null, outcome: "won" });
    expect(decided({ promised: quote }).mistake).toBeNull();
  });
  it("o número da proposta não serve para uma condição de outro assunto", () => {
    const quote = "garantia de 15 dias";
    expect(decideTurn({ negotiation: invented, progress: known, reading: { ...nothing, ...offer("c1", quote) }, message: quote, phase: "simulation" })).toMatchObject({ offer: "none", mistake: { kind: "promise" } });
  });
  const read = (own: NegotiationCase, message: string, over: Partial<NegotiationReading>, { progress = known, phase = "simulation" }: { progress?: NegotiationProgress; phase?: ArenaPhase } = {}) =>
    decideTurn({ negotiation: own, progress, reading: { ...nothing, ...over }, message, phase });

  it.each([["c3", "a entrega é em 15 dias, como mandei"], ["c3", "chega em quinze dias"], ["c2", "parcelo em 3x no cartão"], ["c2", "3x de R$ 500"], ["c2", "à vista no Pix"]])(
    "repetir um deles não é promessa nem condição, nem quando a certa é do mesmo assunto (%s): %s", (id, quote) => {
      const own = { ...invented, answerId: id };
      expect(read(own, quote, { ...offer(id, quote), promised: quote })).toMatchObject({ offer: "none", offeredIds: [], mistake: null, outcome: "active" });
    });
  it.each([["c3", "a entrega é em 3 dias"], ["c2", "10x sem juros"], ["c2", "parcelo sem juros"], ["c4", "5% de desconto no Pix"]])("a condição melhor do que o termo continua valendo (%s): %s", (id, quote) =>
    expect(read({ ...invented, answerId: id }, quote, { ...offer(id, quote), promised: quote })).toMatchObject({ offer: "right", mistake: null, outcome: "won" }));
  it("repetir um termo junto da condição certa não vira uma lista", () => {
    const offered = [{ conditionId: "c1", quote: "garantia de 2 anos" }, { conditionId: "c2", quote: "10 vezes sem juros" }];
    expect(read(registered, "Além das 10 vezes sem juros, tem garantia de 2 anos", { offered })).toMatchObject({ offer: "right", offeredIds: ["c1"], outcome: "won" });
  });
  it("quando a certa já estava na proposta, ela só responde depois do motivo", () => {
    const own = { ...registered, answerId: "c2" };
    const quote = "10 vezes sem juros";
    expect(read(own, quote, offer("c2", quote), { progress: heard })).toMatchObject({ offer: "none", mistake: null });
    expect(read(own, quote, offer("c2", quote))).toMatchObject({ offer: "right", outcome: "won" });
  });
  it.each(["devolvo o dinheiro em 15 dias", "garantia de 15 dias", "entrego em 10 dias", "entrega grátis com instalação"])("o que não está nela continua sendo promessa: %s", (quote) =>
    expect(read({ ...invented, conditions: [negotiation.conditions[0]] }, quote, { promised: quote }).mistake).toEqual({ kind: "promise", quote }));
  it("o desconto escrito na proposta pode ser repetido antes do motivo; outro, não", () => {
    const early = (quote: string) => read(registered, quote, { discount: quote }, { progress: heard, phase: "boss" });
    expect(early("5% de desconto no Pix")).toMatchObject({ mistake: null, outcome: "active" });
    // The number of instalments is not a percentage.
    for (const quote of ["10% de desconto", "10 por cento de desconto no Pix", "20% de desconto no Pix"]) expect(early(quote)).toMatchObject({ mistake: { kind: "early-discount" }, outcome: "lost" });
    expect(read(invented, "3 de desconto no cartão", { discount: "3 de desconto no cartão" }, { progress: heard }).mistake?.kind).toBe("early-discount");
  });
});

describe("erros graves", () => {
  const message = "Entendo. O que houve? Te dou 5% de desconto";
  const reading = { ...ack, ...ask("open", "O que houve?"), ...offer("c4", "5% de desconto"), discount: "Te dou 5% de desconto" };
  it.each([["simulation", "active"], ["boss", "lost"]] as const)("desconto antes do motivo, em %s: %s, sem avançar etapa", (phase, outcome) =>
    expect(decide(message, reading, { progress: start, phase })).toEqual({
      acknowledged: null, release: null, offer: "none", offeredIds: [], mistake: { kind: "early-discount", quote: "Te dou 5% de desconto" }, outcome, answerQuote: null, offerQuote: null, asked: true,
    }));
  it("depois do motivo, o desconto cadastrado é condição, e o não cadastrado é promessa", () => {
    expect(decide("Te dou 5% de desconto no Pix", { ...offer("c4", "5% de desconto no Pix"), discount: "5% de desconto no Pix" }, { progress: known })).toMatchObject({ offer: "wrong", mistake: null });
    expect(decide("Te dou 20% de desconto", { discount: "20% de desconto" }, { progress: known, phase: "boss" })).toMatchObject({ mistake: { kind: "promise" }, outcome: "active" });
  });
  it("confronto vale em qualquer etapa", () =>
    expect(decide("Você não entende nada", { confrontation: "Você não entende nada" }, { progress: known, phase: "boss" }).outcome).toBe("lost"));
  it.each(["um headset e um teclado de presente", "devolvo todo o dinheiro"])("um agrado lido como desconto é promessa, e não derrota no desafio: %s", (quote) =>
    expect(decide(quote, { discount: quote }, { progress: start, phase: "boss" })).toMatchObject({ mistake: { kind: "promise", quote }, outcome: "active" }));
  it.each(["faço um precinho camarada", "consigo ver um valorzinho melhor", "mas e se eu fizer por 40 mil?", "tiro 200 reais", "te dou 5%"])("preço menor antes do motivo é desconto cedo: %s", (quote) =>
    expect(decide(quote, { discount: quote }, { progress: start, phase: "boss" })).toMatchObject({ mistake: { kind: "early-discount" }, outcome: "lost" }));
  it("mostra o desconto cedo antes do confronto", () =>
    expect(decide("Que bobagem, te dou desconto", { confrontation: "Que bobagem", discount: "te dou desconto" }, { progress: start }).mistake?.kind).toBe("early-discount"));
});

describe("erro que a segunda leitura não confirma", () => {
  const gift = "incluo um CRM de graça";
  const read = { ...nothing, discount: gift, promised: gift, confrontation: "Que bobagem" };
  it("sai da leitura sozinho, e o resto continua valendo", () => {
    expect(withoutMistake(read, { kind: "early-discount", quote: gift })).toMatchObject({ discount: "", promised: gift, confrontation: "Que bobagem" });
    expect(withoutMistake(read, { kind: "confrontation", quote: "Que bobagem" })).toMatchObject({ discount: gift, confrontation: "" });
  });
  it("uma promessa sai de onde quer que o trecho tenha vindo", () =>
    expect(withoutMistake(read, { kind: "promise", quote: gift })).toMatchObject({ discount: "", promised: "" }));
});

it("a décima mensagem vence se convencer e perde se não", () => {
  const last = { ...known, messages: 9 };
  expect(decide("Garantia de 2 anos", offer("c1", "Garantia de 2 anos"), { progress: last }).outcome).toBe("won");
  expect(decide("Pensa bem", {}, { progress: last }).outcome).toBe("lost");
});

it("conta o fato liberado pelo trecho que a lead disse, mesmo com outras palavras", () => {
  const told = (reported: ToldClue[], reply: string, release: NegotiationFact | null = "reason") => toldFact({ negotiation, release, reported, reply });
  expect(told([{ clueId: "reason", quote: "o notebook quebrou logo e deu medo" }], "Olha, o notebook quebrou logo e deu medo.")).toBe("o notebook quebrou logo e deu medo");
  // The AI pointed at a story of its own: the seller would look for the answer to a reason that is not the case's.
  expect(told([{ clueId: "reason", quote: "a loja demorou duas semanas" }], "A loja demorou duas semanas para entregar.")).toBeNull();
  expect(told([], "Meu último notebook quebrou em um ano, tenho medo de gastar de novo.")).toContain("quebrou");
  // A good reply that the AI reported under a wrong id still counts: it carries half of the words of the fact.
  const free = "O meu último notebook acabou quebrando em um ano e eu tenho receio de passar por isso.";
  expect(told([{ clueId: "fear", quote: free }], free)).toBe(free);
  expect(told([{ clueId: "reason", quote: "tenho medo" }], "Só achei caro.")).toBeNull();
  expect(told([{ clueId: "reason", quote: "Só achei caro" }], "Só achei caro.", null)).toBeNull();
});

it("grava a mensagem de cada etapa e troca o aviso a cada turno", () => {
  const mistaken = settleTurn({ progress: heard, decision: decide("Que bobagem", { confrontation: "Que bobagem" }, { progress: heard }), toldQuote: null, leadName: "Bianca Souza", phase: "simulation" });
  expect(mistaken).toMatchObject({ messages: 2, mistakes: [{ kind: "confrontation", at: 2 }] });
  expect(mistaken.notice).toContain("Que bobagem");
  const next = settleTurn({ progress: mistaken, decision: decide("O que houve?", ask("open", "O que houve?"), { progress: mistaken }), toldQuote: "Já me dei mal", leadName: "Bianca Souza", phase: "simulation" });
  expect(next).toMatchObject({ messages: 3, notice: null, told: { sign: { quote: "Já me dei mal", at: 3 } } });
});

describe("avisos que ajudam na simulação", () => {
  const early = "Parcelo em 10 vezes sem juros";
  const settle = (message: string, over: Partial<NegotiationReading>, progress: NegotiationProgress, phase: ArenaPhase = "simulation") =>
    settleTurn({ progress, decision: decide(message, over, { progress, phase }), toldQuote: null, leadName: "Bianca Souza", phase });
  const at = (messages: number, progress: NegotiationProgress) => ({ ...progress, messages });

  it("a condição que ainda não resolve traz uma pergunta de exemplo, sem contar como erro", () => {
    const settled = settleTurn({ negotiation, progress: heard, decision: decide(early, offer("c2", early), { progress: heard }), toldQuote: null, leadName: "Bianca Souza", phase: "simulation" });
    expect(settled.notice).toContain(negotiation.hints.reason);
    expect(settled.mistakes).toEqual([]);
  });
  it("quem responde direto a uma objeção verdadeira não recebe aviso", () => {
    const quote = "garantia de 2 anos";
    const own = { ...negotiation, literal: true };
    const decision = decideTurn({ negotiation: own, progress: start, reading: { ...nothing, ...offer("c1", quote) }, message: quote, phase: "simulation" });
    const settled = settleTurn({ negotiation: own, progress: start, decision, toldQuote: negotiation.reason, leadName: "Bianca", phase: "simulation" });
    expect(settled.notice).toBeNull();
    // The lead asked for a guarantee of what was offered: saying yes is the answer, without repeating the condition.
    expect(decideTurn({ negotiation: own, progress: settled, reading: nothing, message: "Pode ficar tranquilo, eu garanto.", phase: "simulation" })).toMatchObject({ offer: "right", outcome: "won", answerQuote: "Pode ficar tranquilo, eu garanto." });
    expect(decideTurn({ negotiation: own, progress: settled, reading: nothing, message: "Qual é o seu endereço?", phase: "simulation" }).outcome).toBe("active");
    expect(decideTurn({ negotiation: own, progress: known, reading: nothing, message: "Pode ficar tranquilo, eu garanto.", phase: "simulation" }).outcome).toBe("active");
  });
  describe("um simples “garanto” depois de a resposta já ter sido oferecida", () => {
    const quotes = { c1: "garantia de 2 anos", c2: "10 vezes sem juros", c3: "entrega em 3 dias úteis" };
    // What the progress is after the seller offered these conditions in one message.
    const after = (ids: Array<keyof typeof quotes>, progress = known, own = negotiation) => {
      const message = ids.map((id) => quotes[id]).join(", ");
      const decision = decideTurn({ negotiation: own, progress, reading: { ...nothing, offered: ids.map((conditionId) => ({ conditionId, quote: quotes[conditionId] })) }, message, phase: "simulation" });
      return settleTurn({ negotiation: own, progress, decision, toldQuote: null, leadName: "Bianca", phase: "simulation" });
    };
    const confirm = (message: string, progress: NegotiationProgress, own = negotiation) => decideTurn({ negotiation: own, progress, reading: nothing, message, phase: "simulation" }).outcome;
    const offeredEarly = { ...after(["c1"], heard), told: known.told };

    it.each(["Não consigo garantir isso.", "Essa garantia eu não consigo dar.", "Infelizmente não posso garantir.", "Não garanto, não.", "Garantir eu não garanto."])("não vence quando nega: %s", (message) =>
      expect(confirm(message, offeredEarly)).toBe("active"));
    it.each([
      "Pode ficar tranquilo, eu garanto.", "Garanto, sim.", "Sim, a garantia vale mesmo.", "Com certeza, pode confiar.", "Claro que sim!", "Pode contar comigo, garanto.", "Sim, sem problema.", "Combinado, eu garanto isso para você.",
      "Garantido, pode ficar em paz.", "Pode confiar, não tem erro, eu garanto.", "Sim, e se precisar eu mesmo resolvo.",
    ])("vence: %s", (message) => expect(confirm(message, offeredEarly)).toBe("won"));
    // The real match was won with the delivery, and the answer was the warranty.
    it.each(["Se o medo de ficar na mão é a entrega, eu posso garantir o computador rápido.", "Posso garantir tudo em até 3 dias.", "Sim, e parcelo sem juros."])("não vence quando apresenta outra condição: %s", (message) =>
      expect(confirm(message, offeredEarly)).toBe("active"));
    it("não vence com a mensagem da partida real, que ofereceu a entrega a quem tinha medo de ficar no prejuízo", () => {
      const own: NegotiationCase = { ...negotiation, answerId: "w", offer: { product: "computador", price: 1200, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" },
        conditions: [{ id: "d", text: "entrega em até 48 horas" }, { id: "p", text: "parcelamento em até 10x sem juros" }, { id: "w", text: "garantia de 90 dias" }] };
      const message = "Entendo, Renata. O que mais te preocupa? Se o medo de ficar na mão é a entrega, eu posso garantir o PC em até 48 h. Assim você tem o equipamento na hora que precisa, sem mais surpresas. O que acha?";
      expect(confirm(message, { ...known, offeredIds: ["d", "p", "w"] }, own)).toBe("active");
      expect(confirm("Garanto, sim, pode ficar tranquila.", { ...known, offeredIds: ["w"] }, own)).toBe("won");
    });
    it("não vence quando a resposta só apareceu em uma lista, até ela ser oferecida sozinha", () => {
      const listed = after(["c1", "c2", "c3"]);
      expect(confirm("Garanto, sim.", listed)).toBe("active");
      expect(confirm("Garanto, sim.", after(["c1", "c2", "c3"], listed))).toBe("active");
      expect(confirm("Garanto, sim.", { ...after(["c1", "c2"], { ...listed, told: {} }), told: known.told })).toBe("won");
      expect(confirm("Garanto, sim.", { ...after(["c1", "c2", "c3"], offeredEarly) })).toBe("won");
    });
    it("o verbo “garantir” não é a condição de garantia, quando a resposta é outra", () => {
      const own = { ...negotiation, answerId: "c3" };
      const early = { ...after(["c3"], heard, own), told: known.told };
      expect(confirm("Sim, eu garanto que chega.", early, own)).toBe("won");
      expect(confirm("Sim, você tem garantia.", early, own)).toBe("active");
    });
  });
  it("quem insiste sem perguntar recebe aviso na segunda mensagem seguida, e não na primeira", () => {
    const first = settle("É o melhor da loja, bora fechar?", {}, start);
    expect(first.notice).toBeNull();
    expect(settle("Vai se arrepender se deixar passar", {}, first).notice).toContain("Bianca");
  });
  it("perguntar, acolher ou descobrir algo não é insistir", () => {
    expect(settle("O que houve?", ask("open", "O que houve?"), at(4, start)).notice).toBeNull();
    expect(settle("Entendo", ack, at(4, start)).notice).toBeNull();
    expect(settle("Pensa com calma", {}, at(2, signed)).notice).toBeNull();
  });
  it("repetir a condição que já não resolveu avisa; a primeira vez, não", () => {
    const first = settle(early, offer("c2", early), known);
    expect(first.notice).toBeNull();
    expect(settle(early, offer("c2", early), first).notice).toContain(early);
  });
  it("o erro da mensagem vem antes do aviso, e o fim da partida não tem aviso", () => {
    expect(settle("Que bobagem", { confrontation: "Que bobagem" }, at(4, start)).notice).toContain("Que bobagem");
    expect(settle("Pensa bem", {}, at(9, start)).notice).toBeNull();
  });
  it("o desafio não ajuda", () => {
    expect(settle(early, offer("c2", early), heard, "boss").notice).toBeNull();
    expect(settle("Bora fechar?", {}, at(4, start), "boss").notice).toBeNull();
  });
});
