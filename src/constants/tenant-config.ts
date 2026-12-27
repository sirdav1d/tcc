import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import type { IcpSegment } from "@/types/domain";
import type { TenantConfigDraft, TenantConfigPayload } from "@/types/tenant-config";

export const COMPANY_CONTEXT_PATH = "/contexto-da-empresa";
export const COMPANY_CONTEXT_LABEL = "Contexto da empresa";
export const COMPANY_CONTEXT_SAVE_LABEL = "Salvar contexto";
export const COMPANY_CONTEXT_EDIT_LABEL = "Editar contexto da empresa";
export const COMPANY_CONTEXT_DELETE_LABEL = "Excluir tudo";

export const ICP_SEGMENT_LABELS: Record<IcpSegment, string> = { B2B: "Empresas (B2B)", B2C: "Consumidores finais (B2C)" };

export const TENANT_CONFIG_MAX_MESSAGE_LENGTH = 4000;
export const TENANT_CONFIG_MAX_MESSAGES = 41;
export const TENANT_CONFIG_MAX_CONVERSATION_LENGTH = 24000;
export const TENANT_CONFIG_AI_TIMEOUT_MS = 20000;
export const TENANT_CONFIG_AI_MAX_OUTPUT_TOKENS = 2200;
export const TENANT_CONFIG_AI_ERROR = "Não consegui atualizar o resumo. Sua resposta foi mantida. Tente enviar novamente.";
export const TENANT_CONFIG_DELETE_ERROR = "Não foi possível excluir o contexto. As informações foram mantidas. Tente novamente.";
export const TENANT_CONFIG_REVIEW_MESSAGE = `Revise as informações no resumo e clique no botão ${COMPANY_CONTEXT_SAVE_LABEL} para concluir.`;

export const MAX_OFFER_CONDITIONS = 8;

export const TENANT_CONFIG_SUMMARY_FIELDS: Array<keyof TenantConfigDraft> = [
  "market", "idealCustomerProfile", "icpCriteria", "productPainPoints",
  "commonObjections", "averageTicket", "decisionCriteria", "offerConditions",
];

export const EMPTY_TENANT_CONFIG_DRAFT: TenantConfigDraft = {
  market: null, idealCustomerProfile: null, productPainPoints: null,
  commonObjections: null, averageTicket: null, decisionCriteria: null, icpCriteria: null, offerConditions: null,
};

export const EMPTY_TENANT_CONFIG_PAYLOAD: TenantConfigPayload = {
  salesFramework: SALES_FRAMEWORK,
  market: "", idealCustomerProfile: "", productPainPoints: [],
  commonObjections: [], averageTicket: 0, decisionCriteria: [], icpCriteria: null, offerConditions: [],
};

export const TENANT_CONFIG_FIELD_LABELS: Record<string, string> = {
  salesFramework: "Método de qualificação",
  idealCustomerProfile: "Quem compra",
  icpCriteria: "Critérios do ICP",
  productPainPoints: "Problemas que sua empresa resolve",
  commonObjections: "O que dificulta a compra",
  averageTicket: "Valor médio de uma venda",
  market: "O que vende e em qual mercado atua",
  decisionCriteria: "O que o cliente considera para comprar",
  offerConditions: "Condições que a empresa oferece",
  messages: "Sua resposta",
};
