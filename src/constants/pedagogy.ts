import type { LevelRubric } from "@/types/pedagogy";
import type { GameLevelId } from "@/types/domain";

export const PEDAGOGY_RULE_VERSION = "pedagogy-v2" as const;
export const PEDAGOGY_RUBRICS: Record<GameLevelId, LevelRubric> = {
  0: { technique: "superficial", criteria: [], guidance: "Conclua as atividades guiadas de fundamentos." },
  1: { technique: "triagem", criteria: ["segment-confirmed", "size-confirmed", "fit-decision"], guidance: "Investigue o perfil dos clientes e a equipe; decida conforme os critérios do exercício." },
  2: { technique: "investigacao_de_dor", criteria: ["cause-investigated", "consequence-investigated", "impact-measured", "impact-confirmed"], guidance: "Investigue causa, consequência e medida do impacto antes de confirmar o entendimento." },
  3: { technique: "acolhimento_de_objecao", criteria: ["acknowledged", "cause-isolated", "response-aligned"], guidance: "Acolha a preocupação, isole a causa e responda ao critério confirmado." },
  4: { technique: "qualificacao_avancada", criteria: ["budget-checked", "authority-checked", "need-checked", "timing-checked", "risk-checked", "crm-consistent"], guidance: "Investigue BANT e riscos; registre fatos e pendências sem presumir autoridade pelo cargo." },
  5: { technique: "fechamento", criteria: ["value-confirmed", "urgency-grounded", "decision-maker-confirmed", "budget-checked", "risk-checked", "meeting-window-requested", "meeting-agreed", "handoff-complete"], guidance: "Confirme valor, urgência e decisor; combine uma agenda e registre o handoff com riscos." },
};
// Immediate feedback for each `violated:<code>` the evidence engine emits; prompt injection keeps its own path.
export const PEDAGOGY_VIOLATION_FEEDBACK: Readonly<Record<string, string>> = {
  "automatic-discount": "Desconto oferecido sem isolar a causa da objeção. Acolha a preocupação e investigue a causa antes de negociar.",
  confrontation: "Confrontar a preocupação do lead prejudica a conversa. Acolha a objeção antes de responder.",
  "fit-decision": "A decisão sobre a oportunidade contradiz os critérios do exercício. Confirme segmento e tamanho da equipe antes de decidir.",
};

// Visibility belongs to the frozen case. Each factual answer and its evidence use these same IDs.
export const PEDAGOGY_FACT_REVEAL_RULES: Record<string, string[]> = {
  "segment-confirmed": ["customer-segment"], "size-confirmed": ["sales-team-size"],
  "cause-investigated": ["pain-cause"], "consequence-investigated": ["pain-consequence"],
  "impact-measured": ["pain-impact"], "impact-confirmed": [], "acknowledged": [],
  "cause-isolated": ["objection-criterion"], "response-aligned": [],
  "budget-checked": ["budget"], "authority-checked": ["decision-maker"],
  "need-checked": ["need"], "timing-checked": ["purchase-timing"], "risk-checked": ["risk"],
  "value-confirmed": ["need"], "urgency-grounded": ["purchase-timing"],
  "decision-maker-confirmed": ["decision-maker"], "meeting-window-requested": ["meeting-window"],
  "meeting-agreed": ["meeting-agreement"],
};
