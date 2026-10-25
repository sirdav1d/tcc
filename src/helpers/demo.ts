import { LEVEL_IDS } from "@/constants/levels";
import { demoTenant } from "@/constants/demo";
import type { TelemetryRecord } from "@/types/domain";

export function createDemoTelemetry(referenceTime: number): TelemetryRecord[] {
  return LEVEL_IDS.flatMap((levelId, index) => [
  {
    id: `tel-${levelId}-turn`,
    tenantId: demoTenant.id,
    userId: "user-sdr-demo",
    sessionId: `session-${levelId}`,
    createdAt: new Date(referenceTime - (6 - index) * 86400000).toISOString(),
    xapiStatement: {
      actor: { id: "user-sdr-demo", name: "SDR Demo" },
      verb: { id: "evaluated-turn", display: "avaliou turno" },
      object: { id: `level-${levelId}`, definition: { name: `Nível ${levelId}` } },
      result: { score: { scaled: 0.52 + index * 0.07 }, extensions: { messageCount: 4 + index, activeElapsedMs: 150000 + index * 20000 } },
      context: { extensions: { tenantId: demoTenant.id, levelId } },
      timestamp: new Date(referenceTime - (6 - index) * 86400000).toISOString(),
    },
  },
  {
    id: `tel-${levelId}-usage`,
    tenantId: demoTenant.id,
    userId: "user-sdr-demo",
    sessionId: `session-${levelId}`,
    createdAt: new Date(referenceTime - (6 - index) * 86400000 + 120000).toISOString(),
    xapiStatement: {
      actor: { id: "system", name: "Motor de IA" },
      verb: { id: "recorded-ai-usage", display: "registrou uso de IA" },
      object: { id: `session-${levelId}`, definition: { name: "Sessão de simulação" } },
      result: {
        extensions: {
          totalTokens: levelId === 0 ? 0 : 2400 + index * 180,
          ttfbMs: 260 + index * 38,
        },
      },
      context: { extensions: { tenantId: demoTenant.id, levelId } },
      timestamp: new Date(referenceTime - (6 - index) * 86400000 + 120000).toISOString(),
    },
  },
]);
}
