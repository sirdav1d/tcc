import { DIAGNOSIS_STAGES, MIN_DIAGNOSIS_SUPPORTS } from "@/constants/pedagogy";
import { COMMON_STEMS, includesText, normalizeExcerpt, stemsOf } from "./lead-case";
import { normalizePedagogyText } from "./pedagogy-crm";
import type { DiagnosisJudgement, DiagnosisReview, DiagnosisStage, DiagnosisSupport, LeadClue, ToldClue } from "@/types/pedagogy";

type Span = { start: number; end: number };
type ReviewInput = {
  judgement: DiagnosisJudgement; diagnosis: string; need: string; opening: string; leadReplies: string[]; clues: LeadClue[]; told: ToldClue[];
};

function spanOf(transcript: string, quote: string): Span | null {
  const needle = normalizeExcerpt(quote);
  const start = needle ? transcript.indexOf(needle) : -1;
  return start < 0 ? null : { start, end: start + needle.length };
}

const overlaps = (left: Span, right: Span) => left.start < right.end && right.start < left.end;

// The judge sometimes offers the conclusion itself as proof, so a support must share a word with the lead that is not part of the need.
function supportChecker(need: string) {
  const excluded = new Set([...COMMON_STEMS, ...stemsOf(need)]);
  return ({ diagnosisQuote, leadQuote }: DiagnosisSupport) => {
    const said = new Set(stemsOf(leadQuote));
    return stemsOf(diagnosisQuote).some((stem) => said.has(stem) && !excluded.has(stem));
  };
}

// Supports that point at the same words of the lead are the same information, so they count once.
function distinctSupports(spanned: Array<{ support: DiagnosisSupport; span: Span }>): DiagnosisSupport[] {
  let end = -1;
  return spanned.toSorted((left, right) => left.span.end - right.span.end).flatMap(({ support, span }) => {
    if (span.start < end) return [];
    end = span.end;
    return [support];
  });
}

// The first stage with a decisive clue the lead told and no support used. At most 6 told clues and 10 supports.
function missedStage(input: ReviewInput, transcript: string, supportSpans: Span[]): DiagnosisStage | null {
  const clueById = new Map(input.clues.map((clue) => [clue.id, clue]));
  const told = new Set<DiagnosisStage>();
  const used = new Set<DiagnosisStage>();
  for (const { clueId, quote } of input.told) {
    const clue = clueById.get(clueId);
    const span = spanOf(transcript, quote);
    if (!clue?.decisive || !span) continue;
    told.add(clue.stage);
    if (supportSpans.some((support) => overlaps(support, span))) used.add(clue.stage);
  }
  return DIAGNOSIS_STAGES.map((stage) => stage.id).find((id) => told.has(id) && !used.has(id)) ?? null;
}

export function reviewDiagnosis(input: ReviewInput): DiagnosisReview {
  const { judgement, diagnosis, opening, leadReplies } = input;
  const transcript = leadReplies.map(normalizePedagogyText).join("\n");
  const isProof = supportChecker(input.need);
  const spanned = judgement.supports.flatMap((support) => {
    const span = includesText(diagnosis, support.diagnosisQuote) && isProof(support) ? spanOf(transcript, support.leadQuote) : null;
    return span ? [{ support, span }] : [];
  });
  const supports = distinctSupports(spanned);
  const saidByLead = `${normalizePedagogyText(opening)}\n${transcript}`;
  const saidStems = new Set(stemsOf(saidByLead));
  // The seller writes in the third person, so an accusation also falls when every main word of it was said by the lead.
  const invented = judgement.invented.find((claim) => includesText(diagnosis, claim) && !stemsOf(claim).every((stem) => saidStems.has(stem))) ?? null;
  const problem = judgement.conclusion !== "matches" ? "conclusion"
    : invented ? "invented"
    : supports.length < MIN_DIAGNOSIS_SUPPORTS ? "support"
    : null;
  return { approved: problem === null, problem, supports, invented,
    missedStage: missedStage(input, transcript, spanned.map(({ span }) => span)) };
}
