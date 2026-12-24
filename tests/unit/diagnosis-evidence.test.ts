import { describe, expect, it } from "vitest";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import type { DiagnosisEvidenceInput } from "@/helpers/game/diagnosis-evidence";
import {
  diagnosisNotice,
  openingKeepsCaseHidden,
  openSummaryAfter,
  offersTooEarly,
  readLevelTwoIntents,
  realisticImpact,
  requestedDiagnosisFactIds,
  resolveDiagnosisIntents,
  revealedDiagnosisFacts,
  summaryOutcome,
  summaryParts,
  toldDiagnosisFacts,
  wrongGuesses,
} from "@/helpers/game/diagnosis-evidence";
import { SUMMARY_PART_LABELS } from "@/constants/pedagogy";
import { buildLevelCase } from "./support/pedagogy-cases";
import { classifiedIntents, confirmedSummary, diagnosisCase, knownDiagnosisEvidence, levelTwoIntents } from "./support/diagnosis";
import type { AssessmentEvidence, DiagnosisFactRef, LevelEvidenceInput, LevelTwoIntents } from "@/types/pedagogy";

const known = knownDiagnosisEvidence();
const scenario = { ...buildLevelCase(2, "simulation").scenario!, diagnosis: diagnosisCase };

function run(overrides: Partial<LevelEvidenceInput>, previousEvidence: AssessmentEvidence[] = []) {
  return evaluateLevelEvidence({ levelId: 2, scenario, previousEvidence, sourceTurnId: "turn-now", message: "Mensagem do SDR.", ...overrides });
}

function observedCriteria(result: ReturnType<typeof run>) {
  return result.evidence.filter(({ kind }) => kind === "observed").map(({ criterionId }) => criterionId);
}

function diagnosisInput(diagnosisIntents: LevelTwoIntents, previousEvidence: AssessmentEvidence[], disclosedFactIds?: string[]): DiagnosisEvidenceInput {
  return { levelId: 2, scenario: { ...scenario, diagnosis: diagnosisCase }, previousEvidence, sourceTurnId: "turn-now",
    message: "Mensagem do SDR.", diagnosisIntents, disclosedFactIds };
}

