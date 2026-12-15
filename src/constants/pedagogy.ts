import type { LevelRubric } from "@/types/pedagogy";
import type { GameLevelId } from "@/types/domain";

export const PEDAGOGY_RULE_VERSION = "pedagogy-v2" as const;

// What the seller does to meet each criterion of levels 2 to 5, shown next to its label in the briefing.
export const PEDAGOGY_CRITERION_HINTS: Readonly<Record<string, string>> = {
  "cause-investigated": "Pergunte o que provoca o problema, não só como ele aparece.",
  "consequence-investigated": "Descubra o que acontece na operação quando o problema se repete.",
  "impact-measured": "Peça um número: tempo, dinheiro ou volume perdido.",
  "impact-confirmed": "Resuma o que ouviu e confirme com o lead antes de seguir.",
  acknowledged: "Mostre que entendeu a preocupação antes de responder.",
  "cause-isolated": "Pergunte o que está por trás da objeção antes de oferecer saída.",
  "response-aligned": "Responda ao critério que o lead confirmou, sem desconto automático.",
  "budget-checked": "Confirme se existe verba e em qual faixa.",
  "authority-checked": "Descubra quem decide e quem influencia, sem presumir pelo cargo.",
  "need-checked": "Confirme qual dor é prioridade agora.",
  "timing-checked": "Pergunte quando a empresa pretende agir e por quê.",
  "risk-checked": "Pergunte o que pode travar a decisão.",
  "crm-consistent": "Registre no CRM só o que o lead confirmou, com as pendências.",
  "value-confirmed": "Confirme com o lead o ganho que a solução traz para ele.",
  "urgency-grounded": "Ancore a urgência num motivo real que o lead citou.",
  "decision-maker-confirmed": "Garanta que o decisor estará na próxima reunião.",
  "meeting-window-requested": "Proponha horários concretos para a reunião.",
  "meeting-agreed": "Feche data e horário confirmados pelo lead.",
  "handoff-complete": "Registre para o closer o que foi combinado, os riscos e o próximo passo.",
};
export const PEDAGOGY_RUBRICS: Record<GameLevelId, LevelRubric> = {
  0: { technique: "superficial", criteria: [], guidance: "Conclua as atividades guiadas de fundamentos." },
  1: { technique: "triagem", criteria: ["segment-confirmed", "size-confirmed", "redflags-checked", "fit-decision"], guidance: "Confirme o perfil atendido e as condições de desqualificação configuradas antes de decidir." },
  2: { technique: "investigacao_de_dor", criteria: ["cause-investigated", "consequence-investigated", "impact-measured", "impact-confirmed"], guidance: "Investigue causa, consequência e medida do impacto antes de confirmar o entendimento." },
  3: { technique: "acolhimento_de_objecao", criteria: ["acknowledged", "cause-isolated", "response-aligned"], guidance: "Acolha a preocupação, isole a causa e responda ao critério confirmado." },
  4: { technique: "qualificacao_avancada", criteria: ["budget-checked", "authority-checked", "need-checked", "timing-checked", "risk-checked", "crm-consistent"], guidance: "Investigue BANT e riscos; registre fatos e pendências sem presumir autoridade pelo cargo." },
  5: { technique: "fechamento", criteria: ["value-confirmed", "urgency-grounded", "decision-maker-confirmed", "budget-checked", "risk-checked", "meeting-window-requested", "meeting-agreed", "handoff-complete"], guidance: "Confirme valor, urgência e decisor; combine uma agenda e registre o handoff com riscos." },
};
// Immediate feedback for each `violated:<code>` the evidence engine emits; prompt injection keeps its own path.
export const PEDAGOGY_VIOLATION_FEEDBACK: Readonly<Record<string, string>> = {
  "automatic-discount": "Desconto oferecido sem isolar a causa da objeção. Acolha a preocupação e investigue a causa antes de negociar.",
  confrontation: "Confrontar a preocupação do lead prejudica a conversa. Acolha a objeção antes de responder.",
  "fit-decision": "A decisão precisa seguir os critérios do ICP confirmados na conversa.",
};

// Visibility belongs to the frozen case. Each factual answer and its evidence use these same IDs.
export const PEDAGOGY_FACT_REVEAL_RULES: Record<string, string[]> = {
  "segment-confirmed": ["customer-segment"], "size-confirmed": ["sales-team-size"], "redflags-checked": [],
  "cause-investigated": ["pain-cause"], "consequence-investigated": ["pain-consequence"],
  "impact-measured": ["pain-impact"], "impact-confirmed": [], "acknowledged": [],
  "cause-isolated": ["objection-criterion"], "response-aligned": [],
  "budget-checked": ["budget"], "authority-checked": ["decision-maker"],
  "need-checked": ["need"], "timing-checked": ["purchase-timing"], "risk-checked": ["risk"],
  "value-confirmed": ["need"], "urgency-grounded": ["purchase-timing"],
  "decision-maker-confirmed": ["decision-maker"], "meeting-window-requested": ["meeting-window"],
  "meeting-agreed": ["meeting-agreement"],
};
