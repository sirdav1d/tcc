import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { gapLabel } from "@/helpers/analytics/assessments";
import type { GameLevelId } from "@/types/domain";
import type { OverviewAssessmentSource, OverviewSessionSource } from "@/types/overview";

export function buildOverviewGaps(sessions: OverviewSessionSource[], assessments: OverviewAssessmentSource[]) {
  const bySession = Map.groupBy(assessments, (turn) => turn.session_id);
  const counts = new Map<string, { numerator: number; denominator: number }>();
  for (const session of sessions) {
    const turns = (bySession.get(session.id) ?? []).filter((turn) => Array.isArray(turn.evaluation?.failureCodes));
    if (!turns.length) continue;
    const criteria = PEDAGOGY_RUBRICS[session.level_id as GameLevelId].criteria.map((criterion) => `n${session.level_id}.${criterion}`);
    // A lost attempt ends by time or prompt injection, so its unmet criteria are those still missing in its last turn.
    const lastTurn = session.status === "game_over" ? lastTurnByOrdinal(turns) : undefined;
    for (const code of [...criteria, "automatic-discount", "confrontation"]) {
      const count = counts.get(code) ?? { numerator: 0, denominator: 0 };
      count.denominator += 1;
      if (turns.some((turn) => violatedCriterion(turn, code)) || missingAtEnd(lastTurn, code)) count.numerator += 1;
      counts.set(code, count);
    }
  }
  return Array.from(counts, ([code, count]) => ({ code, label: gapLabel(code), ...count, value: Math.round(count.numerator * 100 / count.denominator) }));
}

function lastTurnByOrdinal(turns: OverviewAssessmentSource[]) {
  return turns.reduce((last, turn) => (turn.ordinal > last.ordinal ? turn : last));
}

function violatedCriterion(turn: OverviewAssessmentSource, code: string) {
  const violation = code === "n1.fit-decision" ? "fit-decision" : code;
  return turn.evaluation!.failureCodes.includes(`violated:${violation}`);
}

function missingAtEnd(lastTurn: OverviewAssessmentSource | undefined, code: string) {
  return Boolean(lastTurn?.evaluation?.failureCodes.includes(`missing:${code}`));
}