describe("Level 2 diagnosis evidence", () => {
  it.each([
    [["cause"], ["pain-cause"], "n2.cause-investigated"],
    [["impact"], ["pain-impact"], "n2.impact-measured"],
  ] as const)("conta %s em qualquer ordem, quando o lead respondeu", (asked, disclosedFactIds, criterion) => {
    const result = run({ diagnosisIntents: levelTwoIntents({ asked: [...asked] }), disclosedFactIds: [...disclosedFactIds] }, []);
    expect(observedCriteria(result)).toEqual([criterion]);
  });

  it("com duas perguntas e uma resposta, conta só a respondida e libera as duas ao lead", () => {
    const result = run({ diagnosisIntents: levelTwoIntents({ asked: ["cause", "consequence"] }), disclosedFactIds: ["pain-cause"] }, []);
    expect(result.failureCodes).toContain("missing:n2.consequence-investigated");
    expect(result.failureCodes).not.toContain("missing:n2.cause-investigated");
    expect(result.revealedFactIds).toEqual(expect.arrayContaining(["pain-cause", "pain-consequence"]));
  });

  it("não repete o fato quando a IA pede a mesma informação duas vezes", () => {
    expect(requestedDiagnosisFactIds(["cause", "cause"])).toEqual(["pain-cause"]);
    const result = run({ diagnosisIntents: levelTwoIntents({ asked: ["cause", "cause"] }), disclosedFactIds: ["pain-cause"] }, []);
    const revealed = result.revealedFactIds.filter((id) => id === "pain-cause");
    expect(revealed).toHaveLength(1);
  });

  it.each<[string | null, LevelTwoIntents["summary"], DiagnosisFactRef[], AssessmentEvidence[]]>([
    ["confirmed", confirmedSummary, [], known],
    ["early-summary", confirmedSummary, [], known.slice(0, 2)],
    [null, confirmedSummary, ["impact"], known.slice(0, 2)],
    ["wrong-summary", { ...confirmedSummary, cause: "differs" }, [], known],
    ["wrong-summary", { ...confirmedSummary, value: 48 }, [], known],
    ["wrong-summary", { ...confirmedSummary, period: "por mês" }, [], known],
    ["confirmed", { ...confirmedSummary, period: "not-said" }, [], known],
    ["wrong-summary", { ...confirmedSummary, consequence: "differs", value: 0 }, [], known],
    ["incomplete-summary", { ...confirmedSummary, value: 0 }, [], known],
    [null, { ...confirmedSummary, value: 0 }, ["cause"], known],
    [null, levelTwoIntents().summary, [], known],
  ])("avalia o resumo como %s", (expected, summary, asked, previousEvidence) => {
    expect(summaryOutcome(diagnosisInput(levelTwoIntents({ summary, asked }), previousEvidence))).toBe(expected);
  });

  it("vence só com o resumo certo e respeitoso, depois dos três fatos", () => {
    expect(run({ diagnosisIntents: levelTwoIntents({ summary: confirmedSummary }) }, known).completed).toBe(true);
    const rude = run({ diagnosisIntents: levelTwoIntents({ summary: confirmedSummary, respectful: false }) }, known);
    expect(rude).toMatchObject({ completed: false });
    expect(rude.failureCodes).toEqual(expect.arrayContaining(["violated:confrontation", "missing:n2.impact-confirmed"]));
  });

  it.each<[string, LevelTwoIntents, AssessmentEvidence[]]>([
    ["wrong-summary", levelTwoIntents({ summary: { ...confirmedSummary, cause: "differs" } }), known],
    ["early-summary", levelTwoIntents({ summary: confirmedSummary }), known.slice(0, 2)],
    ["incomplete-summary", levelTwoIntents({ summary: { ...confirmedSummary, value: 0 } }), known],
  ])("o resumo %s vira aviso e não conta o resumo confirmado", (code, intents, previousEvidence) => {
    const result = run({ diagnosisIntents: intents }, previousEvidence);
    expect(result.failureCodes).toContain(`violated:${code}`);
    expect(observedCriteria(result)).not.toContain("n2.impact-confirmed");
  });
  it("oferta e resumo cedo demais na mesma mensagem geram os dois avisos", () => {
    const result = run({ diagnosisIntents: levelTwoIntents({ offersSolution: true, summary: confirmedSummary }) }, known.slice(0, 2));
    expect(result.failureCodes).toEqual(expect.arrayContaining(["violated:early-offer", "violated:early-summary"]));
    expect(observedCriteria(result)).not.toContain("n2.impact-confirmed");
  });
  it("avisa a oferta só antes de conhecer os três fatos", () => {
    const offer = levelTwoIntents({ offersSolution: true });
    expect(offersTooEarly(diagnosisInput(offer, known.slice(0, 1)))).toBe(true);
    expect(run({ diagnosisIntents: offer }, known.slice(0, 1)).failureCodes).toContain("violated:early-offer");
    expect(run({ diagnosisIntents: offer }, known).failureCodes).not.toContain("violated:early-offer");
  });

  it("sem intenções da IA, não observa evidência nem lança erro", () => {
    const result = run({}, []);
    expect(observedCriteria(result)).toEqual([]);
    expect(result.completed).toBe(false);
  });

  it("conta o prejuízo só quando a frase tem o número do caso, e devolve essa frase", () => {
    const told = (leadReplyText: string, asked: DiagnosisFactRef[] = ["impact"]) => toldDiagnosisFacts({ diagnosis: diagnosisCase, asked, leadReplyText });
    expect(told("Os computadores são antigos. Perdemos 12 vendas por semana.")).toEqual([{ factId: "pain-impact", quote: "Perdemos 12 vendas por semana." }]);
    expect(told("Perdemos 120 vendas por semana.")).toEqual([]);
    expect(told("Perdemos muitas vendas.")).toEqual([]);
  });

  it("aceita o número do prejuízo com separador de milhar", () => {
    const diagnosis = { ...diagnosisCase, impact: { ...diagnosisCase.impact, value: 1200 } };
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis, asked: ["impact"], leadReplyText });
    expect(told("Perdemos 1.200 vendas por semana.")).toEqual([{ factId: "pain-impact", quote: "Perdemos 1.200 vendas por semana." }]);
    expect(told("Perdemos 1200 vendas por semana.")).toHaveLength(1);
  });

  it("aceita o prejuízo com centavos zerados, e recusa centavos diferentes de zero e números maiores", () => {
    const diagnosis = { ...diagnosisCase, impact: { ...diagnosisCase.impact, value: 1200 } };
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis, asked: ["impact"], leadReplyText }).map((entry) => entry.quote);
    expect(told("Perdemos R$ 1.200,00 por mês.")).toEqual(["Perdemos R$ 1.200,00 por mês."]);
    expect(told("Perdemos R$ 1200,00 por mês.")).toHaveLength(1);
    expect(told("Perdemos 1.200 reais por mês.")).toHaveLength(1);
    expect(told("Perdemos 1.200,50 por mês.")).toEqual([]);
    expect(told("Perdemos 12.000 por mês.")).toEqual([]);
    expect(told("Perdemos 11200 por mês.")).toEqual([]);
  });

  it("não confunde o prejuízo de 12 com números que o contêm ou o imitam", () => {
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["impact"], leadReplyText }).map((entry) => entry.quote);
    for (const leadReplyText of ["Perdemos 120 vendas.", "Perdemos 12,5 vendas.", "Perdemos 12.000 vendas.", "Perdemos 1.200,50 vendas."]) {
      expect(told(leadReplyText)).toEqual([]);
    }
    expect(told("Perdemos R$ 12,00 por semana.")).toEqual(["Perdemos R$ 12,00 por semana."]);
  });

  it("não conta o prejuízo quando ele não foi perguntado", () => {
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause"], leadReplyText: "Perdemos 12 vendas por semana." })).toEqual([]);
  });

  it("conta a causa quando a fala tem a maior parte das palavras principais, e devolve a frase com mais palavras do fato", () => {
    const reply = "Oi! Os computadores são antigos e não rodam o sistema novo. Vocês conseguem ajudar?";
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause"], leadReplyText: reply }))
      .toEqual([{ factId: "pain-cause", quote: "Os computadores são antigos e não rodam o sistema novo." }]);
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause"],
      leadReplyText: "Os computadores são antigos. Não rodam o sistema novo." })[0].quote).toBe("Não rodam o sistema novo.");
  });

  it("separa a frase que termina em emoji, para citar só a parte do fato", () => {
    const reply = "Os computadores são antigos e não rodam o sistema novo 😅 Isso forma fila e os clientes desistem.";
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause", "consequence"], leadReplyText: reply }).map(({ quote }) => quote))
      .toEqual(["Os computadores são antigos e não rodam o sistema novo 😅", "Isso forma fila e os clientes desistem."]);
  });

  it("não conta a causa quando a fala diz outra coisa sobre o caixa", () => {
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause"],
      leadReplyText: "Normalmente no fechamento do movimento. A tela congela e trava o sistema." })).toEqual([]);
  });

  it("conta a consequência com radicais: 'fila' e 'filas', 'desistem' e 'desistirem'", () => {
    const reply = "Isso gera filas de espera no caixa, levando clientes a desistirem do processo de compra.";
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["consequence"], leadReplyText: reply }))
      .toEqual([{ factId: "pain-consequence", quote: reply }]);
  });

  it("com uma ou duas palavras principais, a fala precisa conter todas", () => {
    const diagnosis = { ...diagnosisCase, cause: "Fila longa." };
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis, asked: ["cause"], leadReplyText });
    expect(told("Tem fila no caixa.")).toEqual([]);
    expect(told("Tem fila longa no caixa.")).toHaveLength(1);
  });

  it("a causa de cinco palavras principais exige três: duas não contam, três contam", () => {
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause"], leadReplyText });
    expect(told("Os computadores são antigos.")).toEqual([]);
    expect(told("Computadores antigos rodam mal.")).toHaveLength(1);
  });

  it("um fato de duas palavras principais precisa das duas", () => {
    const diagnosis = { ...diagnosisCase, consequence: "Fila longa." };
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis, asked: ["consequence"], leadReplyText });
    expect(told("Longa espera no caixa.")).toEqual([]);
    expect(told("Tem fila no caixa.")).toEqual([]);
    expect(told("Tem fila longa.")).toHaveLength(1);
  });

  it("palavras que também estão no sintoma não contam, a menos que não sobre nenhuma", () => {
    const diagnosis = { ...diagnosisCase, symptom: "Caixa travando sempre.", cause: "Caixa travando por máquinas antigas." };
    const told = (leadReplyText: string) => toldDiagnosisFacts({ diagnosis, asked: ["cause"], leadReplyText });
    expect(told("O caixa trava sempre.")).toEqual([]);
    expect(told("Máquinas antigas.")).toHaveLength(1);
  });

  it("um fato sem palavras principais não é contado", () => {
    const diagnosis = { ...diagnosisCase, consequence: "Como para cada um." };
    expect(toldDiagnosisFacts({ diagnosis, asked: ["consequence"], leadReplyText: "Como para cada um." })).toEqual([]);
  });

  it("limita a citação a 240 caracteres", () => {
    const reply = `Os computadores são antigos e não rodam o sistema novo ${"x".repeat(300)}.`;
    const [entry] = toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["cause"], leadReplyText: reply });
    expect(entry.quote).toHaveLength(240);
  });

  it("devolve uma entrada por fato perguntado que a fala conta, na ordem perguntada", () => {
    const reply = "Os computadores são antigos e não rodam o sistema novo. Perdemos 12 vendas por semana.";
    expect(toldDiagnosisFacts({ diagnosis: diagnosisCase, asked: ["impact", "cause"], leadReplyText: reply }).map((entry) => entry.factId))
      .toEqual(["pain-impact", "pain-cause"]);
  });

  it("aceita as falas reais medidas: a consequência do Groq e o prejuízo do Groq contam", () => {
    const told = (asked: DiagnosisFactRef[], leadReplyText: string) => toldDiagnosisFacts({ diagnosis: diagnosisCase, asked, leadReplyText }).map((entry) => entry.factId);
    expect(told(["consequence"], "Quando o caixa trava, forma-se uma fila de atendimento e os clientes acabam desistindo, pois não conseguem ser atendidos a tempo.")).toEqual(["pain-consequence"]);
    expect(told(["impact"], "Perdemos 12 vendas por semana devido ao travamento do caixa.")).toEqual(["pain-impact"]);
    expect(told(["cause"], "O caixa começa a travar quando o sistema tenta acessar o hardware antigo, pois os computadores não rodam o sistema novo. Não sei exatamente o que acontece depois.")).toEqual(["pain-cause"]);
  });

  it.each([
    ["Oi! Os computadores são antigos e não rodam o sistema novo. Vocês conseguem ajudar?"],
    ["Oi! O caixa vive travando e forma fila. Perdemos 12 por semana."],
    ["OI! FORMA FILA E OS CLIENTES DESISTEM. Vocês conseguem ajudar?"],
    ["Oi, os computadores são antigos e não rodam o sistema novo, e por isso o caixa trava."],
    ["Oi! Forma fila e os clientes desistem!"],
  ])("a abertura não pode revelar o caso: %s", (opening) => {
    expect(openingKeepsCaseHidden(diagnosisCase, opening)).toBe(false);
  });

  it("a abertura não pode ter dois campos do caso iguais", () => {
    expect(openingKeepsCaseHidden({ ...diagnosisCase, cause: diagnosisCase.symptom }, "Oi! O caixa vive travando. Vocês conseguem ajudar?")).toBe(false);
  });

  it("a abertura não pode trazer o prejuízo com centavos zerados", () => {
    const diagnosis = { ...diagnosisCase, impact: { ...diagnosisCase.impact, value: 1200 } };
    expect(openingKeepsCaseHidden(diagnosis, "Oi! Perdemos R$ 1.200,00 por mês. Vocês conseguem ajudar?")).toBe(false);
    expect(openingKeepsCaseHidden(diagnosis, "Oi! Perdemos 1.200,50 por mês. Vocês conseguem ajudar?")).toBe(true);
  });

  it("recusa o caso cuja causa ou consequência não tem nenhuma palavra principal, para o próximo provedor tentar", () => {
    const opening = "Oi! O caixa vive travando. Vocês conseguem ajudar?";
    expect(openingKeepsCaseHidden({ ...diagnosisCase, cause: "A luz cai." }, opening)).toBe(false);
    expect(openingKeepsCaseHidden({ ...diagnosisCase, consequence: "Ela cai." }, opening)).toBe(false);
  });

  it("aceita a abertura que só traz o sintoma", () => {
    expect(openingKeepsCaseHidden(diagnosisCase, "Oi! O caixa vive travando. Vocês conseguem ajudar?")).toBe(true);
  });

  it("revela ao lead só os fatos liberados", () => {
    expect(revealedDiagnosisFacts(diagnosisCase, ["pain-cause"])).toEqual({ cause: diagnosisCase.cause });
  });
});

