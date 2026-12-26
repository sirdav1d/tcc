import type { WarmupQuestion } from "@/types/warmup";

export type LevelTwoExample = {
  opening: string;
  investigatingQuestion: string;
  rushedOffer: string;
};

export type LevelTwoSituationSlot = "request" | "question" | "diagnosis";

export type LevelTwoSituationContent = {
  leadQuote: string;
  situation: string;
  // Keys are the fixed option ids of the slot, so the wording never changes which option is right.
  options: Record<string, string>;
};

// Stored per company: only texts, never the right answers, which the server keeps by role.
export type LevelTwoMaterialContent = {
  example: LevelTwoExample;
  situations: Record<LevelTwoSituationSlot, LevelTwoSituationContent>;
};

export type LevelTwoMaterialView = {
  source: "company" | "generic";
  example: LevelTwoExample;
  questions: WarmupQuestion[];
};
