import { DIAGNOSIS_STAGES, MIN_DIAGNOSIS_SUPPORTS } from "@/constants/pedagogy";
import { COMMON_STEMS, includesText, normalizeExcerpt, sentencesOf, stemsOf } from "./lead-case";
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
function proofReader(need: string) {
  const excluded = new Set([...COMMON_STEMS, ...stemsOf(need)]);
  return ({ diagnosisQuote, leadQuote }: DiagnosisSupport) => {
    const said = new Set(stemsOf(leadQuote));
    return stemsOf(diagnosisQuote).filter((stem) => said.has(stem) && !excluded.has(stem));
  };
}

// One sentence of the diagnosis can resemble two of the lead's: from the strongest support on, each must prove something new.
function withNewProof(supports: DiagnosisSupport[], proofOf: (support: DiagnosisSupport) => string[]): DiagnosisSupport[] {
  const proven = new Set<string>();
  const kept = new Set(supports.map((support) => ({ support, proof: proofOf(support) }))
    .toSorted((left, right) => new Set(right.proof).size - new Set(left.proof).size)
    .flatMap(({ support, proof }) => {
      const fresh = proof.some((stem) => !proven.has(stem));
      for (const stem of proof) proven.add(stem);
      return fresh ? [support] : [];
    }));
  return supports.filter((support) => kept.has(support));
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

const CLAUSE_BREAK = /[,;.!?\n]+|(?:^|\s+)(?:e|mas|porque|pq|pois)\s+/i;

// A weaker judge understands the diagnosis and copies its proofs badly, so the server looks for them in what the lead told. Nobody vouches
// for these, so one word in common is not enough. At most 6 told clues against the clauses of 600 characters.
function supportsFromClues({ diagnosis, told }: ReviewInput, proofOf: (support: DiagnosisSupport) => string[]): DiagnosisSupport[] {
  const clauses = diagnosis.split(CLAUSE_BREAK).map((clause) => clause.trim()).filter(Boolean);
  return told.flatMap(({ quote }) => sentencesOf(quote)).flatMap((leadQuote) => clauses
    .map((diagnosisQuote) => ({ diagnosisQuote, leadQuote }))
    .filter((support) => { const proof = new Set(proofOf(support)); return proof.size >= 2 || [...proof].some((stem) => /\d/.test(stem)); }));
}

export function reviewDiagnosis(input: ReviewInput): DiagnosisReview {
  const { judgement, diagnosis, opening, leadReplies } = input;
  const transcript = leadReplies.map(normalizePedagogyText).join("\n");
  const proofOf = proofReader(input.need);
  // The judge sometimes backs two facts with one long excerpt, so each sentence of the lead is checked on its own.
  const locate = (found: DiagnosisSupport[]) => found.flatMap((support) => sentencesOf(support.leadQuote).map((leadQuote) => ({ ...support, leadQuote }))).flatMap((support) => {
    const span = includesText(diagnosis, support.diagnosisQuote) && proofOf(support).length > 0 ? spanOf(transcript, support.leadQuote) : null;
    return span ? [{ support, span }] : [];
  });
  const judged = locate(judgement.supports);
  const enough = withNewProof(distinctSupports(judged), proofOf).length >= MIN_DIAGNOSIS_SUPPORTS;
  const spanned = enough ? judged : [...judged, ...locate(supportsFromClues(input, proofOf))];
  const supports = withNewProof(distinctSupports(spanned), proofOf);
  const saidByLead = `${normalizePedagogyText(opening)}\n${transcript}`;
  const knownStems = new Set([...stemsOf(saidByLead), ...stemsOf(input.need), ...COMMON_STEMS]);
  // The seller writes in the third person, so an accusation falls when every main word of it was said by the lead, or is the need itself.
  const invented = judgement.invented.find((claim) => includesText(diagnosis, claim) && !stemsOf(claim).every((stem) => knownStems.has(stem))) ?? null;
  const problem = judgement.conclusion !== "matches" ? "conclusion"
    : invented ? "invented"
    : supports.length < MIN_DIAGNOSIS_SUPPORTS ? "support"
    : null;
  return { approved: problem === null, problem, supports, invented,
    missedStage: missedStage(input, transcript, spanned.map(({ span }) => span)) };
}
