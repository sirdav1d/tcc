import type { LeadCase, LeadClue } from "@/types/pedagogy";

const clue = (id: string, fact: string, decisive: boolean): LeadClue => ({
  id, stage: id.split("-")[0] as LeadClue["stage"], fact, topic: `Tema ${id}`, question: `Pergunta ${id}?`, decisive,
});

export const leadCase: LeadCase = {
  complaint: "Meu notebook engasga nos jogos.",
  request: "colocar mais memória",
  requestFits: false,
  routine: "Jogo Valorant e Baldur's Gate com dois amigos, quase toda noite.",
  clues: [
    clue("today-1", "Comprei o notebook em 2019.", true),
    clue("today-2", "Ele já tem 16 GB de memória.", true),
    clue("obstacle-1", "Engasga só nos lançamentos.", true),
    clue("obstacle-2", "Já formatei e não mudou nada.", false),
  ],
  need: "um computador com placa de vídeo dedicada",
  reason: "Os lançamentos exigem uma placa de vídeo que o notebook não tem, e memória não resolve.",
  closing: { ready: "Agora deu para entender o meu problema?", closed: "Vou ter que sair. Deu para entender o meu problema?" },
};

export const caseOpening = "Oi! Quero colocar mais memória no notebook, vocês fazem?";

// The case of level two since the consequence became a stage of its own. Levels four and five keep the two stages of `leadCase`.
export const levelTwoCase: LeadCase = {
  ...leadCase,
  clues: [...leadCase.clues, clue("impact-1", "Perdi o campeonato com os amigos no sábado.", true), clue("impact-2", "Ontem desisti de jogar e fui dormir.", false)],
};
