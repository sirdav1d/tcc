import { PEDAGOGY_CRITERION_GOALS, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { ICP_SEGMENT_LABELS } from "@/constants/tenant-config";
import { formatTenantConfigValue } from "@/helpers/tenant-config/brief";
import type { CompanyContextSummary, GameLevelId, IcpCriteria, LevelCriterionRow, LevelOneFit } from "@/types/domain";

type CompanyData = Pick<CompanyContextSummary, "productPainPoints" | "commonObjections" | "averageTicket" | "decisionCriteria">;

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

export function buildLevelCriteria(levelId: Exclude<GameLevelId, 1>): string[] {
  return PEDAGOGY_RUBRICS[levelId].criteria.map((id) => PEDAGOGY_CRITERION_GOALS[id]);
}

export function buildLevelOneFit(icp: IcpCriteria | null): LevelOneFit | null {
  if (!icp) return null;
  const size = icp.size ? [`A partir de ${icp.size.minimum} ${icp.size.label}`] : [];
  return { accepted: [...icp.segments.map((segment) => ICP_SEGMENT_LABELS[segment]), ...size], blockers: icp.redFlags };
}

export function buildLevelCompanyContext(levelId: GameLevelId, data: CompanyData): LevelCriterionRow[] {
  return LEVEL_COMPANY_CONTEXT[levelId]
    .map((id) => ({ id, label: COMPANY_CONTEXT_ITEMS[id].label, value: COMPANY_CONTEXT_ITEMS[id].value(data) }))
    .filter((row) => row.value.length > 0);
}
