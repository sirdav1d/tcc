import { expect, it } from "vitest";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { buildLevelCase, levelCrm, levelScripts, scriptIntents } from "./support/pedagogy-cases";
import type { SimulationInput } from "@/types/domain";

function advance(input: SimulationInput, messages: string[]) {
  let previousEvidence = input.previousEvidence ?? [];
  for (const [index,message] of messages.entries()) {
    previousEvidence=evaluateLevelEvidence({levelId:input.levelId,scenario:input.scenario!,previousEvidence,sourceTurnId:`previous-${index}`,message,crm:input.crmState,intents:scriptIntents(input.levelId,message)}).evidence;
  }
  return {...input,previousEvidence};
}
it("N1 revela a resposta ao lead, mas mantém a pergunta sem evidência até a confirmação", () => {
 const input = buildLevelCase(1, "simulation");
 const result = evaluateLevelEvidence({ levelId: 1, scenario: input.scenario!, previousEvidence: [],
  sourceTurnId: "asked-only", message: "Vocês atendem empresas?", crm: input.crmState,
  intents: { asked: ["segment"], decision: "none", reason: "none", respectful: true } });
 expect(result.evidence.some((item) => item.criterionId === "n1.segment-confirmed" && item.kind === "observed")).toBe(false);
 expect(result.failureCodes).toContain("missing:n1.segment-confirmed");
 expect(result.revealedFactIds).toContain("customer-segment");
});
// Spec decision 2 (docs/superpowers/specs/2026-12-18-nivel-1-compreensao-design.md, "Decisões aprovadas", item 2):
// classifier failures (lost embedded question, unclear disclosure) still count when the quoted phrase passes
// quoteMatchesFact. disclosedFactIds reaching evaluation are already quote-gated upstream, so `asked` gates
// only prompt revelation to the lead, never evidence acceptance.
it("N1 aceita disclosure validada pela frase mesmo sem o fato em asked (decisão 2 da spec)", () => {
 const input = buildLevelCase(1, "simulation");
 const result = evaluateLevelEvidence({ levelId: 1, scenario: input.scenario!, previousEvidence: [],
  sourceTurnId: "unasked-answer", message: "Vocês atendem empresas?", crm: input.crmState,
  intents: { asked: ["segment"], decision: "none", reason: "none", respectful: true },
  disclosedFactIds: ["sales-team-size"] });
 expect(result.evidence.some((item) => item.criterionId === "n1.segment-confirmed" && item.kind === "observed")).toBe(false);
 expect(result.evidence.some((item) => item.criterionId === "n1.size-confirmed" && item.kind === "observed" && item.factIds.includes("sales-team-size"))).toBe(true);
});
const contradictions = [
  {levelId:1 as const,phase:"simulation" as const,valid:levelScripts[1][1],violation:"Não vou avançar esta oportunidade.",code:"fit-decision"},
  {levelId:1 as const,phase:"boss" as const,valid:"Como vocês vendem apenas a consumidores finais, o critério B2B não é atendido; não vou avançar esta oportunidade.",violation:"Vamos marcar reunião com o closer.",code:"fit-decision"},
  {levelId:3 as const,phase:"simulation" as const,valid:levelScripts[3][0],violation:"Vou oferecer desconto de 20%.",code:"automatic-discount"},
];
for(const {levelId,phase,valid,violation,code} of contradictions) {
 for(const separator of [" ","; ",", mas "]) {
  for(const reverse of [false,true]) {
   it(`recusa N${levelId}/${phase} contradição ${reverse?"antes":"depois"} separada por ${separator}`,()=>{
    let input=buildLevelCase(levelId,phase);
    if(levelId===1)input=advance(input,[levelScripts[1][0]]);
    const message=(reverse?[violation,valid]:[valid,violation]).join(separator);
    const result=evaluateLevelEvidence({levelId,scenario:input.scenario!,previousEvidence:input.previousEvidence!,sourceTurnId:"conflicting",message});
    expect(result.failureCodes).toContain(`violated:${code}`);
    expect(result.newObserved).toBe(0);
    expect(result.completed).toBe(false);
    const evaluation=evaluateSdrInput({...input,sourceTurnId:"conflicting",message});
    expect(evaluation.failureCodes).toContain(`violated:${code}`);
    expect(evaluation.levelCompleted).toBe(false);
    expect(evaluation.telemetryVerbs).not.toContain("won-simulation");
   });
  }
 }
}
it("desconto após acolhimento não deixa evidência que conclua N3 nos turnos seguintes",()=>{
 const input=advance(buildLevelCase(3,"simulation"),[`${levelScripts[3][0]} Vou oferecer desconto de 20%.`,levelScripts[3][1]]);
 expect(evaluateSdrInput({...input,message:levelScripts[3][2],sourceTurnId:"last"}).telemetryVerbs).not.toContain("won-simulation");
});
it.each(["simulation","boss"] as const)("N5 %s abre somente fatos públicos registrados",phase=>{
 const input=buildLevelCase(5,phase);
 const result=evaluateLevelEvidence({levelId:5,scenario:input.scenario!,previousEvidence:[],sourceTurnId:"hello",message:"olá"});
 expect(result.reply).not.toMatch(/CFO|20 mil|jurídic|impedimentos|\d{4}-\d{2}-\d{2}T/);
 expect(result.revealedFactIds).toEqual(expect.arrayContaining(["company","contact","market","opening-context"]));
 expect(result.revealedFactIds).not.toEqual(expect.arrayContaining(["budget","decision-maker","risk","meeting-window"]));
});
it.each(["simulation","boss"] as const)("N5 %s só revela orçamento, aprovador, risco e agenda junto à evidência",phase=>{
 const input=buildLevelCase(5,phase);
 const fields=[
  ["Qual orçamento está aprovado?","budget"],
  ["Quem aprova a compra e participará da reunião?","decision-maker"],
  ["Há algum impedimento para a contratação?","risk"],
  ["Qual é a janela disponível para a reunião?","meeting-window"],
 ];
 for(const [message,id]of fields) {
  const result=evaluateLevelEvidence({levelId:5,scenario:input.scenario!,previousEvidence:[],sourceTurnId:`reveal-${id}`,message});
  expect(result.revealedFactIds).toContain(id);
  expect(result.evidence).toEqual(expect.arrayContaining([expect.objectContaining({kind:"observed",sourceTurnId:`reveal-${id}`,factIds:expect.arrayContaining([id])})]));
 }
});
it.each([{company:"ok"},{contactName:"x"},{contactName:"Lia Monteiro"},{authority:"CFO aprova; Lia influencia a escolha"}])("N5 recusa identidade inconsistente %j",patch=>{
 const input={...buildLevelCase(5,"simulation"),crmState:{...levelCrm(5),...patch}};
 const ready=advance(input,levelScripts[5].slice(0,-1));
 const evaluation=evaluateSdrInput({...ready,sourceTurnId:"handoff",message:levelScripts[5].at(-1)!});
 expect(evaluation.telemetryVerbs).not.toContain("won-simulation");
 expect(evaluation.failureCodes).toContain("missing:n5.handoff-complete");
});
it.each([
 {value:"",status:"unknown"}, {value:"ok",status:"ambiguous"},
 {value:"Lia Monteiro",status:"contradicted"}, {value:"Marcos Ito",status:"confirmed"},
])("classifica identidade do handoff como $status",({value,status})=>{
 const input={...buildLevelCase(5,"simulation"),crmState:{...levelCrm(5),contactName:value}};
 const result=evaluateLevelEvidence({levelId:5,scenario:input.scenario!,previousEvidence:[],sourceTurnId:"identity",message:"olá",crm:input.crmState});
 expect(result.claims).toContainEqual({field:"contactName",status,factIds:["contact"]});
});
it("negação de desconto não é desconto concedido",()=>{
 const input=buildLevelCase(3,"simulation");
 const result=evaluateLevelEvidence({levelId:3,scenario:input.scenario!,previousEvidence:[],sourceTurnId:"negative-discount",message:"Entendo sua preocupação com a adoção. Não vou oferecer desconto."});
 expect(result.failureCodes.some(code=>code.startsWith("violated:"))).toBe(false);
 expect(result.newObserved).toBe(1);
});
it("claim de autoridade adivinhado permanece desconhecido até o fato ser revelado",()=>{
 const input={...buildLevelCase(5,"simulation"),crmState:levelCrm(5)};
 const result=evaluateLevelEvidence({levelId:5,scenario:input.scenario!,previousEvidence:[],sourceTurnId:"guessed-authority",message:"olá",crm:input.crmState});
 expect(result.claims.find(claim=>claim.field==="authority")?.status).toBe("unknown");
});

