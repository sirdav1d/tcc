import { describeIcpSegments } from "@/helpers/tenant-config/icp";
import type { CompanyContextSummary, LevelBriefing } from "@/types/domain";

export function buildLevelOneBriefing(
  briefing: LevelBriefing,
  { market, icpCriteria }: Pick<CompanyContextSummary, "market" | "icpCriteria">
): LevelBriefing {
  if (!icpCriteria) return briefing;
  const size = icpCriteria.size ? `, com pelo menos ${icpCriteria.size.minimum} ${icpCriteria.size.label}` : "";
  const redFlags = icpCriteria.redFlags.length > 0 ? ` Fique atento às red flags: ${icpCriteria.redFlags.join("; ")}.` : "";
  const scenario = `Você é SDR da sua empresa, que vende ${market}. Hoje é o primeiro contato com um possível cliente. Antes de apresentar a solução, confirme se ele faz parte do ICP: ${describeIcpSegments(icpCriteria.segments)}${size}.${redFlags}`;
  return { ...briefing, scenario };
}
