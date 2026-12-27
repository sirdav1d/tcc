import type { LevelTwoMaterialContent } from "@/types/level-two-material";

// A valid company material: the words belong to the company, the option ids to the fixed roles.
export const companyMaterial: LevelTwoMaterialContent = {
  story: "Edita vídeo no Premiere o dia todo. O computador trava no meio da edição, e ontem perdeu uma hora de trabalho. Precisa de um computador para edição.",
  situations: {
    request: {
      leadQuote: "Oi! Vocês têm placa de vídeo?",
      options: {
        accept: "Temos sim! Qual modelo você quer? Já te passo o preço.",
        investigate: "Temos sim! Você vai usar mais para jogo ou para trabalho?",
        offer: "Temos! Mas hoje compensa mais levar o computador completo.",
      },
    },
    question: {
      leadQuote: "Vou usar para trabalho, edito vídeo no Premiere o dia todo.",
      options: {
        confirm: "Então com uma placa melhor você já resolve, né?",
        shift: "Legal! E você já viu os nossos monitores novos?",
        usage: "O dia todo pesa mesmo. O que está acontecendo com o Premiere no seu computador?",
      },
    },
    diagnosis: {
      leadQuote: "O Premiere fecha sozinho no meio da edição. Ontem perdi uma hora de trabalho.",
      options: {
        grounded: "Entendi. Para o Premiere não fechar sozinho no meio do trabalho, você precisa de um computador para edição pesada.",
        conclusion: "Entendi. Você precisa de um computador para edição pesada, é o que mais sai na loja e tem ótimo retorno.",
        invented: "Entendi. Como o seu já passou de cinco anos de uso, você precisa de um computador para edição pesada.",
      },
    },
  },
};