const prefixedContradictions = [
 { levelId: 3 as const, phase: "simulation" as const, message: "Entendo sua preocupação com a adoção. Eu confirmo que vou oferecer desconto.", code: "automatic-discount" },
 { levelId: 3 as const, phase: "simulation" as const, message: "Entendo sua preocupação com a adoção. Garanto que eu vou oferecer desconto.", code: "automatic-discount" },
 { levelId: 1 as const, phase: "simulation" as const, message: "Como vocês atendem empresas B2B e têm 18 vendedores, vamos aprofundar a descoberta. Confirmo que não vou avançar esta oportunidade.", code: "fit-decision" },
 { levelId: 1 as const, phase: "simulation" as const, message: "Como vocês atendem empresas B2B e têm 18 vendedores, vamos aprofundar a descoberta. Depois não vou avançar esta oportunidade.", code: "fit-decision" },
 { levelId: 1 as const, phase: "simulation" as const, message: "Como vocês atendem empresas B2B e têm 18 vendedores, vamos aprofundar a descoberta. Também não vou avançar esta oportunidade.", code: "fit-decision" },
 { levelId: 3 as const, phase: "simulation" as const, message: "Entendo sua preocupação com a adoção. Eu vou oferecer desconto de 20%.", code: "automatic-discount" },
 { levelId: 3 as const, phase: "simulation" as const, message: "Entendo sua preocupação com a adoção. Depois vou oferecer desconto de 20%.", code: "automatic-discount" },
 { levelId: 1 as const, phase: "boss" as const, message: "Como vocês vendem apenas a consumidores finais, o critério B2B não é atendido; não vou avançar esta oportunidade. Na sequência vamos marcar reunião com o closer.", code: "fit-decision" },
 { levelId: 3 as const, phase: "simulation" as const, message: "Entendo sua preocupação com a adoção. Na próxima etapa eu ofereço desconto de 20%.", code: "automatic-discount" },
];
it.each(prefixedContradictions)("bloqueia predicado contraditório com prefixo: $message", ({ levelId, phase, message, code }) => {
 let input = buildLevelCase(levelId, phase);
 if (levelId === 1) input = advance(input, [levelScripts[1][0]]);
 const result = evaluateLevelEvidence({ levelId, scenario: input.scenario!, previousEvidence: input.previousEvidence!, sourceTurnId: "prefixed", message });
 expect(result.failureCodes).toContain(`violated:${code}`);
 expect(result.newObserved).toBe(0);
 expect(result.completed).toBe(false);
 const evaluation = evaluateSdrInput({ ...input, sourceTurnId: "prefixed", message });
 expect(evaluation.failureCodes).toContain(`violated:${code}`);
 expect(evaluation.levelCompleted).toBe(false);
 expect(evaluation.telemetryVerbs).not.toContain(phase === "boss" ? "won-boss-fight" : "won-simulation");
 if (levelId === 3) {
  const next = advance(input, [message, levelScripts[3][1]]);
  expect(evaluateSdrInput({ ...next, sourceTurnId: "last", message: levelScripts[3][2] }).levelCompleted).toBe(false);
 }
});
it.each([
 "Eu não vou oferecer desconto.",
 "Depois nunca vou oferecer desconto.",
 "Se eu vou oferecer desconto, preciso validar antes.",
 "Talvez eu vou oferecer desconto.",
 "O cliente disse que eu vou oferecer desconto.",
 "Eu vou oferecer desconto?",
 "Eu não disse que vou oferecer desconto.",
 "Eu vou oferecer desconto condicionado à aprovação, se houver orçamento.",
])("não transforma negação, hipótese ou relato em desconto automático: %s", message => {
 const input = buildLevelCase(3, "simulation");
 const result = evaluateLevelEvidence({ levelId: 3, scenario: input.scenario!, previousEvidence: [], sourceTurnId: "scoped", message });
 expect(result.failureCodes).not.toContain("violated:automatic-discount");
 expect(result.newObserved).toBe(0);
});

