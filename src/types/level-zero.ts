export type LearningCard = {
  id: string;
  title: string;
  prompt: string;
  answer: string;
};

export type LevelZeroStep = "sdr" | "disc" | "discCards" | "crmIntro" | "leadForm" | "methodologyCards" | "practice" | "completion";

export type LevelZeroNextLevelAction = {
  onAdvance: (origin: HTMLElement) => void;
  isPending: boolean;
  error: string | null;
};

export type LearningQuestion = {
  id: string;
  prompt: string;
  answer: string;
  explanation: string;
  options: ReadonlyArray<{ value: string; label: string }>;
};

export type LevelZeroLeadDraft = Record<
  "company" | "contactName" | "authority" | "pain" | "budget" | "timing" | "nextStep",
  string
>;

export type LevelZeroBriefingSegment = string | {
  field: keyof LevelZeroLeadDraft;
  parts: Array<string | { highlight: string }>;
};

export type LevelZeroBriefing = LevelZeroBriefingSegment[][];

export type LevelZeroExample = {
  company: string;
  contactName: string;
  contactRole: string;
  approverRole: string;
  pain: string;
  impact: string;
  purchaseTrigger: string;
  nextMeeting: string;
};

export type LevelZeroExampleResult =
  | { ok: true; example: LevelZeroExample }
  | { ok: false; error: string; code?: "missing-context" | "unavailable"; canConfigure?: boolean; aiUsage?: import("@/types/ai-usage").AiUsageErrorPayload };

export type LevelZeroAiUsage = {
  attemptId?: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number | null;
  durationMs: number;
};

export type LevelZeroGenerationResult = LevelZeroExampleResult & { usage: LevelZeroAiUsage[] };
