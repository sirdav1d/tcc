import { MAX_SIMULATION_CLOCK_SNAPSHOT_AGE_MS } from "@/constants/game";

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

export function calculateRemainingMs(limitMs: number, activeElapsedMs: number): number {
  const spentMs =
    Number.isFinite(activeElapsedMs) && activeElapsedMs > 0 ? activeElapsedMs : 0;
  return Math.max(0, limitMs - spentMs);
}