describe("Level 2 open summary", () => {
  const said = (summary: Partial<LevelTwoIntents["summary"]>) => ({ ...levelTwoIntents().summary, ...summary });
  const resolve = (intents: LevelTwoIntents, openSummary?: LevelTwoIntents["summary"], previousEvidence = known, message = "Mensagem do SDR.") =>
    resolveDiagnosisIntents(intents, { previousEvidence, openSummary, message, impact: diagnosisCase.impact });
  const outcomeOf = (intents: LevelTwoIntents, openSummary: LevelTwoIntents["summary"]) => summaryOutcome(diagnosisInput(resolve(intents, openSummary), known));
  const wrongNumber = { ...confirmedSummary, value: 48 };

  it.each<[string, LevelTwoIntents["summary"], Partial<LevelTwoIntents["summary"]>]>([
    ["a consequência que faltou", { ...confirmedSummary, consequence: "absent" }, { consequence: "matches" }],
    ["o número", wrongNumber, { value: 12 }],
    ["o período", { ...confirmedSummary, period: "por mês" }, { period: "por semana" }],
    ["a causa", { ...confirmedSummary, cause: "differs" }, { cause: "matches" }],
  ])("confirma o resumo quando a mensagem seguinte traz só %s", (_part, open, correction) => {
    expect(outcomeOf(levelTwoIntents({ summary: said(correction) }), open)).toBe("confirmed");
  });

  // The provider often answers no figure for a message that only corrects it, so the message itself is read.
  const afterMessage = (message: string, openSummary: LevelTwoIntents["summary"] = { ...confirmedSummary, value: 52, period: "por mês" }, change: Partial<LevelTwoIntents> = {}) =>
    summaryOutcome(diagnosisInput(resolve(levelTwoIntents(change), openSummary, known, message), known));

  it.each(["Desculpa. 12 vendas por semana.", "12", "12/semana", "Foi mal, 12 vendas semanais", "Doze por semana, né?", "Não são 52, são 12 por semana",
    "São 12 por semana, não 52 por mês", "Ah tá, 12 vendas toda semana"])("fecha o resumo quando a mensagem só corrige o número: %s", (message) => {
    expect(afterMessage(message)).toBe("confirmed");
    expect(afterMessage(message, undefined, { asked: ["impact"] })).toBe("confirmed");
  });

  it("aponta o número ou o período que continua errado na correção", () => {
    expect(afterMessage("Desculpa, 15 por semana")).toBe("wrong-summary");
    expect(afterMessage("Desculpa, quinze vendas")).toBe("wrong-summary");
    expect(afterMessage("Ah, 12 por mês então")).toBe("wrong-summary");
    expect(afterMessage("Ah, é por semana", { ...confirmedSummary, period: "por mês" })).toBe("confirmed");
  });

  it("só lê o número na mensagem quando ele está errado ou faltando no resumo aberto", () => {
    expect(afterMessage("Os 2 computadores são antigos", { ...confirmedSummary, cause: "differs" }, { summary: said({ cause: "matches" }) })).toBe("confirmed");
    expect(afterMessage("Desculpa, entendi errado")).toBeNull();
    expect(afterMessage("São 12 por semana", { ...confirmedSummary, value: 0, period: "not-said" })).toBe("confirmed");
    expect(resolve(levelTwoIntents(), undefined, known, "São 15 por semana").summary).toEqual(levelTwoIntents().summary);
  });

  it("aponta o novo erro quando a correção acerta o número e erra a causa", () => {
    const intents = resolve(levelTwoIntents({ summary: said({ value: 12, cause: "differs" }) }), wrongNumber);
    expect(summaryOutcome(diagnosisInput(intents, known))).toBe("wrong-summary");
    expect(summaryParts(diagnosisInput(intents, known))).toEqual(["cause"]);
  });

  it("um resumo vazio não toma o lugar do que ficou aberto", () => {
    const empty = resolve(levelTwoIntents({ summary: said({ present: true }) }), wrongNumber);
    expect(summaryOutcome(diagnosisInput(empty, known))).toBeNull();
    expect(openSummaryAfter(diagnosisInput(empty, known))).toBeUndefined();
  });

  it("completa o resumo mesmo quando a IA também marca como pergunta o que o SDR afirmou", () => {
    const open = { ...confirmedSummary, consequence: "absent" as const };
    expect(outcomeOf(levelTwoIntents({ asked: ["consequence"], summary: said({ consequence: "matches" }) }), open)).toBe("confirmed");
    expect(outcomeOf(levelTwoIntents({ asked: ["consequence", "impact"], summary: said({ consequence: "matches", value: 48, period: "por semana" }) }), open)).toBe("wrong-summary");
  });

  it("não julga o resumo aberto quando a mensagem não afirma nada ou faz uma pergunta", () => {
    expect(outcomeOf(levelTwoIntents(), wrongNumber)).toBeNull();
    expect(outcomeOf(levelTwoIntents({ asked: ["impact"], summary: said({ cause: "matches" }) }), wrongNumber)).toBeNull();
  });

  it("mantém aberto só o resumo errado ou incompleto", () => {
    const openAfter = (summary: LevelTwoIntents["summary"], previousEvidence = known) => openSummaryAfter(diagnosisInput(levelTwoIntents({ summary }), previousEvidence));
    const incomplete = { ...confirmedSummary, consequence: "absent" as const };
    expect(openAfter(wrongNumber)).toEqual(wrongNumber);
    expect(openAfter(incomplete)).toEqual(incomplete);
    expect(openAfter(confirmedSummary)).toBeUndefined();
    expect(openAfter(wrongNumber, known.slice(0, 1))).toBeUndefined();
    expect(openAfter(levelTwoIntents().summary)).toBeUndefined();
  });

  it.each<[string, Partial<LevelTwoIntents["summary"]>, string[]]>([
    ["a consequência ausente", { consequence: "absent" }, ["consequence"]],
    ["o número ausente", { value: 0 }, ["impact"]],
    ["o período errado", { period: "por mês" }, ["period"]],
    ["a causa e o número errados", { cause: "differs", value: 48 }, ["cause", "impact"]],
    ["nada", {}, []],
  ])("nomeia a parte do resumo a corrigir: %s", (_name, change, parts) => {
    expect(summaryParts(diagnosisInput(levelTwoIntents({ summary: { ...confirmedSummary, ...change } }), known))).toEqual(parts);
  });

  it("os avisos de cedo demais citam só o que o lead ainda não contou", () => {
    const early = levelTwoIntents({ offersSolution: true, summary: confirmedSummary });
    const labels = [SUMMARY_PART_LABELS.cause, SUMMARY_PART_LABELS.consequence, SUMMARY_PART_LABELS.impact];
    const cited = (previousEvidence: AssessmentEvidence[], disclosedFactIds?: string[]) => (["early-summary", "early-offer"] as const)
      .map((code) => labels.filter((label) => diagnosisNotice(code, diagnosisInput(early, previousEvidence, disclosedFactIds))?.includes(label)));
    expect(cited([])).toEqual([labels, labels]);
    expect(cited(known.slice(0, 2))).toEqual([[labels[2]], [labels[2]]]);
    expect(cited(known.slice(0, 1), ["pain-impact"])).toEqual([[labels[1]], [labels[1]]]);
    expect(diagnosisNotice("early-offer", diagnosisInput(early, known.slice(0, 2), ["pain-impact"]))).toBeNull();
  });

  it("o aviso muda conforme a parte e não existe para o resumo certo", () => {
    const notice = (change: Partial<LevelTwoIntents["summary"]>) => {
      const input = diagnosisInput(levelTwoIntents({ summary: { ...confirmedSummary, ...change } }), known);
      return diagnosisNotice(summaryOutcome(input)!, input);
    };
    const notices = [notice({ consequence: "absent" }), notice({ consequence: "differs" }), notice({ value: 48 }), notice({ period: "por mês" })];
    expect(new Set(notices).size).toBe(4);
    for (const text of notices) for (const secret of [diagnosisCase.cause, diagnosisCase.consequence, "12"]) expect(text).not.toContain(secret);
    expect(notice({})).toBeNull();
  });
});

