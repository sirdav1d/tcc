import { buildCrmState, buildJourney, buildSimulationEvaluation } from "./simulation";
import { buildAttemptDiagnosis } from "./diagnosis-view";
import { buildAttemptNegotiation } from "./attempt-negotiation";
import type { AttemptSale, AttemptView, TurnResult } from "@/types/simulation";
// The lead has opened and the seller has already spoken, so the message field is free. A test about the opening asks for no messages.
export const TALKING: AttemptView["messages"] = [{ id: "o", role: "assistant", content: "Oi! Vocês conseguem me ajudar?" }, { id: "s", role: "user", content: "Claro! Posso fazer algumas perguntas?" }];
export function buildAttempt(overrides: Partial<AttemptView> = {}): AttemptView {
 return { id:"11111111-1111-4111-8111-111111111111",levelId:5,phase:"simulation",status:"active",stateVersion:0,crmVersion:0,crm:buildCrmState(),messages:TALKING,serverNow:"2026-09-07T20:00:00Z",activeElapsedMs:0,clockPaused:false,bossTimeLimitMs:480_000,terminationReason:null,lead:null,observedCriteria:[],checklist:[],...overrides };
}
export function buildTurnResult(requestId: string, attempt=buildAttempt()): TurnResult {
 return {requestId,attempt,journey:buildJourney({currentLevel:attempt.levelId,phase:attempt.phase,version:attempt.stateVersion}),evaluation:buildSimulationEvaluation()};
}
// An active Level 4 attempt at one moment of the sale, with the parts the server view sends by then.
export function buildSaleAttempt(moment: AttemptSale["moment"], gate: AttemptSale["gate"] = null, overrides: Partial<AttemptView> = {}): AttemptView {
  const reached = ["profile", "problem", "offer"].indexOf(moment);
  const answered = reached > 0 || gate === "decide";
  const offer = { product: "computador para trabalho pesado", price: 1600, payment: "em até 3 vezes no cartão", delivery: "em até 7 dias úteis" };
  const stages = (["today", "obstacle"] as const).map((id) => ({ id, done: reached > 1 || gate === "send-offer" }));
  return buildAttempt({
    levelId: 4, stateVersion: 1, lead: { name: "Renata Lima", role: null, disc: null },
    messages: [{ id: "o", role: "assistant", content: "Meu computador não dá conta." }, { id: "u", role: "user", content: "Oi, Renata!" }, { id: "a", role: "assistant", content: "Pode perguntar." }],
    checklist: [{ id: "segment", label: "Segmento", state: "verified-ok", answer: "É para mim." }, { id: "red-flag:0", label: "Revenda", state: answered ? "verified-ok" : "pending" }],
    diagnosis: reached > 0 ? buildAttemptDiagnosis({ stages, hints: [{ topic: "uso", question: "Usa todo dia?" }, { topic: "falhas", question: "Quando ele trava?" }] }) : null,
    negotiation: reached > 1 ? buildAttemptNegotiation({ offer }) : null,
    sale: { moment, gate, offer: reached > 1 || gate === "send-offer" ? offer : null },
    ...overrides,
  });
}
export const MEETING_SLOTS = [{ id: "s1", label: "quinta-feira, 08/01, às 10h" }, { id: "s2", label: "quinta-feira, 08/01, às 15h" }, { id: "s3", label: "sexta-feira, 09/01, às 10h" }, { id: "s4", label: "sexta-feira, 09/01, às 15h" }];
export const FULL_CRM = { ...buildCrmState(), contactName: "Renata", budget: "R$ 1.500", authority: "Renata", pain: "O computador trava", timing: "14 dias", notes: "Preço, fechou com a garantia" };
// The same conversation at Level 5, which shows no checklist, stage or idea while it runs, plus the handoff once the lead is convinced.
export function buildLevelFiveAttempt(moment: AttemptSale["moment"], gate: AttemptSale["gate"] = null, overrides: Partial<AttemptView> = {}): AttemptView {
  const { negotiation, sale, ...conversation } = buildSaleAttempt(moment === "handoff" ? "offer" : moment, gate);
  return {
    ...conversation, levelId: 5, checklist: [], diagnosis: undefined, negotiation: negotiation && { ...negotiation, stages: [], hint: null },
    sale: { ...sale!, moment, slots: gate === "schedule" ? MEETING_SLOTS : null, handoff: moment === "handoff" ? { reportsLeft: 2, notice: null, result: null } : null },
    ...overrides,
  };
}
