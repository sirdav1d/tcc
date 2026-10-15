import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import type {
  AnalyticsSnapshot,
  AppUser,
  Tenant,
  TenantConfig,
} from "@/types/domain";

export const demoTenant: Tenant = {
  id: "tenant-demo-sdr-labs",
  name: "SDR Labs",
};

export const demoTenantConfig: TenantConfig = {
  id: "config-demo-sdr-labs",
  tenantId: demoTenant.id,
  salesFramework: SALES_FRAMEWORK,
  idealCustomerProfile:
    "Empresas B2B com times de 8 a 80 SDRs, ciclo de venda consultivo e necessidade de padronizar qualificação.",
  productPainPoints: [
    "Rampagem lenta de SDRs",
    "Roleplays manuais difíceis de escalar",
    "Passagem de bastão inconsistente para closers",
    "Baixa visibilidade sobre gaps de competência",
  ],
  commonObjections: [
    "Não temos budget agora",
    "Já treinamos internamente",
    "Tenho receio da IA avaliar errado",
    "Meu time não vai aderir a mais uma ferramenta",
  ],
  averageTicket: 48000,
  market: "SaaS B2B e operações comerciais consultivas",
  decisionCriteria: ["ROI", "tempo de rampagem", "segurança de dados", "aderência ao playbook"],
  updatedAt: "2026-09-07T00:00:00.000Z",
};

export const demoUsers: AppUser[] = [
  {
    id: "user-admin-demo",
    tenantId: demoTenant.id,
    role: "admin",
    email: "gestor@sdr-labs.test",
    fullName: "Gestor Demo",
  },
  {
    id: "user-sdr-demo",
    tenantId: demoTenant.id,
    role: "sdr",
    email: "sdr@sdr-labs.test",
    fullName: "SDR Demo",
  },
];

export const demoAnalytics: AnalyticsSnapshot = {
  activeSdrs: 18,
  averagePatienceRetention: 72,
  bossWinRate: 58,
  aiTokensUsed: 184260,
  averageCostPerSession: 1.18,
  ttfbP95Ms: 612,
  gaps: [
    { label: "Perguntas superficiais", value: 31 },
    { label: "Objeção de preço", value: 24 },
    { label: "Autoridade não validada", value: 19 },
    { label: "Fechamento sem agenda", value: 14 },
  ],
  progressByLevel: [
    { level: "N0", completed: 18, inProgress: 0 },
    { level: "N1", completed: 16, inProgress: 2 },
    { level: "N2", completed: 11, inProgress: 5 },
    { level: "N3", completed: 7, inProgress: 6 },
    { level: "N4", completed: 4, inProgress: 4 },
    { level: "N5", completed: 2, inProgress: 3 },
  ],
  patienceTrend: [
    { day: "D-6", average: 54 },
    { day: "D-5", average: 58 },
    { day: "D-4", average: 62 },
    { day: "D-3", average: 66 },
    { day: "D-2", average: 69 },
    { day: "D-1", average: 72 },
    { day: "Hoje", average: 76 },
  ],
};
