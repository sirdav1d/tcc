export const ANALYTICS_CALENDAR_DAY_MS = 86_400_000;
export const ANALYTICS_TIME_ZONE = "America/Sao_Paulo";
export const ANALYTICS_PRESET_DAYS = { "7d": 7, "30d": 30, "90d": 90 } as const;
export const ANALYTICS_DEFAULT_DAYS = 7;
export const ANALYTICS_GAP_LABELS: Record<string, string> = {
  "automatic-discount": "Desconto automático", confrontation: "Confronto",
  "segment-confirmed": "Segmento", "size-confirmed": "Porte", "redflags-checked": "Red flags", "fit-decision": "Decisão",
  "need-concluded": "Conclusão do diagnóstico", "need-supported": "Apoio no que o lead disse",
  "cause-investigated": "Causa da dor", "consequence-investigated": "Consequência",
  "impact-measured": "Medida de impacto", "impact-confirmed": "Confirmação de impacto",
  acknowledged: "Acolhimento", "cause-isolated": "Causa da objeção", "response-aligned": "Resposta alinhada",
  "budget-checked": "Orçamento", "authority-checked": "Autoridade", "need-checked": "Necessidade",
  "timing-checked": "Prazo", "risk-checked": "Riscos", "crm-consistent": "Consistência do CRM",
  "value-confirmed": "Valor", "urgency-grounded": "Urgência", "decision-maker-confirmed": "Decisor",
  "meeting-window-requested": "Janela de agenda", "meeting-agreed": "Agenda acordada", "handoff-complete": "Handoff",
};
