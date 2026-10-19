import type { LevelEvidenceInput, PedagogyCrmClaim } from "@/types/pedagogy";

export function normalizePedagogyText(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
export function hasConsistentCrm(input: LevelEvidenceInput) {
  const crm = input.crm ?? {};
  const checks = [
    /^reduzir rampagem de 90 para 60 dias$/.test(normalizePedagogyText(crm.pain ?? "")),
    assessCrmIdentity(input).every((claim) => claim.status === "confirmed"),
    budgetMatches(input), timingMatches(input), riskMatches(input),
  ];
  if (input.levelId === 5) checks.push(handoffMatches(input));
  return checks.every(Boolean);
}
function budgetMatches({ scenario, crm = {} }: LevelEvidenceInput) {
  const pattern = scenario.budget === "pending" ? /^nao aprovado; validar com cfo$/ : /^r\$ 20 mil aprovados$/;
  return pattern.test(normalizePedagogyText(crm.budget ?? ""));
}
function timingMatches({ levelId, crm = {} }: LevelEvidenceInput) {
  const pattern = levelId === 5 ? /^contratacao em 45 dias$/ : /^decisao da compra em 60 dias$/;
  return pattern.test(normalizePedagogyText(crm.timing ?? ""));
}
function riskMatches({ scenario, crm = {} }: LevelEvidenceInput) {
  const pattern = scenario.risk === "legal" ? /^revisao juridica pendente; documentar criterio de sucesso$/ : /^sem impedimentos conhecidos$/;
  return pattern.test(normalizePedagogyText(crm.notes ?? ""));
}
function handoffMatches({ scenario, crm = {} }: LevelEvidenceInput) {
  return meetingMatches(crm.scheduledAt ?? "", scenario.meetingAt)
    && /^reuniao com cfo e closer; validar criterio de sucesso: rampagem de 90 para 60 dias$/.test(normalizePedagogyText(crm.nextStep ?? ""));
}

function meetingMatches(value: string, meetingAt: string) {
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(meetingAt)).replace(" ", "T");
  return value === meetingAt || value === local;
}

export function assessCrmIdentity({ scenario, crm = {}, previousEvidence }: LevelEvidenceInput): PedagogyCrmClaim[] {
  const knownFacts = new Set([...scenario.publicFactIds, ...previousEvidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds)]);
  const expected = { company: scenario.identity.company.name, contactName: scenario.identity.contact.name,
    authority: `CFO aprova; ${scenario.identity.contact.name} influencia a escolha` };
  return (Object.keys(expected) as Array<keyof typeof expected>).map((field) => ({ field,
    status: field === "authority" && !knownFacts.has("decision-maker") ? "unknown" : identityClaimStatus(crm[field] ?? "", expected[field]),
    factIds: field === "authority" ? ["contact", "decision-maker"] : [field === "company" ? "company" : "contact"] }));
}
function identityClaimStatus(value: string, expected: string): PedagogyCrmClaim["status"] {
  const normalized = normalizePedagogyText(value);
  if (!normalized) return "unknown";
  if (/^(ok|x|\?|nao sei|desconhecido)$/.test(normalized)) return "ambiguous";
  return normalized === normalizePedagogyText(expected) ? "confirmed" : "contradicted";
}
