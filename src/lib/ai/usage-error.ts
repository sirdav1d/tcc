import type { AiUsageErrorCode, AiUsageErrorPayload } from "@/types/ai-usage";

const messages: Record<AiUsageErrorCode, string> = {
  "ai-limit-reached": "Você atingiu seu limite mensal de tokens. Consulte ou altere o limite no Perfil.",
  "ai-operation-active": "Uma chamada de IA ainda está em andamento. Aguarde sua conclusão.",
  "ai-usage-pending": "Há consumo de IA aguardando confirmação. Consulte a pendência no Perfil antes de tentar novamente.",
  "ai-usage-unavailable": "Não foi possível verificar o consumo de IA. Tente novamente após a conexão ser restabelecida.",
};

export class AiUsageError extends Error {
  readonly code: AiUsageErrorCode;
  readonly payload: AiUsageErrorPayload;
  constructor(code: AiUsageErrorCode, details: Partial<Pick<AiUsageErrorPayload, "limit" | "used" | "renewsAt">> = {}) {
    super(messages[code]);
    this.name = "AiUsageError";
    this.code = code;
    this.payload = { code, error: this.message, limit: null, used: null, renewsAt: null, href: "/perfil", ...details };
  }
}
