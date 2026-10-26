export const LEVEL_ZERO_AI_MAX_OUTPUT_TOKENS = 2200;
export const LEVEL_ZERO_AI_PROVIDER_TIMEOUT_MS = 20000;

export const LEVEL_ZERO_CASE_MAX_CHARACTERS = {
  company: 32,
  contactName: 28,
  contactRole: 32,
  approverRole: 32,
  pain: 64,
  impact: 56,
  purchaseTrigger: 64,
  nextMeeting: 24,
} as const;

export const LEVEL_ZERO_CONTEXT_ERROR = "Não foi possível obter o contexto da empresa. Peça ao responsável que confira o mercado, o perfil de cliente e os problemas que a empresa resolve em Método.";
export const LEVEL_ZERO_AI_ERROR = "Não foi possível preparar os exemplos da sua empresa agora. Tente novamente. Nenhum progresso foi alterado.";
