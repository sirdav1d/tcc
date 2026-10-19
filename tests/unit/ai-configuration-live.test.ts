import { afterEach, expect, it, vi } from "vitest";
import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { generateTenantConfigTurn } from "@/lib/ai/onboarding";
import { toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import type { TenantConfigDraft, TenantConfigMessage } from "@/types/tenant-config";

afterEach(() => vi.unstubAllEnvs());

it.skipIf(process.env.RUN_CONFIG_CHAT_LIVE !== "true")("consolidates and corrects a synthetic company without filling missing facts or saving", async () => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  const messages: TenantConfigMessage[] = [{ role: "user", content: "Estamos começando do zero. Vendemos software de roteirização de entregas. Não informei ainda o público, dores, objeções, valor ou critérios de compra." }];
  const first = await generateTenantConfigTurn({ baseline: EMPTY_TENANT_CONFIG_DRAFT, messages });
  expect(first.ok).toBe(true);
  if (!first.ok) throw new Error(first.error);
  expect(first.draft.market).toBeTruthy();
  expect(first.draft.idealCustomerProfile).toBeNull();
  expect(first.draft.productPainPoints).toBeNull();
  expect(first.draft.commonObjections).toBeNull();
  expect(first.draft.averageTicket).toBeNull();
  expect(first.draft.decisionCriteria).toBeNull();
  expect(first.reply.length).toBeGreaterThan(0);
  expect(first.reply.match(/\?/g) ?? []).toHaveLength(1);
  messages.push({ role: "assistant", content: first.reply }, { role: "user", content: "Quem compra são distribuidoras com frota própria. Resolvemos atrasos nas entregas. A dificuldade de compra é o receio de interromper a operação. A escolha considera facilidade de implantação. O valor médio de uma venda é R$ 12500,50." });
  const second = await generateTenantConfigTurn({ baseline: EMPTY_TENANT_CONFIG_DRAFT, messages });
  expect(second.ok).toBe(true);
  if (!second.ok) throw new Error(second.error);
  expect(toSavableTenantConfig(second.draft)).not.toBeNull();
  expect(second.draft.averageTicket).toBe(12500.5);
  messages.push({ role: "assistant", content: second.reply }, { role: "user", content: "Corrigindo: o valor médio de uma venda é R$ 9000. O público, produto e demais informações permanecem iguais." });
  const corrected = await generateTenantConfigTurn({ baseline: EMPTY_TENANT_CONFIG_DRAFT, messages });
  expect(corrected.ok).toBe(true);
  if (!corrected.ok) throw new Error(corrected.error);
  expect(corrected.draft.averageTicket).toBe(9000);
  expect(toSavableTenantConfig(corrected.draft)).not.toBeNull();
  for (const [step, result] of [first, second, corrected].entries()) {
    console.info(JSON.stringify({ step, draft: result.draft, reply: result.reply, usage: result.usage }));
  }
}, 120000);

it.skipIf(process.env.RUN_CONFIG_CHAT_LIVE !== "true")("asks one missing field per turn and resumes an explicitly deferred answer", async () => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  const messages: TenantConfigMessage[] = [];
  let baseline = EMPTY_TENANT_CONFIG_DRAFT;
  let baselineDeferredFields: Array<keyof TenantConfigDraft> = [];
  const steps = [
    { answer: "Estamos configurando uma empresa fictícia do zero. Vendemos móveis para casais que moram em apartamentos pequenos. Resolvemos a dificuldade de aproveitar o espaço desses apartamentos.", field: "commonObjections" },
    { answer: "Ainda não sei o que faz os clientes desistirem da compra. Prefiro deixar essa informação para depois.", field: "averageTicket" },
    { answer: "O valor médio de uma venda é R$ 2800.", field: "decisionCriteria" },
    { answer: "Os clientes levam em conta as medidas dos móveis e o valor do frete.", field: null },
    { answer: "Descobri o que dificulta a compra: o preço fica acima do orçamento. Pode completar esse item.", field: null },
  ] as const;
  for (const [index, step] of steps.entries()) {
    messages.push({ role: "user", content: step.answer });
    const result = await generateTenantConfigTurn({ baseline, baselineDeferredFields, messages });
    if (!result.ok) throw new Error(result.error);
    console.info(JSON.stringify({ step: index, expectedField: step.field, draft: result.draft, deferredFields: result.deferredFields, reply: result.reply, usage: result.usage }));
    if (step.field) expect(result.reply.match(/\?/g) ?? []).toHaveLength(1);
    else expect(result.reply.match(/\?/g) ?? []).toHaveLength(0);
    if (index === 3) expect(toSavableTenantConfig(result.draft)).toBeNull();
    if (index === 4) expect(toSavableTenantConfig(result.draft)).not.toBeNull();
    if (index === 2) {
      baseline = result.draft;
      baselineDeferredFields = result.deferredFields;
      messages.length = 0;
    } else messages.push({ role: "assistant", content: result.reply });
  }
}, 150000);
