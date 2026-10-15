import {
  BOSS_PASSIVE_PATIENCE_INTERVAL_MS,
  BOSS_PASSIVE_PATIENCE_LOSS,
  MAX_SIMULATION_CLOCK_SNAPSHOT_AGE_MS,
} from "@/constants/game";

export function calculateInitialSnapshotAge(
  serverNow: string,
  clientNow = Date.now()
): number {
  const serverTimestamp = Date.parse(serverNow);
  if (!Number.isFinite(serverTimestamp) || !Number.isFinite(clientNow)) return 0;
  return Math.min(
    MAX_SIMULATION_CLOCK_SNAPSHOT_AGE_MS,
    Math.max(0, clientNow - serverTimestamp)
  );
}

export function calculatePassiveLoss(activeElapsedMs: number): number {
  if (!Number.isFinite(activeElapsedMs) || activeElapsedMs <= 0) return 0;
  return (
    Math.floor(activeElapsedMs / BOSS_PASSIVE_PATIENCE_INTERVAL_MS) *
    BOSS_PASSIVE_PATIENCE_LOSS
  );
}
