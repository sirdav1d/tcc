import { ICP_SEGMENT_LABELS } from "@/constants/tenant-config";
import type { AssessmentEvidence, IcpCriterionRef, PedagogyScenario, LevelOneIntents } from "@/types/pedagogy";

type FeedbackInput = {
  scenario?: PedagogyScenario;
  evidence: AssessmentEvidence[];
  failureCodes: string[];
  completed: boolean;
  intents?: LevelOneIntents;
};

type CriterionPrompt = { factId: string; label: string; question: string };

export function levelOneFeedback(input: FeedbackInput) {
  const icp = input.scenario?.icp;
  if (!icp) return "Confirme os critérios do ICP e comunique a decisão com respeito.";

  const facts = new Set(input.evidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds));
  const confirmed = confirmedCriteria(input.scenario!, facts);
  const pending = pendingCriteria(input.scenario!, facts);
  const decisionIssue = decisionFeedback(input, facts);
  if (input.completed) return completionFeedback(input.scenario!, input.intents, confirmed);

  const parts = [decisionIssue, confirmed.length ? `Confirmado: ${confirmed.join("; ")}.` : "Ainda não há critérios confirmados."]
    .filter((part): part is string => Boolean(part));
  if (pending.length) {
    const asked = new Set((input.intents?.asked ?? []).map(factForCriterion));
    const next = pending.find((criterion) => asked.has(criterion.factId)) ?? pending[0];
    parts.push(asked.has(next.factId) ? pendingFollowUp(next) : `Ainda falta confirmar ${next.label}. Pergunte: ${next.question} antes de decidir.`);
  } else {
    parts.push("Os critérios aplicáveis estão claros. Agora decida se avança ou desqualifica e explique o motivo com respeito.");
  }
  return parts.join(" ");
}

function confirmedCriteria(scenario: PedagogyScenario, facts: Set<string>) {
  const icp = scenario.icp!;
  const confirmed: string[] = [];
  if (facts.has("customer-segment")) confirmed.push(`segmento: ${ICP_SEGMENT_LABELS[icp.segment]}`);
  if (!icp.criteria.size) confirmed.push("porte: não exigido (sem mínimo definido)");
  else if (facts.has("sales-team-size") && icp.size !== null) confirmed.push(`equipe: ${icp.size} ${icp.criteria.size.label}`);
  if (icp.criteria.redFlags.length === 0) confirmed.push("nenhuma red flag cadastrada");
  for (const [index, flag] of icp.criteria.redFlags.entries()) {
    if (!facts.has(`red-flag:${index}`)) continue;
    const status = icp.failing === `redFlag:${index}` ? "confirmada" : "não se aplica";
    confirmed.push(`red flag “${flag}” ${status}`);
  }
  return confirmed;
}

function pendingCriteria(scenario: PedagogyScenario, facts: Set<string>): CriterionPrompt[] {
  const icp = scenario.icp!;
  const pending: CriterionPrompt[] = [];
  if (!facts.has("customer-segment")) pending.push({ factId: "customer-segment", label: "o segmento do lead", question: "Vocês atendem empresas, consumidores finais ou ambos?" });
  if (icp.criteria.size && !facts.has("sales-team-size")) {
    pending.push({ factId: "sales-team-size", label: `o porte mínimo (${icp.criteria.size.minimum}+ ${icp.criteria.size.label})`, question: `Quantas pessoas atuam em ${icp.criteria.size.label}?` });
  }
  for (const [index, flag] of icp.criteria.redFlags.entries()) {
    const factId = `red-flag:${index}`;
    if (!facts.has(factId)) pending.push({ factId, label: `a condição “${flag}”`, question: redFlagQuestion(flag) });
  }
  return pending;
}

