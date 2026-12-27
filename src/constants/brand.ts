const headlineOpening = "Prepare seu time.";
const headlineEmphasis = "Venda com confiança.";

export const BRAND_CONTENT = {
  name: "cernify",
  descriptor: "Treinamento comercial",
  promise: "Reduza o tempo entre a contratação e a execução comercial.",
  headline: `${headlineOpening} ${headlineEmphasis}`,
  headlineOpening,
  headlineEmphasis,
  supportingCopy:
    "Simule conversas, pratique o CRM e acompanhe a evolução do seu\u00a0time.",
  buyer: "Diretor ou líder de Vendas B2B",
  archetype: "Sábio",
  personality: ["Clara", "Estratégica", "Confiável", "Prática"],
  sequence: ["Treinar", "Acompanhar", "Avaliar", "Decidir"],
  principles: [
    {
      title: "A decisão vem primeiro",
      description:
        "Cada tela mostra primeiro a decisão que a liderança precisa tomar.",
    },
    {
      title: "Resultados antes de promessas",
      description:
        "Progresso, critérios e resultados mostram o que cada vendedor já pode fazer.",
    },
    {
      title: "Orientação sem burocracia",
      description:
        "O sistema orienta o trabalho sem criar etapas desnecessárias.",
    },
  ],
} as const;

// The symbol's two strokes, drawn left to right; the brand dot rests at the end of the second one.
export const BRAND_SYMBOL_STROKES = [
  "M8 40V28C8 19.16 15.16 12 24 12S40 19.16 40 28V35",
  "M24 29V36C24 44.84 31.16 52 40 52S56 44.84 56 36V24",
] as const;

// One trip of the dot through the symbol. The loading screens always finish it.
export const BRAND_LOADER_CYCLE_MS = 1_800;
