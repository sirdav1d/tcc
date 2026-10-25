import type { SimulatorModuleDefinition } from "@/types/simulation-ui";

export const SIMULATOR_MODULES: SimulatorModuleDefinition[] = [
  { levelId: 0, title: "Fundamentos", description: "Revise DiSC, CRM e BANT antes de conversar com um lead.", illustration: "/illustrations/simulator-modules/00-fundamentos.png" },
  { levelId: 1, title: "A Qualificação", description: "Confirme o perfil do cliente e reconheça impedimentos.", illustration: "/illustrations/simulator-modules/01-triagem.png" },
  { levelId: 2, title: "O Diagnóstico", description: "Investigue a causa, a consequência e o impacto do problema.", illustration: "/illustrations/simulator-modules/02-dor.png" },
  { levelId: 3, title: "A Negociação", description: "Acolha as objeções e entenda o que impede a compra.", illustration: "/illustrations/simulator-modules/03-escudo.png" },
  { levelId: 4, title: "A Oportunidade", description: "Conduza a qualificação e registre os fatos no CRM.", illustration: "/illustrations/simulator-modules/04-labirinto.png" },
  { levelId: 5, title: "O Fechamento", description: "Confirme o próximo passo e prepare a passagem ao closer.", illustration: "/illustrations/level-zero-crm-intro-v2.webp" },
];
