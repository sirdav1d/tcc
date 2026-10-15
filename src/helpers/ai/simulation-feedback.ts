export function normalizeSimulationFeedback(value: string) {
  return value.replace(/\bprobe\b/gi, "investigue").replace(/\s+/g, " ").trim();
}