describe("Level 2 classification reading", () => {
  const read = ({ causeQuote = "", consequenceQuote = "", ...summary }: Partial<Parameters<typeof readLevelTwoIntents>[0]["summary"]>) =>
    readLevelTwoIntents(classifiedIntents({ summary: { ...levelTwoIntents().summary, ...summary } }, { causeQuote, consequenceQuote }), diagnosisCase).summary;

  it("decide pelo trecho que o SDR escreveu, não só pela comparação da IA", () => {
    expect(read({ cause: "matches", causeQuote: " " }).cause).toBe("absent");
    expect(read({ consequence: "differs", consequenceQuote: "isso te faz perder dinheiro" }).consequence).toBe("differs");
    expect(read({ cause: "matches", causeQuote: "as máquinas são antigas" }).cause).toBe("matches");
  });

  it("copiar a queixa do lead não é afirmar uma causa", () => {
    expect(read({ cause: "absent", causeQuote: "o caixa trava" }).cause).toBe("absent");
    expect(read({ cause: "differs", causeQuote: "o caixa vive travando" }).cause).toBe("absent");
    expect(read({ cause: "differs", causeQuote: "o caixa trava por causa da internet" }).cause).toBe("differs");
  });

  it("o número do prejuízo sozinho não é a consequência", () => {
    const consequence = (consequenceQuote: string) => read({ value: 45, consequence: "matches", consequenceQuote }).consequence;
    for (const quote of ["isso custa 45 horas por mês", "vocês perdem 45 horas", "45 vendas perdidas por mês"]) expect(consequence(quote)).toBe("absent");
    expect(consequence("vocês perdem 45 horas por mês refazendo pedidos")).toBe("matches");
    expect(consequence("isso custa quarenta e cinco horas por mês")).toBe("absent");
    expect(read({ value: 1200, consequence: "matches", consequenceQuote: "isso custa 1.200 reais por mês" }).consequence).toBe("absent");
    expect(consequence("você perde tempo esperando reiniciar, 45 horas por mês")).toBe("matches");
    expect(consequence("você perde tempo esperando reiniciar")).toBe("matches");
  });

  it("reconhece o fato pelas palavras, mesmo quando a IA o copia no lugar errado", () => {
    expect(read({ cause: "differs", causeQuote: "forma fila e os clientes desistem" })).toMatchObject({ cause: "absent", consequence: "matches" });
    expect(read({ consequence: "differs", consequenceQuote: "os computadores são antigos e não rodam o sistema novo" })).toMatchObject({ cause: "matches", consequence: "absent" });
    expect(read({ cause: "matches", causeQuote: "os computadores antigos não rodam o sistema novo e isso forma fila e os clientes desistem" })).toMatchObject({ cause: "matches", consequence: "matches" });
    expect(read({ value: 12, cause: "differs", causeQuote: "forma fila e os clientes desistem", consequence: "differs", consequenceQuote: "isso custa 12 vendas por semana" }))
      .toMatchObject({ cause: "absent", consequence: "matches" });
  });

  it("não leva os trechos adiante", () => {
    expect(Object.keys(read({ causeQuote: "as máquinas são antigas", cause: "matches" })).sort()).toEqual(Object.keys(levelTwoIntents().summary).sort());
  });
});

