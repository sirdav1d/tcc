import type { LevelZeroBriefing } from "@/types/level-zero";

export const logisticsExample = {
  company: "Horizonte Distribuição",
  contactName: "Carla Mendes",
  contactRole: "gerente de operações",
  approverRole: "diretor financeiro",
  pain: "As entregas são organizadas em planilhas separadas",
  impact: "A equipe perde duas horas por dia conciliando rotas",
  purchaseTrigger: "Antes da expansão das entregas no próximo trimestre",
  nextMeeting: "quinta-feira às 15h",
};

export function briefingText(briefing: LevelZeroBriefing) {
  return briefing.flat().map((segment) => typeof segment === "string"
    ? segment
    : segment.parts.map((part) => typeof part === "string" ? part : part.highlight).join("")).join("");
}
