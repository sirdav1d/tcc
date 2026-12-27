import { z } from "zod";
import { icpCriteriaSchema, offerConditionsSchema } from "@/lib/validation/tenant-config";
import {
  TENANT_CONFIG_MAX_CONVERSATION_LENGTH, TENANT_CONFIG_MAX_MESSAGES,
  TENANT_CONFIG_MAX_MESSAGE_LENGTH, TENANT_CONFIG_SUMMARY_FIELDS,
} from "@/constants/tenant-config";

const contextText = z.string().trim().min(2).max(1200);
const contextList = z.array(contextText).min(1).max(12).nullable();

const OFFER_CONDITIONS_DESCRIPTION = "Condições que a empresa oferece a quem compra, como garantia, parcelamento, entrega, troca e desconto. Uma condição por item, com as palavras e os números do usuário.";

export const tenantConfigDraftSchema = z.strictObject({
  market: contextText.nullable(),
  idealCustomerProfile: z.string().trim().min(10).max(1200).nullable(),
  productPainPoints: contextList.describe("Problemas que o cliente tem e que o produto ou serviço resolve. Não incluir dificuldades para comprar esta oferta, como preço do produto acima do orçamento; essas pertencem a commonObjections."),
  commonObjections: contextList.describe("Motivos para o cliente adiar ou desistir da compra, como preço acima do orçamento. Uma resposta sobre o que dificulta a compra preenche este campo, nunca productPainPoints."),
  averageTicket: z.number().finite().min(0).max(9_999_999_999.99).multipleOf(0.01).nullable(),
  decisionCriteria: contextList.describe("Aspectos que o cliente compara ou leva em conta para escolher o produto ou fornecedor, não os problemas resolvidos pelo produto."),
  icpCriteria: icpCriteriaSchema.nullable().describe("Critérios estruturados do cliente ideal: segments (B2B para empresas, B2C para consumidores finais, ambos se atende os dois), size (porte mínimo mensurável com rótulo da unidade, como pessoas em vendas, e valor inteiro mínimo; null se o porte não importa) e redFlags (até 3 sinais que desqualificam o lead). Preencher só com o que o usuário afirmou."),
  offerConditions: offerConditionsSchema.nullable().describe(OFFER_CONDITIONS_DESCRIPTION),
});

const deferredFieldsSchema = z.array(tenantConfigDraftSchema.keyof()).max(TENANT_CONFIG_SUMMARY_FIELDS.length)
  .describe("Somente campos que o usuário pediu explicitamente para deixar para depois ou pular. Não saber, ter dúvida ou ainda não ter informado NÃO adia um campo. Use [] quando não houver pedido explícito de adiamento.");
const replySchema = z.string().trim().min(1).max(TENANT_CONFIG_MAX_MESSAGE_LENGTH)
  .refine((reply) => (reply.match(/\?/g) ?? []).length <= 1, "A resposta deve conter no máximo uma pergunta.");

export const tenantConfigExtractionSchema = z.strictObject({
  // The limits of a condition are applied after the answer: refusing the whole answer would hide from the manager what was too long.
  draft: tenantConfigDraftSchema.extend({ offerConditions: z.array(z.string()).nullable().describe(OFFER_CONDITIONS_DESCRIPTION) }),
  deferredFields: deferredFieldsSchema,
  reply: replySchema,
});

export const tenantConfigConversationSchema = z.strictObject({
  confirmedDraft: tenantConfigDraftSchema.optional(),
  confirmedDeferredFields: deferredFieldsSchema.optional(),
  messages: z.array(z.strictObject({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(TENANT_CONFIG_MAX_MESSAGE_LENGTH),
  })).min(1).max(TENANT_CONFIG_MAX_MESSAGES),
}).refine(({ messages }) =>
  messages.every((message, index) => message.role === (index % 2 === 0 ? "user" : "assistant"))
  && messages.at(-1)?.role === "user"
  && messages.reduce((length, message) => length + message.content.length, 0) <= TENANT_CONFIG_MAX_CONVERSATION_LENGTH
);