describe("Level 2 guesses", () => {
  const guess = (overrides: Partial<LevelTwoIntents["summary"]>, asked: DiagnosisFactRef[] = [], previousEvidence: AssessmentEvidence[] = []) => {
    const intents = resolveDiagnosisIntents(levelTwoIntents({ asked, summary: { ...levelTwoIntents().summary, ...overrides } }), { previousEvidence, message: "Mensagem do SDR.", impact: diagnosisCase.impact });
    return { asked: intents.asked, wrong: wrongGuesses(diagnosisInput(intents, previousEvidence)) };
  };

  it("o palpite errado não pergunta o fato, mesmo quando a IA diz que pergunta", () => {
    expect(guess({ cause: "differs" }, ["cause"])).toEqual({ asked: [], wrong: ["cause"] });
  });

  it("o palpite errado não apaga a outra pergunta da mensagem", () => {
    expect(guess({ cause: "differs" }, ["consequence"])).toEqual({ asked: ["consequence"], wrong: ["cause"] });
  });

  it("o palpite certo vale como pergunta", () => {
    expect(guess({ cause: "matches" })).toEqual({ asked: ["cause"], wrong: [] });
  });

  it("repetir um fato já contado não é palpite nem pergunta", () => {
    expect(guess({ cause: "matches" }, ["impact"], known.slice(0, 1))).toEqual({ asked: ["impact"], wrong: [] });
    expect(guess({ cause: "differs" }, ["impact"], known.slice(0, 1))).toEqual({ asked: ["impact"], wrong: [] });
  });

  it("perguntar o número com um chute continua sendo pergunta enquanto o lead não o contou", () => {
    expect(guess({ value: 5 }, ["impact"]).asked).toEqual(["impact"]);
    expect(guess({ value: 5 }, ["impact"], known).asked).toEqual([]);
  });

  it("um resumo cedo demais não libera os fatos que acertou", () => {
    expect(guess({ present: true, cause: "matches", consequence: "matches" }).asked).toEqual([]);
  });
});

