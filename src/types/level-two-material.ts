import type { WarmupQuestion } from "@/types/warmup";

export type MaterialLevelId = 2 | 3;

export type LevelTwoSituationSlot = "request" | "question" | "diagnosis";

export type LevelTwoSituationContent = {
  leadQuote: string;
  // Keys are the fixed option ids of the slot, so the wording never changes which option is right.
  options: Record<string, string>;
};

// Stored per company: only texts, never the right answers, which the server keeps by role.
export type LevelTwoMaterialContent = {
  // The three situations are one conversation with this lead. The story is the plan the AI writes first; it is never shown.
  story: string;
  situations: Record<LevelTwoSituationSlot, LevelTwoSituationContent>;
};

export type LevelThreeSituationSlot = "welcome" | "reason" | "answer";

// The answer slot keeps its two conditions apart, so the server can check which one each option cites.
export type LevelThreeAnswerContent = {
  leadQuote: string;
  conditions: string[];
  options: Record<string, string>;
};

export type LevelThreeMaterialContent = {
  // The three situations are one conversation about this single objection. The story is the plan the AI writes first; it is never shown.
  objection: string;
  story: string;
  situations: {
    welcome: LevelTwoSituationContent;
    reason: LevelTwoSituationContent;
    answer: LevelThreeAnswerContent;
  };
};

export type LevelMaterialContent = LevelTwoMaterialContent | LevelThreeMaterialContent;

export type LevelTwoMaterialView = { levelId: MaterialLevelId; source: "company" | "generic"; questions: WarmupQuestion[] };
