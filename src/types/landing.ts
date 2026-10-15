import type { GameLevelId } from "@/types/domain";

export type LandingVisualKey =
  | "fundamentals"
  | "qualification"
  | "pain-map"
  | "objection-shield"
  | "labyrinth"
  | "closing";

export type LandingLevelPresentation = {
  levelId: GameLevelId;
  decision: string;
  context: string;
  visual: LandingVisualKey;
  reverse: boolean;
};

export type ConversationStage = {
  delayMs: number;
  feedbackVisible: boolean;
  patience: number;
  typing: boolean;
  visibleMessageCount: number;
};
