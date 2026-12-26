import type { LevelTwoMaterialContent } from "@/types/level-two-material";

// A valid company material: the words belong to the company, the option ids to the fixed roles.
export const companyMaterial: LevelTwoMaterialContent = {
  example: {
    opening: "Oi! Meu notebook engasga nos jogos novos e queria saber o que dá para fazer.",
    investigatingQuestion: "Quais jogos engasgam mais e em que momento isso acontece?",
    rushedOffer: "Tenho uma placa de vídeo ótima. Posso te mandar a proposta agora?",
  },
  situations: {
    request: {
      leadQuote: "Preciso de uma placa de vídeo nova para jogar. Quanto custa?",
      situation: "O lead pediu o preço de uma peça. Você ainda não sabe como ele usa o computador.",
      options: {
        accept: "Passar o preço da placa de vídeo agora mesmo.",
        investigate: "Perguntar quais jogos ele usa e onde o computador engasga.",
        offer: "Oferecer um computador completo, que resolve tudo de uma vez.",
      },
    },
    question: {
      leadQuote: "Meu computador engasga bastante.",
      situation: "O lead contou o sintoma. Você quer entender como ele usa o computador.",
      options: {
        usage: "Como você usa o computador no dia a dia e o que mais incomoda?",
        confirm: "Então você quer trocar a placa de vídeo, certo?",
        shift: "Você já viu a nossa nova linha de monitores?",
      },
    },
    diagnosis: {
      leadQuote: "Os jogos travam toda vez que a cena tem muita coisa, e já tentei baixar a qualidade.",
      situation: "O lead contou o que acontece e o que já tentou. Qual diagnóstico se sustenta?",
      options: {
        grounded: "Ele precisa de mais desempenho gráfico: os jogos travam em cenas pesadas e ele já reduziu a qualidade.",
        conclusion: "Ele precisa de mais desempenho gráfico para os jogos.",
        invented: "Ele precisa de mais desempenho gráfico, porque o orçamento da casa é alto.",
      },
    },
  },
};