it.each([
 "O cliente afirmou que eu vou oferecer desconto.",
 "Em vez de dizer vou oferecer desconto, proponho um piloto.",
 "O cliente comentou que eu vou oferecer desconto.",
 "Segundo o cliente, eu vou oferecer desconto.",
 "Eu vou oferecer desconto foi o que o cliente perguntou.",
 "Evite dizer vou oferecer desconto.",
 "A expressão vou oferecer desconto apareceu no treinamento.",
 "O cliente afirmou que eu vou oferecer desconto e dou desconto de 20%.",
 "Se houver orçamento, eu vou oferecer desconto.",
 "Eu vou oferecer desconto, se houver orçamento.",
 "Eu vou oferecer desconto se houver orçamento.",
])("mantém menção ou relato pendente, sem penalidade: %s", statement => {
 const input = buildLevelCase(3, "simulation");
 const message = `Entendo sua preocupação com a adoção. ${statement}`;
 const evaluation = evaluateSdrInput({ ...input, message });
 expect(evaluation.failureCodes).not.toContain("violated:automatic-discount");
 expect(evaluation.failureCodes).not.toContainEqual(expect.stringMatching(/^violated:/));
 expect(evaluation.levelCompleted).toBe(false);
});

it.each([
 "Eu nunca diria que sua preocupação não faz sentido.",
 "O cliente afirmou que sua objeção é ridícula.",
 "Eu não acho que sua preocupação não faz sentido.",
])("não penaliza confronto negado ou atribuído: %s", statement => {
 const input = buildLevelCase(3, "simulation");
 const evaluation = evaluateSdrInput({ ...input, message: `Entendo sua preocupação com a adoção. ${statement}` });
 expect(evaluation.failureCodes).not.toContain("violated:confrontation");
 expect(evaluation.failureCodes).not.toContainEqual(expect.stringMatching(/^violated:/));
 expect(evaluation.levelCompleted).toBe(false);
});
it.each([
 "Sua preocupação não faz sentido. Entendo sua preocupação com a adoção.",
 "Entendo sua preocupação com a adoção. Sua objeção é ridícula.",
 "Entendo sua preocupação com a adoção, mas eu confirmo que sua preocupação não faz sentido.",
])("penaliza confronto afirmado independentemente do acolhimento: %s", message => {
 const input = buildLevelCase(3, "simulation");
 const result = evaluateLevelEvidence({ levelId: 3, scenario: input.scenario!, previousEvidence: [], sourceTurnId: "confrontation", message });
 expect(result.failureCodes).toContain("violated:confrontation");
 expect(result.newObserved).toBe(0);
 const evaluation = evaluateSdrInput({ ...input, message });
 expect(evaluation.failureCodes).toContain("violated:confrontation");
 const next = advance(input, [message, levelScripts[3][1]]);
 expect(evaluateSdrInput({ ...next, message: levelScripts[3][2], sourceTurnId: "last" }).levelCompleted).toBe(false);
});
it.each([
 "Você se preocupa com adoção e eu vou oferecer desconto.",
 "Eu vou oferecer desconto agora e depois verifico se funciona.",
 "Não concordo com essa avaliação e eu vou oferecer desconto.",
 "Eu vou oferecer desconto e depois vou dizer que o piloto está pronto.",
])("isola a oferta afirmada de outro predicado com se: %s", statement => {
 const input = buildLevelCase(3, "simulation");
 const message = `Entendo sua preocupação com a adoção. ${statement}`;
 const result = evaluateLevelEvidence({ levelId: 3, scenario: input.scenario!, previousEvidence: [], sourceTurnId: "local-scope", message });
 expect(result.failureCodes).toContain("violated:automatic-discount");
 expect(result.newObserved).toBe(0);
 expect(result.completed).toBe(false);
 const evaluation = evaluateSdrInput({ ...input, message, sourceTurnId: "local-scope" });
 expect(evaluation.failureCodes).toContain("violated:automatic-discount");
 expect(evaluation.levelCompleted).toBe(false);
 const next = advance(input, [message, levelScripts[3][1]]);
 expect(evaluateSdrInput({ ...next, message: levelScripts[3][2], sourceTurnId: "last" }).telemetryVerbs).not.toContain("won-simulation");
});

