import { describe, expect, it } from "vitest";
import { reviewDiagnosis } from "@/helpers/game/diagnosis-review";
import { caseOpening, leadCase } from "./support/lead-case";
import type { DiagnosisJudgement } from "@/types/pedagogy";

const replies = ["Comprei em 2019, já veio com 16 GB.", "Engasga só nos lançamentos."];
const text = "Ela comprou em 2019, já tem 16 GB e engasga só nos lançamentos. Precisa de placa de vídeo.";
// What the diagnosis says about each excerpt of the lead.
const WRITTEN: Record<string, string> = { "Comprei em 2019": "comprou em 2019", "em 2019": "em 2019", "já veio com 16 GB": "já tem 16 GB",
  "Comprei em 2019, já veio com 16 GB": "comprou em 2019, já tem 16 GB", "só nos lançamentos": "só nos lançamentos" };
const support = (leadQuote: string, diagnosisQuote = WRITTEN[leadQuote] ?? "comprou em 2019") => ({ leadQuote, diagnosisQuote });
const good: DiagnosisJudgement = { conclusion: "matches", conclusionQuote: "Precisa de placa de vídeo",
  supports: [support("Comprei em 2019"), support("só nos lançamentos")], invented: [], comment: "Bom." };
const told = [{ clueId: "today-1", quote: "Comprei em 2019" }, { clueId: "obstacle-1", quote: "só nos lançamentos" }];
const review = (judgement: DiagnosisJudgement, diagnosis = text) =>
  reviewDiagnosis({ judgement, diagnosis, need: leadCase.need, opening: caseOpening, leadReplies: replies, clues: leadCase.clues, told });

describe("aprovação do diagnóstico", () => {
  it("aprova conclusão certa com dois apoios da conversa", () => {
    expect(review(good)).toMatchObject({ approved: true, problem: null });
    expect(review(good).supports).toHaveLength(2);
  });
  it("aceita duas informações da mesma fala", () => {
    expect(review({ ...good, supports: [support("Comprei em 2019"), support("já veio com 16 GB")] }).approved).toBe(true);
  });
  it("conta uma vez só o mesmo fato repetido", () => {
    expect(review({ ...good, supports: [support("Comprei em 2019"), support("em 2019")] }).problem).toBe("support");
  });
  it("descarta apoio que o lead não disse, o que só está na abertura e o trecho fora do diagnóstico", () => {
    expect(review({ ...good, supports: [support("Comprei em 2019"), support("Quero colocar mais memória")] }).problem).toBe("support");
    expect(review({ ...good, supports: [support("Comprei em 2019"), support("só nos lançamentos", "tem gato")] }).problem).toBe("support");
  });
  it.each(["differs", "absent"] as const)("reprova pela conclusão quando ela é %s, mesmo com apoios", (conclusion) => {
    expect(review({ ...good, conclusion })).toMatchObject({ approved: false, problem: "conclusion" });
  });
  it("reprova o que foi atribuído ao lead sem ele dizer", () => {
    expect(review({ ...good, invented: ["tem três filhos"] }, `${text} Ela tem três filhos.`)).toMatchObject({ problem: "invented", invented: "tem três filhos" });
  });
  it("ignora acusação sem base: trecho fora do diagnóstico ou dito pelo lead, inclusive na abertura", () => {
    expect(review({ ...good, invented: ["mora em Recife", "Comprei em 2019"] }).approved).toBe(true);
    expect(review({ ...good, invented: ["mais memória"] }, `${text} Ela quer mais memória.`).approved).toBe(true);
  });
  it("não acusa de inventado o que o lead disse com outra pessoa do verbo", () => {
    expect(review({ ...good, invented: ["Ela comprou em 2019"] }).approved).toBe(true);
  });
  it("conta duas informações quando um apoio cita a fala inteira e outros dois citam partes dela", () => {
    const supports = [support("Comprei em 2019, já veio com 16 GB"), support("Comprei em 2019"), support("já veio com 16 GB")];
    expect(review({ ...good, supports }).supports).toHaveLength(2);
  });
  it("não conta como apoio um trecho do diagnóstico que não fala do que o lead disse", () => {
    const supports = [support("Comprei em 2019"), support("só nos lançamentos")];
    const vague = supports.map((item) => ({ ...item, diagnosisQuote: "Precisa de placa de vídeo" }));
    expect(review({ ...good, supports: vague }).problem).toBe("support");
  });
  it("mostra só o primeiro problema: conclusão, inventado, apoio", () => {
    expect(review({ ...good, conclusion: "differs", invented: ["tem três filhos"], supports: [] }, `${text} Ela tem três filhos.`).problem).toBe("conclusion");
  });
  it("aponta a etapa de uma pista decisiva contada e não usada", () => {
    const judgement = { ...good, conclusion: "differs" as const, supports: [support("Comprei em 2019")] };
    expect(review(judgement).missedStage).toBe("obstacle");
    expect(review({ ...judgement, supports: good.supports }).missedStage).toBeNull();
  });
});
