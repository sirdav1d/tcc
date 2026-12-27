export const tenantConfigPayload = {
  salesFramework: "BANT" as const,
  idealCustomerProfile: "Empresas SaaS B2B com 10 a 50 SDRs",
  productPainPoints: ["Rampagem lenta", "Baixa padronização"],
  commonObjections: ["Sem budget", "Ja treinamos internamente"],
  averageTicket: 42000,
  market: "SaaS B2B",
  decisionCriteria: ["ROI", "segurança", "tempo de implantação"],
  icpCriteria: {
    segments: ["B2B" as const],
    size: { label: "SDRs no time", minimum: 10 },
    redFlags: ["não usa CRM"],
  },
  offerConditions: [] as string[],
};
