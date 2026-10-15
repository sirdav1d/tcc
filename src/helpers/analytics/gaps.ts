import { ANALYTICS_VIOLATIONS } from "@/constants/analytics";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import type { AnalyticsGap, AssessmentEvent } from "@/types/analytics";
export function buildGaps(events: AssessmentEvent[]): AnalyticsGap[] {
  const unique = new Map<string, AssessmentEvent>();
  for (const event of events) {
    const key = `${event.sessionId}:${event.turnId}`;
    if (event.ruleVersion === PEDAGOGY_RULE_VERSION && !unique.has(key)) unique.set(key, event);
  }
  const evaluated = [...unique.values()];
  if (!evaluated.length) return [];
  const codes = new Set([...evaluated.flatMap((event) => event.applicableCriteria), ...ANALYTICS_VIOLATIONS]);
  return [...codes].sort().map((code) => gapFor(code, evaluated));
}
function gapFor(code: string, events: AssessmentEvent[]): AnalyticsGap {
  const eligible = events.filter((event) => applies(code, event));
  const denominator = new Set(eligible.map((event) => event.sessionId)).size;
  const numerator = new Set(eligible.filter((event) => failed(code, event)).map((event) => event.sessionId)).size;
  return { code, numerator, denominator, value: denominator ? Math.round(numerator * 100 / denominator) : 0 };
}
function applies(code: string, event: AssessmentEvent) {
  return event.applicableCriteria.includes(code) || (ANALYTICS_VIOLATIONS as readonly string[]).includes(code);
}
function failed(code: string, event: AssessmentEvent) {
  const violation = code === "n1.fit-decision" ? "fit-decision" : code;
  return event.failureCodes.includes(`violated:${violation}`) ||
    (event.terminalOutcome === "lost" && event.failureCodes.includes(`missing:${code}`));
}
