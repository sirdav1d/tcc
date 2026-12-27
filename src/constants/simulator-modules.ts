import type { SimulatorModuleDefinition } from "@/types/simulation-ui";

export const SIMULATOR_MODULES: SimulatorModuleDefinition[] = [
  { levelId: 0, title: "Fundamentos", description: "Aprenda DiSC, BANT e CRM antes do seu primeiro lead.", illustration: "/illustrations/simulator-modules/00-fundamentos.png" },
  { levelId: 1, title: "A Qualificação", description: "Confirme se o perfil é atendido e investigue condições que possam impedir o atendimento.", illustration: "/illustrations/simulator-modules/01-qualificacao.png" },
  { levelId: 2, title: "O Diagnóstico", description: "Converse com o lead, descubra do que ele precisa e explique por quê.", illustration: "/illustrations/simulator-modules/02-diagnostico.png" },
  { levelId: 3, title: "A Negociação", description: "Segure a pressão por desconto e ache a objeção real.", illustration: "/illustrations/simulator-modules/03-negociacao.png" },
  { levelId: 4, title: "A Oportunidade", description: "Confira o perfil, entenda o problema e responda à objeção em uma conversa só.", illustration: "/illustrations/simulator-modules/04-oportunidade.png" },
  { levelId: 5, title: "O Fechamento", description: "Marque a reunião e entregue o caso pronto ao closer.", illustration: "/illustrations/level-zero-crm-intro-v2.webp" },
];
