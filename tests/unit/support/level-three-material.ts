import type { LevelThreeMaterialContent } from "@/types/level-two-material";

// A valid company material for level three: the words belong to the company, the option ids to the fixed roles.
export const companyLevelThreeMaterial: LevelThreeMaterialContent = {
  objection: "Preço",
  story: "Uma gestora que já pagou por uma ferramenta que a equipe não soube usar.",
  situations: {
    welcome: {
      leadQuote: "Tenho medo de a equipe travar no meio da implantação.",
      options: {
        argue: "Não tem por que temer a implantação, ela sempre dá certo aqui.",
        acknowledge: "Faz sentido ter esse medo. O que mais te preocupa na implantação?",
        pressure: "Se fechar hoje, a equipe começa a usar já na próxima semana.",
      },
    },
    reason: {
      leadQuote: "Gostei da solução, mas o preço está pesando.",
      options: {
        features: "Quer que eu repita tudo o que está incluído no preço?",
        discount: "Quer que eu faça um desconto no preço agora mesmo?",
        open: "O que mais pesa na sua decisão além do valor?",
      },
    },
    answer: {
      leadQuote: "Na verdade, o que me preocupa é a equipe não conseguir usar a solução direito.",
      conditions: ["Treinamento da equipe na primeira semana", "Parcelamento em até 12 vezes sem juros"],
      options: {
        solves: "Treinamento da equipe na primeira semana, para ela usar a solução desde o início.",
        unrelated: "Parcelamento em até 12 vezes sem juros, para o valor caber no caixa.",
        unlisted: "Uma visita do diretor à sua sede no mês que vem.",
      },
    },
  },
};
