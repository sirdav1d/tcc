import type { GameLevelId } from "@/types/domain";

export const MAX_SIMULATION_MESSAGE_LENGTH = 4_000;
export const MAX_CRM_FIELD_LENGTH = 5_000;
export const MIN_LEARNING_CRM_FIELD_LENGTH = 3;
export const RECOVERY_WINS_REQUIRED = 2;
export const SIMULATION_WINS_TO_UNLOCK: Readonly<Record<GameLevelId, number>> = { 0: 1, 1: 4, 2: 4, 3: 4, 4: 3, 5: 2 };
// Levels where the lead plays a customer on WhatsApp instead of a sales-training persona.
export const LEAD_OPENED_LEVELS: ReadonlySet<GameLevelId> = new Set<GameLevelId>([1, 2, 3, 4, 5]);
// Levels whose last messages answer the whole match: the conversation stays on screen, celebrating a win, until the player moves on.
export const LEVELS_READ_BEFORE_RESULT: ReadonlySet<GameLevelId> = new Set<GameLevelId>([3, 4, 5]);
// Time to read the last messages of a level one attempt before the result.
export const LEVEL_ONE_READING_PAUSE_MS = 4_000;
// Only for texts: the database enforces the limit in private.boss_time_limit_ms(level).
export const BOSS_TIME_LIMIT_MINUTES: Readonly<Record<GameLevelId, number>> = { 0: 8, 1: 8, 2: 8, 3: 8, 4: 15, 5: 20 };
export const BOSS_TIME_ANNOUNCEMENTS_MS = [120_000, 60_000, 30_000] as const;
export const BOSS_TIME_WARNING_MS = 60_000;
export const MAX_SIMULATION_CLOCK_SNAPSHOT_AGE_MS = 1_000;
// The challenge gives help once the remaining time is at or below this share of its limit.
export const BOSS_HELP_REMAINING_RATIO = 0.5;