function redFlagQuestion(flag: string) {
  const normalized = flag.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/revend|distribu|atacado/.test(normalized)) return "Vocês compram para uso próprio ou revendem/distribuem os equipamentos?";
  if (/orcamento|preco|valor/.test(normalized)) return "Qual é o orçamento disponível por máquina?";
  if (/entrega|prazo/.test(normalized)) return "Em que prazo você precisa receber os equipamentos?";
  return `Essa condição se aplica ao seu caso: ${flag}?`;
}

function pendingFollowUp(criterion: CriterionPrompt) {
  if (criterion.factId === "customer-segment") return "A resposta não esclareceu se a compra é pessoal ou empresarial. Peça essa confirmação diretamente antes de decidir.";
  if (criterion.factId === "sales-team-size") return `A resposta não trouxe um número de pessoas. ${criterion.question}`;
  const label = criterion.label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/orcamento|preco|valor/.test(label)) return "A resposta não informou um valor concreto por máquina. Peça uma faixa aproximada; se o lead ainda não souber, mantenha o critério pendente e siga para as outras condições.";
  if (/entrega|prazo/.test(label)) return "A resposta não trouxe um prazo em horas ou dias. Peça um intervalo concreto; se o lead ainda não souber, mantenha a condição pendente e verifique as demais.";
  if (/revend|distribu|atacado/.test(label)) return "A resposta não deixou claro se a compra é para uso próprio ou revenda. Peça que o lead confirme uma dessas opções antes de decidir.";
  if (criterion.factId.startsWith("red-flag:")) return `A resposta não esclareceu se ${criterion.label} se aplica. Peça um exemplo concreto antes de decidir.`;
  return `A resposta não esclareceu ${criterion.label}. Pergunte: ${criterion.question}`;
}

function factForCriterion(ref: IcpCriterionRef) {
  if (ref === "segment") return "customer-segment";
  if (ref === "size") return "sales-team-size";
  return `red-flag:${ref.slice("redFlag:".length)}`;
}

function decisionFeedback(input: FeedbackInput, facts: Set<string>) {
  if (!input.failureCodes.includes("violated:fit-decision")) return "";
  const icp = input.scenario!.icp!;
  if (input.intents?.decision === "advance" && icp.failing !== null) {
    const index = /^redFlag:(\d+)$/.exec(icp.failing)?.[1];
    const flag = index === undefined ? "" : icp.criteria.redFlags[Number(index)];
    return flag ? `A red flag “${flag}” foi confirmada. Não avance; explique o limite de atendimento com respeito.`
      : "O perfil deste lead não atende ao ICP. Explique o motivo antes de encerrar a conversa.";
  }
  if (input.intents?.decision === "disqualify") {
    const failingIndex = /^redFlag:(\d+)$/.exec(icp.failing ?? "")?.[1];
    const flag = failingIndex === undefined ? "" : icp.criteria.redFlags[Number(failingIndex)];
    if (flag && facts.has(`red-flag:${failingIndex}`)) return `A condição confirmada neste caso é “${flag}”. Use esse motivo ao explicar a desqualificação.`;
    return "Confirme uma condição de desqualificação antes de encerrar a conversa.";
  }
  return "A decisão ainda não corresponde aos critérios confirmados.";
}

function completionFeedback(scenario: PedagogyScenario, intents: LevelOneIntents | undefined, confirmed: string[]) {
  const failingIndex = /^redFlag:(\d+)$/.exec(scenario.icp?.failing ?? "")?.[1];
  const flag = failingIndex === undefined ? "" : scenario.icp?.criteria.redFlags[Number(failingIndex)];
  if (intents?.decision === "disqualify" && flag) return `A condição “${flag}” foi confirmada. Você explicou por que ela impede o atendimento e desqualificou o lead com respeito.`;
  const evidenceSummary = confirmed.length ? `Você confirmou ${confirmed.join("; ")}.` : "Os critérios aplicáveis foram confirmados.";
  return `${evidenceSummary} Com essas confirmações, você pode avançar com este lead.`;
}
