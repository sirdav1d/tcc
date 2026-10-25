// @vitest-environment node
import "./support/ai-quota-mocks";
import { mkdir, writeFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { DEFAULT_NVIDIA_MODEL } from "@/constants/ai";
import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { buildLevelZeroMaterial } from "@/helpers/game/level-zero-examples";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { generateLevelZeroExamples } from "@/lib/ai/level-zero-examples";
import { getLiveAiModels, getPrimaryAiModelName } from "@/lib/ai/model";
import { generateTenantConfigTurn } from "@/lib/ai/onboarding";
import { simulateLeadResponse } from "@/lib/ai/simulator";
import { comparisonScenarios, createComparisonInput } from "./support/ai-model-comparison";
import { briefingText } from "./support/level-zero-examples";

const enabled = process.env.RUN_NVIDIA_PRIMARY_LIVE === "true";
const samples: Record<string, unknown>[] = [];
const requests: Record<string, unknown>[] = [];

beforeAll(() => {
  if (!enabled) return;
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const start = Date.now();
    const response = await realFetch(input, init);
    const request = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    requests.push({ model: request.model, status: response.status, elapsedMs: Date.now() - start, stream: request.stream === true });
    return response;
  });
});

afterAll(async () => {
  if (!enabled) return;
  await mkdir(".tmp/nvidia-primary", { recursive: true });
  await writeFile(".tmp/nvidia-primary/evidence.json", JSON.stringify({
    completedAt: new Date().toISOString(),
    scope: "Real production AI functions and NVIDIA API. Only authentication and database persistence are stubbed; no journey or business configuration is changed.",
    samples,
    requests,
  }, null, 2));
  vi.unstubAllGlobals();
});

describe.skipIf(!enabled)("NVIDIA primary (opt-in; consumes provider quota)", () => {
  beforeEach(() => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    expect(process.env.NVIDIA_API_KEY).toBeTruthy();
    expect(getPrimaryAiModelName().startsWith("nvidia/")).toBe(true);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    {
      market: "Computadores corporativos",
      idealCustomerProfile: "Instituições de ensino que mantêm laboratórios de engenharia",
      productPainPoints: ["Equipamentos lentos nas simulações", "Falhas frequentes durante as aulas"],
    },
    {
      market: "Software de roteirização de entregas",
      idealCustomerProfile: "Distribuidoras que operam frotas próprias para entregas urbanas",
      productPainPoints: ["Rotas organizadas manualmente", "Atrasos nas entregas"],
    },
  ])("generates a bounded case for $market", async (context) => {
    const start = Date.now();
    const requestIndex = requests.length;
    const result = await generateLevelZeroExamples({ ...demoTenantConfig, ...context });
    samples.push({ flow: "level-zero", market: context.market, elapsedMs: Date.now() - start, result });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("NVIDIA did not produce a usable case");
    expect(result.usage).toHaveLength(1);
    // Reject oversized primary output and allow the existing metered fallback.
    expect(requests[requestIndex].model).toBe(process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL);
    expect(getLiveAiModels().map(({ name }) => name)).toContain(result.usage[0].model);
    expect(result.usage[0].promptTokens + result.usage[0].completionTokens).toBeGreaterThan(0);
    const material = buildLevelZeroMaterial(result.example);
    expect(material.crmDraft.pain).toContain(result.example.pain);
    expect(material.questions).toHaveLength(6);
    expect(briefingText(material.briefing)).toContain(result.example.company);
  }, 45000);

  it("extracts company configuration without saving or fabricating missing fields", async () => {
    const start = Date.now();
    const result = await generateTenantConfigTurn({ baseline: EMPTY_TENANT_CONFIG_DRAFT, messages: [{ role: "user", content:
      "Vendemos software de roteirização de entregas para distribuidoras com frota própria. Resolvemos atrasos nas entregas e rotas organizadas manualmente. Os compradores receiam interromper a operação na implantação. Uma venda custa em média R$ 12.500,50. Para escolher, os compradores comparam facilidade de implantação e integração com a frota." }] });
    samples.push({ flow: "company-context", elapsedMs: Date.now() - start, result });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("NVIDIA did not produce a usable configuration");
    expect(result.usage).toHaveLength(1);
    expect(result.usage[0].model).toBe(getPrimaryAiModelName());
    expect(result.draft.averageTicket).toBe(12500.5);
    expect(result.draft.productPainPoints?.length).toBeGreaterThan(0);
    expect(result.draft.commonObjections?.length).toBeGreaterThan(0);
    expect(result.deferredFields).toEqual([]);
  }, 45000);

  it("streams a simulated conversation while preserving server-owned progression", async () => {
    const { input, personaContext } = createComparisonInput(comparisonScenarios[0]);
    const deterministic = evaluateSdrInput(input);
    const partials: string[] = [];
    const start = Date.now();
    const result = await simulateLeadResponse(input, {
      personaContext, abortSignal: AbortSignal.timeout(25000),
      onPartial: ({ leadReplyText }) => { if (leadReplyText) partials.push(leadReplyText); },
    });
    samples.push({ flow: "simulation", elapsedMs: Date.now() - start, partialCount: partials.length, result });
    expect(result.modelUsed).toBe(getPrimaryAiModelName());
    expect(result.aiFallbackReason).toBeUndefined();
    expect(result.usageAccounted).toBe(true);
    expect(result.totalTokens).toBeGreaterThan(0);
    expect(partials.length).toBeGreaterThan(0);
    expect(result.currentPatience).toBe(deterministic.currentPatience);
    expect(result.levelCompleted).toBe(deterministic.levelCompleted);
  }, 45000);
});
