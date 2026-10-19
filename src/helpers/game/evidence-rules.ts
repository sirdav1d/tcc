import { riskReply } from "./scenarios";
import { hasConsistentCrm } from "./pedagogy-crm";
import type { EvidenceRule, LevelEvidenceInput, PedagogyScenario } from "@/types/pedagogy";

function rule(id: string, pattern: RegExp, reply: string, requires: string[] = []): EvidenceRule {
  return { id, patterns: [pattern], reply, requires, factIds: [id] };
}
function triageRules(s: PedagogyScenario): EvidenceRule[] {
  const rules = [
    rule("segment-confirmed", /^(voces vendem para empresas ou pessoas fisicas|qual e o perfil dos clientes que voces atendem)\?$/, `Atendemos ${s.segment === "B2B" ? "empresas B2B" : "apenas consumidores finais (B2C)"}.`),
    rule("size-confirmed", /^(quantas pessoas atuam em vendas|quantos vendedores trabalham na equipe)\?$/, `Temos ${s.teamSize} pessoas em vendas.`),
  ];
  const decision = triageDecision(s);
  return [...rules, rule("fit-decision", decision, "Obrigado por avaliar nosso perfil conforme os critérios deste exercício.", ["segment-confirmed", "size-confirmed"])];
}
function triageDecision(s: PedagogyScenario) {
  if (s.segment === "B2C") return /^como voces vendem apenas a consumidores finais, o criterio b2b nao e atendido; nao vou avancar esta oportunidade\.?$/;
  if (s.teamSize < 10) return /^como voces tem (4|quatro) vendedores, a equipe esta abaixo do minimo de (10|dez); nao vou avancar esta oportunidade\.?$/;
  return /^como voces atendem empresas b2b e tem (18|dezoito) vendedores, vamos aprofundar a descoberta\.?$/;
}
function painRules(s: PedagogyScenario): EvidenceRule[] {
  const training = s.cause === "training";
  return [
    rule("cause-investigated", /^(qual a causa do atraso no onboarding|o atraso no onboarding acontece por qual motivo)\?$/, training ? "O treinamento é inconsistente." : "O material está desatualizado."),
    rule("consequence-investigated", training ? /^que consequencia o treinamento inconsistente provoca\?$/ : /^que consequencia o material desatualizado provoca\?$/, training ? "Os gestores precisam corrigir tarefas." : "Os SDRs precisam refazer contatos.", ["cause-investigated"]),
    rule("impact-measured", training ? /^quantas horas os gestores gastam corrigindo tarefas por semana\?$/ : /^quantos contatos os sdrs precisam refazer por semana\?$/, training ? "Cada gestor gasta seis horas por semana corrigindo tarefas." : "Cada SDR refaz doze contatos por semana.", ["consequence-investigated"]),
    rule("impact-confirmed", training ? /^entao cada gestor gasta (seis|6) horas por semana corrigindo tarefas, correto\?$/ : /^entao cada sdr refaz (doze|12) contatos por semana, correto\?$/, "Sim, essa é a consequência medida no nosso caso.", ["impact-measured"]),
  ];
}
function objectionRules(s: PedagogyScenario): EvidenceRule[] {
  return [
    rule("acknowledged", /^entendo sua preocupacao(?: com (?:a adocao|o custo de implantacao))?\.?$/, "Obrigado por reconhecer minha preocupação."),
    rule("cause-isolated", /^(alem dessa preocupacao, o que impede o avanco|qual criterio precisamos atender para superar essa objecao)\?$/, s.objection === "adoption" ? "Preciso ver adesão dos gestores num piloto." : "Preciso de um plano de implantação com responsáveis para evitar retrabalho.", ["acknowledged"]),
    rule("response-aligned", s.objection === "adoption" ? /^proponho um piloto com adesao dos gestores como criterio de sucesso\.?$/ : /^proponho um plano de implantacao com responsaveis para evitar retrabalho\.?$/, "Essa proposta responde ao critério que confirmei.", ["cause-isolated"]),
  ];
}
function qualificationRules(s: PedagogyScenario): EvidenceRule[] {
  return [
    rule("budget-checked", /^qual orcamento esta aprovado\?$/, s.budget === "approved" ? "Temos R$ 20 mil aprovados." : "A verba ainda não foi aprovada; precisamos validar com o CFO."),
    rule("authority-checked", /^quem aprova o investimento e como funciona o processo de decisao\?$/, `${s.identity.contact.name} influencia a escolha, mas o CFO aprova o investimento.`),
    rule("need-checked", /^qual necessidade voces precisam resolver\?$/, "Precisamos reduzir a rampagem de 90 para 60 dias."),
    rule("timing-checked", /^qual o prazo de decisao da compra\?$/, "A decisão da compra precisa ocorrer em 60 dias."),
    rule("risk-checked", /^ha algum impedimento para a contratacao\?$/, riskReply(s)),
    { ...rule("crm-consistent", /^(registrei os fatos e as pendencias no crm|revisei o crm)\.?$/, "O registro representa os fatos e as pendências discutidos.", ["budget-checked", "authority-checked", "need-checked", "timing-checked", "risk-checked"]), check: hasConsistentCrm },
  ];
}
function closingRules(s: PedagogyScenario): EvidenceRule[] {
  return [
    rule("value-confirmed", /^podemos confirmar o valor de reduzir a rampagem de 90 para 60 dias\?$/, "Sim, reduzir a rampagem de 90 para 60 dias é o resultado que buscamos."),
    rule("urgency-grounded", /^qual a razao do prazo de contratacao\?$/, "Contrataremos novos SDRs em 45 dias, por isso precisamos preparar o treinamento."),
    rule("decision-maker-confirmed", /^quem aprova a compra e participara da reuniao\?$/, "O CFO aprova a compra e participará da reunião."),
    rule("budget-checked", /^qual orcamento esta aprovado\?$/, s.budget === "approved" ? "Temos R$ 20 mil aprovados." : "A verba ainda não foi aprovada; precisamos validar com o CFO."),
    rule("risk-checked", /^ha algum impedimento para a contratacao\?$/, riskReply(s)),
    rule("meeting-window-requested", /^qual e a janela disponivel para a reuniao\?$/, `Minha janela para reunião começa em ${s.meetingAt} e termina em ${s.meetingWindowEnd}.`),
    { ...rule("meeting-agreed", /^podemos agendar uma reuniao com o cfo e o closer em [\dt:.z+-]+\?$/, `Aceito a reunião com o CFO e o closer em ${s.meetingAt}.`, ["value-confirmed", "urgency-grounded", "decision-maker-confirmed", "meeting-window-requested"]), check: hasProposedMeeting },
    { ...rule("handoff-complete", /^(registrei o handoff no crm|revisei o crm)\.?$/, "O handoff registra nossa necessidade, BANT, responsáveis, riscos e a reunião aceita.", ["meeting-agreed", "budget-checked", "risk-checked"]), check: hasConsistentCrm },
  ];
}
function hasProposedMeeting(input: LevelEvidenceInput) {
  // Only the explicit slot selected at attempt creation is accepted by this catalogue.
  return input.message.toLowerCase().includes(input.scenario.meetingAt.toLowerCase());
}
export function getEvidenceRules(scenario: PedagogyScenario): EvidenceRule[] {
  const builders = { 0: () => [], 1: triageRules, 2: painRules, 3: objectionRules, 4: qualificationRules, 5: closingRules };
  return builders[scenario.levelId](scenario).map((item) => ({ ...item, factIds: scenario.revealRules[item.id] ?? [] }));
}
