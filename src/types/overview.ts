import type { AnalyticsSnapshot } from "@/types/domain";

export type OverviewSellerSource = {
  id: string;
  full_name: string | null;
  email: string;
  user_journey: Array<{ current_level: number }>;
};

export type OverviewSessionSource = {
  id: string;
  user_id: string;
  level_id: number;
  status: string;
  active_elapsed_ms: number;
  completed_at: string | null;
};

export type OverviewSeller = {
  id: string;
  name: string;
  currentLevel: number;
  attempts: number;
  averageMessages: number | null;
  averageActiveMs: number | null;
  winRate: number | null;
  lastTrainingAt: string | null;
  avatar?: string;
};

export type OverviewWeek = { label: string; wins: number; losses: number };

export type OverviewSnapshot = {
  evaluatedAttempts: number;
  wins: number;
  winRate: number | null;
  averageMessagesToComplete: number | null;
  averageActiveMsToComplete: number | null;
  weeklyTraining: OverviewWeek[];
  sellers: OverviewSeller[];
  gaps: AnalyticsSnapshot["gaps"];
};

export type OverviewAssessmentSource = {
  session_id: string;
  ordinal: number;
  evaluation: { failureCodes: string[]; gameOver: boolean } | null;
};
