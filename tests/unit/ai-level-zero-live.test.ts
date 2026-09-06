import { afterEach, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { generateLevelZeroExamples } from "@/lib/ai/level-zero-examples";
import { buildLevelZeroMaterial } from "@/helpers/game/level-zero-examples";

afterEach(() => vi.unstubAllEnvs());

it.skipIf(process.env.RUN_LEVEL_ZERO_LIVE !== "true")("generates usable structured cases for two different commercial niches", async () => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  const contexts = [
    {
      market: "Software de roteirização de entregas",
      idealCustomerProfile: "Distribuidoras que operam frotas próprias para entregas urbanas",
      productPainPoints: ["Rotas organizadas manualmente", "Atrasos nas entregas"],
      commonObjections: ["Receio de interromper a operação"],
      decisionCriteria: ["Compatibilidade com o processo de entregas", "Facilidade de implantação"],
    },
    {
      market: "Software de gestão de agenda para clínicas odontológicas",
      idealCustomerProfile: "Clínicas odontológicas com várias salas e agendamento centralizado",
      productPainPoints: ["Horários ociosos por faltas", "Conflitos na agenda dos dentistas"],
      commonObjections: ["Dificuldade da recepção com um novo sistema"],
      decisionCriteria: ["Facilidade de uso", "Organização da agenda"],
    },
  ];
  for (const context of contexts) {
    const started = Date.now();
    const result = await generateLevelZeroExamples({ ...demoTenantConfig, ...context });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    const material = buildLevelZeroMaterial(result.example);
    expect(material.questions).toHaveLength(6);
    expect(material.crmExcerpts.pain).toContain(result.example.pain);
    console.info(JSON.stringify({ market: context.market, durationMs: Date.now() - started, example: result.example }));
  }
}, 90000);
