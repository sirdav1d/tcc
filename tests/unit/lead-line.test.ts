import { describe, expect, it } from "vitest";
import { NEGOTIATION_STORIES, STORY_BRIDGES } from "@/constants/negotiation-stories";
import { COMPANY_STORIES, DATED_STORY, ONGOING_PROBLEM_STORY, PROBLEM_FACTS } from "@/constants/opportunity-stories";
import { handoffReplyIsFair } from "@/helpers/game/handoff-chat";
import { claimsNoHurry, copiesSeller, isNoAnswer, linesOfLead, repeatsLead } from "@/helpers/game/lead-line";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { PedagogyScenario } from "@/types/pedagogy";

const say = (role: SimulationHistoryMessage["role"], content: string): SimulationHistoryMessage => ({ role, content });
const history = [say("assistant", "Meus computadores não rodam jogos em alta resolução. Vocês podem ajudar?"), say("user", "É para uso pessoal?"), say("assistant", "Sim, é para mim.")];

describe("fala que não responde a nada", () => {
  const refuses = (line: string, message = "Tudo bem?") => isNoAnswer(line, { message, history });
  it.each([
    ["(continuando da frase anterior)"], ["Pode sim. (continuando da frase anterior)"], ["Resposta não armazenada."], ["Pode sim. (Observação: o lead responde de forma vaga)"], ["Como modelo de linguagem, não tenho computador."],
    ["Uso próprio. Uma frase só: não consigo trabalhar."],
  ])("recusa o texto sobre o próprio texto: %s", (line) => expect(refuses(line)).toBe(true));

  it.each([["Quero gastar pouco (uns R$ 900)."], ["A resposta da outra loja demorou."], ["Anotei a sua mensagem, valeu."], ["Uso o AutoCAD (e o Revit)."]])("aceita uma fala comum: %s", (line) => expect(refuses(line)).toBe(false));

  it("recusa a pergunta do vendedor devolvida, mesmo curta, e o que ele acabou de afirmar", () => {
    expect(refuses("Quanto quer gastar?", "Quanto quer gastar?")).toBe(true);
    expect(refuses("O valor ficaria abaixo de R$ 800 por máquina?", "Entendi. O valor ficaria abaixo de R$ 800 por máquina?")).toBe(true);
    expect(refuses("A garantia cobre qualquer defeito em 90 dias, sem burocracia.", "Boa pergunta, a garantia cobre qualquer defeito em até 90 dias com troca ou reparo sem burocracia. Quer que eu confirme?")).toBe(true);
  });

  it("aceita a resposta dada com as palavras da pergunta", () => {
    expect(refuses("É para uso pessoal.", "É para uso pessoal?")).toBe(false);
    expect(refuses("É para uso pessoal, não para empresa.", "É para uso pessoal ou para a sua empresa?")).toBe(false);
  });
});

describe("repetição", () => {
  it.each([
    ["Pode. Meus computadores não rodam jogos em alta resolução. Vocês podem ajudar?", true], ["Meus computadores não rodam jogos em alta resolução.", true], ["Sim, é para mim.", true],
    ["Sim.", false], ["Meus computadores não rodam jogos em alta resolução, nem o Cyberpunk no mínimo.", false],
  ])("“%s” repete: %s", (line, repeats) => expect(repeatsLead(line, linesOfLead(history))).toBe(repeats));
  it("a cópia do vendedor não é repetição do lead", () => expect(copiesSeller("Meus computadores não rodam jogos em alta resolução.", { message: "Oi", history })).toBe(false));
});

describe("quem tem prazo não diz que não tem pressa", () => {
  const scenarioWith = (delivery?: string, sale: object | undefined = { facts: { budget: 1400, deadlineDays: 6, decider: "a família" } }) =>
    ({ sale, icp: { criteria: { segments: ["B2C"], size: null, redFlags: [] }, segment: "B2C", size: null, failing: null, answers: { delivery } } }) as unknown as PedagogyScenario;
  const claims = (line: string, scenario = scenarioWith("6 dias")) => claimsNoHurry(line, scenario);

  it.each([
    "Não tenho pressa para receber", "Pode ser, não há pressa.", "Sem pressa, viu?", "Pra mim não tem pressa pra entrega.", "É para uso pessoal. Não estou com pressa.", "Posso aguardar uns dias.", "Posso esperar, sem problema.",
    "Pode entregar com calma.", "Pode mandar quando der.", "Não preciso de entrega urgente.", "Não é urgente.", "Ainda não tenho um prazo definido.", "O prazo não é problema.",
  ])("recusa: %s", (line) => expect(claims(line)).toBe(true));

  it.each([
    "Não tenho pressa de responder.", "Não tenho pressa para decidir isso.", "Pode perguntar sem pressa.", "Quero pensar sem pressa.", "Pode perguntar com calma, eu respondo.", "Posso aguardar a sua resposta.", "Posso esperar o seu retorno.",
    "Não posso esperar e ainda ficar na mão de novo.", "Estou com pressa, preciso logo.", "É urgente para mim.", "Na última compra eu escolhi com pressa e me dei mal.",
  ])("aceita: %s", (line) => expect(claims(line)).toBe(false));

  it("aceita quando a fala traz o prazo do caso, e só ele", () => {
    expect(claims("Não tenho pressa, 6 dias está ótimo.")).toBe(false);
    expect(claims("Não tenho pressa, uns 20 dias está ótimo.")).toBe(true);
  });

  it("quem vai reclamar do prazo da proposta não diz que não tem pressa nem com o prazo na fala", () => {
    const late = { ...scenarioWith("6 dias"), negotiation: { offer: { delivery: "em até 7 dias úteis" } } } as unknown as PedagogyScenario;
    const onTime = { ...late, negotiation: { offer: { delivery: "em até 2 dias úteis" } } } as unknown as PedagogyScenario;
    const line = "Em relação à entrega não há pressa, posso aguardar uns 6 dias.";
    expect([claims(line, late), claims("Posso esperar no máximo 6 dias.", late), claims(line, onTime)]).toEqual([true, false, false]);
  });

  it("não vale sem prazo no caso nem fora de uma venda", () => {
    expect(claims("Não há pressa.", scenarioWith(undefined))).toBe(false);
    expect(claims("Não há pressa.", { ...scenarioWith("6 dias"), sale: undefined })).toBe(false);
  });

  it("nenhuma fala escrita do caso é recusada", () => {
    const facts = [...PROBLEM_FACTS.today, ...Object.values(PROBLEM_FACTS.obstacle).flat()].map(({ fact }) => fact);
    const stories = [...Object.values(NEGOTIATION_STORIES).flat(), ...COMPANY_STORIES.values(), DATED_STORY, ONGOING_PROBLEM_STORY].flatMap(({ sign, reason }) => [sign, reason]);
    expect([...facts, ...stories, ...Object.values(STORY_BRIDGES)].filter((line) => claims(line))).toEqual([]);
  });

  it("vale também na conversa depois da proposta", () => {
    const fair = (reply: string) => handoffReplyIsFair(reply, { message: "Ficou alguma dúvida?", history: [], scenario: scenarioWith("6 dias") });
    expect([fair("Nenhuma, pode entregar com calma."), fair("Nenhuma, está tudo certo.")]).toEqual([false, true]);
  });
});
