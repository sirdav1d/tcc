import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { PEDAGOGY_CRITERION_HINTS, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { ICP_SEGMENT_LABELS } from "@/constants/tenant-config";
import { formatTenantConfigValue } from "@/helpers/tenant-config/brief";
import type { CompanyContextSummary, GameLevelId, IcpCriteria, LevelCriterionRow } from "@/types/domain";

type CompanyData = Pick<CompanyContextSummary, "productPainPoints" | "commonObjections" | "averageTicket" | "decisionCriteria">;

// Level one turns the manager's ICP into the values the seller must confirm; absences stay visible as rows.
// Without an ICP the rows say the manager still has to define it, so every level one row keeps a value.
const ICP_PENDING = "A definir pelo gestor";
const LEVEL_ONE_CRITERIA: Record<string, { label: string; value: (icp: IcpCriteria | null) => string | string[] }> = {
  "segment-confirmed": { label: "Segmento", value: (icp) => icp ? icp.segments.map((segment) => ICP_SEGMENT_LABELS[segment]) : ICP_PENDING },
  "size-confirmed": { label: "Porte", value: (icp) => icp ? icp.size ? `${icp.size.minimum}+ ${icp.size.label}` : "Sem porte mínimo definido" : ICP_PENDING },
  "redflags-checked": { label: "Red flags", value: (icp) => icp ? icp.redFlags.length > 0 ? icp.redFlags : "Nenhuma red flag cadastrada" : ICP_PENDING },
  "fit-decision": { label: "Decisão", value: () => "Avance só quando os critérios confirmarem. Se surgir uma red flag, desqualifique com respeito." },
};

// Company data that helps each level, in reading order; items the manager left empty are skipped.
const COMPANY_CONTEXT_ITEMS = {
  "pain-points": { label: "Dores resolvidas", value: (data: CompanyData) => data.productPainPoints },
  objections: { label: "Objeções comuns", value: (data: CompanyData) => data.commonObjections },
  "average-ticket": { label: "Ticket médio", value: (data: CompanyData) => data.averageTicket > 0 ? formatTenantConfigValue(data.averageTicket) : "" },
  "decision-criteria": { label: "Critérios de decisão", value: (data: CompanyData) => data.decisionCriteria },
} as const;
const LEVEL_COMPANY_CONTEXT: Record<GameLevelId, Array<keyof typeof COMPANY_CONTEXT_ITEMS>> = {
  0: [], 1: [], 2: ["pain-points"], 3: ["objections"], 4: ["average-ticket", "decision-criteria"], 5: ["decision-criteria", "average-ticket"],
};

export function buildLevelCriteria(levelId: GameLevelId, { icpCriteria }: Pick<CompanyContextSummary, "icpCriteria">): LevelCriterionRow[] {
  const { criteria } = PEDAGOGY_RUBRICS[levelId];
  if (levelId !== 1) return criteria.map((id) => ({ id, label: ANALYTICS_GAP_LABELS[id] ?? id, value: PEDAGOGY_CRITERION_HINTS[id] }));
  return criteria.map((id) => {
    const { label, value } = LEVEL_ONE_CRITERIA[id];
    return { id, label, value: value(icpCriteria) };
  });
}

export function buildLevelCompanyContext(levelId: GameLevelId, data: CompanyData): LevelCriterionRow[] {
  return LEVEL_COMPANY_CONTEXT[levelId]
    .map((id) => ({ id, label: COMPANY_CONTEXT_ITEMS[id].label, value: COMPANY_CONTEXT_ITEMS[id].value(data) }))
    .filter((row) => row.value.length > 0);
}
