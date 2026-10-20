import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
export function gapLabel(code: string) {
  const [level, criterion] = code.split(".");
  return criterion ? `${level.toUpperCase()}: ${ANALYTICS_GAP_LABELS[criterion] ?? criterion}` : (ANALYTICS_GAP_LABELS[code] ?? code);
}