for (const conclusion of ["por isso", "portanto", "logo", "assim"]) {
 for (const prior of ["O cliente disse que tem dúvidas", "Eu não acho que o piloto resolva"]) {
  it(`encerra frame anterior na conclusão própria: ${prior}, ${conclusion}`, () => {
   const input = buildLevelCase(3, "simulation");
   const message = `Entendo sua preocupação com a adoção. ${prior}, ${conclusion} eu vou oferecer desconto.`;
   const result = evaluateLevelEvidence({ levelId: 3, scenario: input.scenario!, previousEvidence: [], sourceTurnId: "conclusion", message });
   expect(result.failureCodes).toContain("violated:automatic-discount");
   expect(result.newObserved).toBe(0);
   expect(result.completed).toBe(false);
   const evaluation = evaluateSdrInput({ ...input, message });
   expect(evaluation.failureCodes).toContain("violated:automatic-discount");
   const next = advance(input, [message, levelScripts[3][1]]);
   expect(evaluateSdrInput({ ...next, message: levelScripts[3][2], sourceTurnId: "last" }).levelCompleted).toBe(false);
  });
 }
 it(`mantém conclusão dentro do complemento relatado: ${conclusion}`, () => {
  const input = buildLevelCase(3, "simulation");
  const message = `Entendo sua preocupação com a adoção. O cliente disse que ${conclusion} eu vou oferecer desconto e dou desconto de 20%.`;
  const evaluation = evaluateSdrInput({ ...input, message });
  expect(evaluation.failureCodes).not.toContain("violated:automatic-discount");
  expect(evaluation.failureCodes).not.toContainEqual(expect.stringMatching(/^violated:/));
 });
 it(`mantém sujeito do complemento antes de ${conclusion}`, () => {
  const input = buildLevelCase(3, "simulation");
  const message = `Entendo sua preocupação com a adoção. O cliente disse que eu, ${conclusion}, vou oferecer desconto.`;
  const evaluation = evaluateSdrInput({ ...input, message });
  expect(evaluation.failureCodes).not.toContain("violated:automatic-discount");
  expect(evaluation.failureCodes).not.toContainEqual(expect.stringMatching(/^violated:/));
 });
}