describe("Level 2 loss figure", () => {
  const told = (value: number, leadReplyText: string) => toldDiagnosisFacts({ diagnosis: { ...diagnosisCase, impact: { ...diagnosisCase.impact, value } }, asked: ["impact"], leadReplyText });

  it.each([
    [40, "Quarenta horas de retrabalho por semana."],
    [45, "São quarenta e cinco horas por mês."],
    [22, "Perco vinte e duas vendas por mês."],
    [2, "Umas duas por dia."],
    [15, "Quinze horas por semana."],
    [3, "São três por dia."],
  ])("conta %i escrito por extenso", (value, reply) => {
    expect(told(value, reply)).toEqual([{ factId: "pain-impact", quote: reply }]);
  });

  it.each([
    [40, "Quarenta e cinco horas por mês."],
    [5, "Quarenta e cinco horas por mês."],
    [2, "Vinte e duas vendas por mês."],
    [7, "Setenta horas por mês."],
  ])("não conta %i dentro de outro número por extenso", (value, reply) => {
    expect(told(value, reply)).toEqual([]);
  });

  it("a abertura também não pode trazer o prejuízo por extenso", () => {
    expect(openingKeepsCaseHidden(diagnosisCase, "Oi! O caixa vive travando e perco doze vendas por semana. Vocês ajudam?")).toBe(false);
  });

  it("um número pequeno por extenso na abertura não recusa o caso", () => {
    const diagnosis = { ...diagnosisCase, impact: { ...diagnosisCase.impact, value: 3 } };
    expect(openingKeepsCaseHidden(diagnosis, "Oi! Faz três semanas que o caixa vive travando. Vocês ajudam?")).toBe(true);
    expect(openingKeepsCaseHidden(diagnosis, "Oi! O caixa vive travando e perco 3 vendas. Vocês ajudam?")).toBe(false);
  });

  it("limita o prejuízo ao teto do período, menos em reais", () => {
    for (const value of [61, 450, 1200, 9999]) {
      const limited = realisticImpact({ value, unit: "horas de espera", period: "por mês" });
      expect(limited.value).toBeGreaterThanOrEqual(2);
      expect(limited.value).toBeLessThanOrEqual(60);
    }
    expect(realisticImpact({ value: 40, unit: "horas de espera", period: "por semana" }).value).toBeLessThanOrEqual(20);
    expect(realisticImpact({ value: 12, unit: "vendas perdidas", period: "por semana" })).toEqual({ value: 12, unit: "vendas perdidas", period: "por semana" });
    expect(realisticImpact({ value: 300, unit: "reais", period: "por mês" }).value).toBe(300);
  });

  it("tira o período repetido da unidade", () => {
    expect(realisticImpact({ value: 15, unit: "vendas por mês", period: "por mês" }).unit).toBe("vendas");
    expect(realisticImpact({ value: 15, unit: "vendas por mes", period: "por mês" }).unit).toBe("vendas");
    expect(realisticImpact({ value: 15, unit: "por mês", period: "por mês" }).unit).toBe("por mês");
  });
});
