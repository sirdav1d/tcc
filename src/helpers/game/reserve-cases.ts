import { DIAGNOSIS_STAGES } from "@/constants/pedagogy";
import { RESERVE_CASE_MODEL, RESERVE_LEAD_CASES, RESERVE_LEAD_CLOSING, RESERVE_NEGOTIATION_CLOSINGS, RESERVE_NEGOTIATION_SHARED, RESERVE_NEGOTIATIONS, RESERVE_OFFER_PRICE } from "@/constants/reserve-cases";
import { caseIsPlayable } from "./lead-case";
import { lowerInitial } from "./level-one-progress";
import { startsUpper } from "./level-two-progress";
import { caseIdeas, negotiationIsPlayable, objectionTopic } from "./negotiation-case";
import { stableHash } from "./personas";
import type { DiSCProfile } from "@/types/domain";
import type { LeadCase, NegotiationCase } from "@/types/pedagogy";

type Drawn = { openingText: string; model: string };

function rotated<T>(options: readonly T[], seed: string): T[] {
  const start = Math.abs(stableHash(`${seed}:reserve`)) % options.length;
  return [...options.slice(start), ...options.slice(0, start)];
}

// The first one the seller can play wins. The first of all is kept when none can: the conversation must open.
const pickReserve = <T>(options: readonly T[], playable: (option: T) => boolean): T => options.find(playable) ?? options[0];

const withoutEnd = (text: string) => text.trim().replace(/[.!?]+$/, "");
const spoken = (text: string) => lowerInitial(withoutEnd(text));
const filled = (text: string, words: string) => text.replace("{}", () => words);

// The case about this objection comes first; the ones that fit any objection stand behind it.
function negotiationsAbout(objection: string, seed: string) {
  const topic = objectionTopic(objection);
  const general = rotated(RESERVE_NEGOTIATIONS.filter((reserve) => reserve.topic === "general"), seed);
  return topic === "general" ? general : [...RESERVE_NEGOTIATIONS.filter((reserve) => reserve.topic === topic), ...general];
}

export function reserveNegotiation(input: { seed: string; disc: DiSCProfile; objection: string; market: string; price: number | null; recentOpenings: string[] }): Drawn & { negotiation: NegotiationCase } {
  const { seed, disc, objection, market, recentOpenings } = input;
  const written = negotiationsAbout(objection, seed).map(({ openings, terms, literal, sign, reason, conditions, answerId }) => {
    const reserve = {
      ...RESERVE_NEGOTIATION_SHARED, sign, reason, conditions, answerId, closing: RESERVE_NEGOTIATION_CLOSINGS[disc], objection, literal, fictional: true,
      offer: { product: `Proposta de ${spoken(market)}`, price: input.price ?? RESERVE_OFFER_PRICE, ...terms },
    };
    return { negotiation: { ...reserve, hints: caseIdeas(reserve, seed) }, openingText: filled(openings[disc], startsUpper(withoutEnd(objection))), model: RESERVE_CASE_MODEL };
  });
  return pickReserve(written, ({ negotiation, openingText }) => negotiationIsPlayable(negotiation, openingText, recentOpenings));
}

export function reserveLeadCase(input: { seed: string; disc: DiSCProfile; pain: string; market: string; recentOpenings: string[] }): Drawn & { leadCase: LeadCase } {
  const { seed, disc, pain, market, recentOpenings } = input;
  const written = rotated(RESERVE_LEAD_CASES, seed).map(({ openings, complaint, clues, ...reserve }) => ({
    leadCase: {
      ...reserve, complaint: filled(complaint, startsUpper(withoutEnd(pain))), request: `ajuda na área de ${spoken(market)}`, requestFits: true, closing: RESERVE_LEAD_CLOSING,
      clues: DIAGNOSIS_STAGES.flatMap(({ id: stage }) => clues[stage].map((clue, index) => ({ ...clue, stage, id: `${stage}-${index + 1}`, decisive: index === 0 }))),
    },
    openingText: filled(openings[disc], spoken(market)), model: RESERVE_CASE_MODEL,
  }));
  return pickReserve(written, ({ leadCase, openingText }) => caseIsPlayable(leadCase, openingText, recentOpenings, market));
}
