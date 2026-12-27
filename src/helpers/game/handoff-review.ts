import {
  ABOVE_THE_LEAD, CONDITION_WORDS, CRM_FIELD_NOTICES, DECIDER_WORDS, DECIDES_ALONE_WORDS, HANDOFF_TALK, LEAD_DECIDES_ALONE, LEAD_WORDS, OBJECTION_WORDS, REPORT_NOTICES, SAYS_NOTHING, UNCOUNTED_DEADLINE,
  UNNAMED_DECIDER, WRITTEN_DATE,
} from "@/constants/handoff";
import { MIN_DIAGNOSIS_SUPPORTS } from "@/constants/pedagogy";
import { LEAD_SURNAMES } from "@/constants/personas";
import { getCrmFieldLabel } from "./crm";
import { HANDOFF_FIELDS } from "./handoff";
import { COMMON_STEMS, includesText, sentencesOf, stemsOf } from "./lead-case";
import { formatPrice, offerLines } from "./level-three-progress";
import { conditionKind, objectionTopic } from "./negotiation-case";
import { readAmounts, sameAmount, strangeMoney, unaccented, type CaseMoney, type WrittenAmount } from "./written-amounts";
import type { CrmState } from "@/types/domain";
import type { CrmFieldId, CrmFieldReview, DiagnosisReview, NegotiationCase, PedagogyScenario } from "@/types/pedagogy";

// In the challenge one refusal ends the match, so everything here refuses only what is certainly wrong. What it cannot tell is "not-said".
type Verdict = CrmFieldReview["verdict"];
// What the conversation had, read once for the six fields.
type Conversation = { scenario: PedagogyScenario; leadTexts: string[]; spoken: string[]; leadAmounts: WrittenAmount[]; money: CaseMoney };

export const answerText = ({ conditions, answerId }: NegotiationCase) => conditions.find(({ id }) => id === answerId)?.text ?? "";
export const deadlineText = (days: number) => (days < 2 ? `${Math.round(days * 24)} horas` : `${days} dias`);

// "É" and "e" are the same word without accents, and only one of them joins two people.
const spokenForm = (text: string) => unaccented(text.replace(/(?<!\p{L})é(?!\p{L})/giu, "eh")).replace(/\s+/g, " ").trim();

const isMoney = ({ kind }: WrittenAmount) => kind === "money" || kind === "plain";
const valuesOf = (amounts: WrittenAmount[]) => amounts.filter(isMoney).map(({ value }) => value);

// The price split and with the discount, and how much it passes the budget, are worked out by the seller.
function readMoney({ negotiation, sale }: PedagogyScenario, leadAmounts: WrittenAmount[]): CaseMoney {
  const stated = [...valuesOf(leadAmounts), ...(sale ? [sale.facts.budget] : [])];
  if (!negotiation) return { stated, workedOut: [], price: undefined };
  const { offer, conditions } = negotiation;
  const { price } = offer;
  const terms = [offer.product, ...offerLines(offer), ...conditions.map(({ text }) => text)].flatMap(readAmounts);
  const split = terms.flatMap(({ kind, raw }) => (kind === "times" ? price / raw : kind === "percent" ? [price * (1 - raw / 100), (price * raw) / 100] : []));
  return { stated: [...stated, price, ...valuesOf(terms)], workedOut: [...split, ...(sale ? [Math.abs(price - sale.facts.budget)] : [])], price };
}

function readConversation(scenario: PedagogyScenario, leadTexts: string[]): Conversation {
  const leadAmounts = leadTexts.flatMap(readAmounts);
  return { scenario, leadTexts, spoken: leadTexts.map(spokenForm), leadAmounts, money: readMoney(scenario, leadAmounts) };
}

function amountVerdict(text: string, { fact, kind }: { fact: string | undefined; kind: WrittenAmount["kind"] }, { leadAmounts, money }: Conversation): Verdict {
  const wanted = fact === undefined ? leadAmounts.filter((amount) => amount.kind === kind) : readAmounts(fact);
  if (!wanted.length) return "not-said";
  const isWanted = (amount: WrittenAmount) => wanted.some((other) => sameAmount(amount, other));
  if (!readAmounts(text).some(isWanted) || strangeMoney(text, money)) return "wrong";
  return leadAmounts.some(isWanted) ? "right" : "not-said";
}

function budgetVerdict(text: string, conversation: Conversation): Verdict {
  const { sale } = conversation.scenario;
  return amountVerdict(text, { fact: sale && formatPrice(sale.facts.budget), kind: "money" }, conversation);
}

function timingVerdict(text: string, conversation: Conversation): Verdict {
  const { sale } = conversation.scenario;
  const verdict = amountVerdict(text, { fact: sale && deadlineText(sale.facts.deadlineDays), kind: "period" }, conversation);
  if (verdict !== "wrong" || readAmounts(text).some(({ kind }) => kind === "period")) return verdict;
  const date = WRITTEN_DATE.exec(unaccented(text))?.[0];
  if (date && conversation.leadTexts.some((line) => unaccented(line).includes(date))) return "right";
  return date || UNCOUNTED_DEADLINE.test(unaccented(text)) ? "not-said" : "wrong";
}

// A typo leaves the first letter and the consonants of a name: "Viera", "Renatta". "Luana" is not "Aline".
function soundOf(name: string): string {
  const letters = unaccented(name).replace(/[^a-z]|h/g, "").replace(/z/g, "s");
  return `${letters.charAt(0)}${letters.slice(1).replace(/[aeiouy]/g, "")}`.replace(/(.)\1+/g, "$1");
}
const OTHER_SURNAMES: ReadonlySet<string> = new Set(LEAD_SURNAMES.map(soundOf));
const CONTACT_LABEL = /^(?:client|pacient|alun|lead|whats|zap|empresa|contat|comprador)/;

// The name is on the screen from the start, so it never counts as something the lead did not say. What comes after the first name in capitals
// is the surname, a label of the seller or something nobody can tell.
function contactVerdict(text: string, { scenario }: Conversation): Verdict {
  const names = scenario.identity.contact.name.split(/\s+/).map(soundOf);
  const words = text.normalize("NFC").match(/\p{L}+|[^\p{L}\s]+/gu) ?? [];
  const at = words.findIndex((word) => soundOf(word) === names[0]);
  if (at < 0) return "wrong";
  const next = words[at + 1] ?? "";
  if (!/^\p{Lu}\p{L}/u.test(next) || names.includes(soundOf(next)) || CONTACT_LABEL.test(unaccented(next))) return "right";
  return OTHER_SURNAMES.has(soundOf(next)) ? "wrong" : "not-said";
}

const JOINED = String.raw`(?:\b(?:e|com|junto|mais|da|do|das|dos|consult\w*|pergunt\w*|diz|disse)\b|[+/&])\s*(?:(?!eh\b)\w+\s+){0,2}?`;
const JOINED_PERSON = new RegExp(`${JOINED}(?:${DECIDER_WORDS.map(({ said }) => said.source).join("|")})`);
const DENIED = /\b(?:nao|sem|nem)\b(?:\s+eh\b)?[^,;.]*?(?=[,;.]|\bmas\b|\b(?:e sim|e quem)\b|\beh\b|$)/g;
const groupsIn = (text: string) => DECIDER_WORDS.filter(({ said }) => said.test(text)).map(({ group }) => group);

// Nobody else is named next to the lead. "Ela mesma, que é diretora" tells the role of the lead, and "ela e a diretora" is another person.
function namesOnlyLead(text: string, leadName: string): boolean {
  const kept = text.replace(DENIED, " ");
  if (DECIDES_ALONE_WORDS.test(kept) || /\bninguem\b/.test(text)) return true;
  const namesLead = LEAD_WORDS.test(kept) || kept.split(/\W+/).includes(unaccented(leadName).split(/\s+/)[0]);
  return namesLead && !JOINED_PERSON.test(kept);
}

// A brother is family, so naming both is one answer, and whoever is above the lead may be the board.
function namesDecider(text: string, decider: string, told: ReadonlySet<string>): boolean {
  const named = groupsIn(text.replace(DENIED, " "));
  if (decider === "board" && ABOVE_THE_LEAD.test(text)) return true;
  const accepted = new Set([decider, ...told, ...(decider === "sibling" || decider === "family" ? ["sibling", "family"] : [])]);
  return named.some((group) => group === decider) && named.every((group) => accepted.has(group));
}

// Wrong is the lead alone when somebody else decides, or a person who is not the one of the case.
function deciderVerdict(text: string, { scenario, spoken }: Conversation): Verdict {
  const { sale, identity } = scenario;
  if (!sale) return "not-said";
  const written = spokenForm(text);
  const [decider] = groupsIn(spokenForm(sale.facts.decider));
  const told = new Set(spoken.flatMap(groupsIn));
  const alone = namesOnlyLead(written, identity.contact.name);
  const isTold = decider ? told.has(decider) : spoken.some((line) => LEAD_DECIDES_ALONE.test(line));
  if (decider ? namesDecider(written, decider, told) : alone) return isTold ? "right" : "not-said";
  // "Sozinha, sem precisar de aprovação" says who decides, and what it denies names nobody.
  const kept = written.replace(DENIED, " ");
  const saysAlone = DECIDES_ALONE_WORDS.test(kept) || /\bninguem\b/.test(written);
  if (!saysAlone && !groupsIn(kept).length && UNNAMED_DECIDER.test(kept)) return "not-said";
  return alone || groupsIn(written).length || SAYS_NOTHING.test(written) ? "wrong" : "not-said";
}

// Words that show nothing about the subject, and the ones no text can do without.
const EMPTY_WORD = /^(?:par[ao]|como|porque|mais|menos|iss[oa]|isto|diss[oa]|niss[oa]|tudo|pois|entre|quando|quant[oa]s?|quem|pel[oa]s?|sobre|ainda|agora|hoje|aqui|esta\w{0,3}|ess[ea]s?|dess[ea]s?|del[ea]s?|nel[ea]s?|muit\w+|quer\w*|preci[sz]\w*|cons[ei]g\w+|lead|problem\w*|algu\w+|cada|foram|fic\w+|tod[oa]s?|com|sem|por|que|uma|uns|dos|das|nos|nas|num|numa|nao|sim|foi|fui|era|tem|ter|tel|vez|dia|dias|ate|ela|ele|eles|elas|seu|sua|meu|minha|pra|pro|ser|ver|bem|mal|mas|nem|dai|vai|vem|sao|obj|cond)$/;
const ENDING = /(?:inh[ao]s?|[ai]mento|[aei]ndo|[ai]d[ao]s?|iam?|avam?|[aei]r|[ae]m|[aeo]u|[aei]i|[aeo]s|[aeo])$/;
// The lead says "perco" and "tive", and the seller writes "perde" and "teve".
const FIRST_PERSON_ROOTS: ReadonlyMap<string, string> = new Map([["perc", "perd"], ["tiv", "tev"], ["fac", "faz"], ["fiz", "faz"], ["poss", "pod"], ["venh", "vem"], ["sint", "sent"]]);
const LEAST_ROOT = 3;

// Without the ending, "jogar" and "jogos" are one word, and "compra" and "computador" are still two.
function rootsOf(text: string): Set<string> {
  const words = (unaccented(text).match(/[a-z]{3,}/g) ?? []).filter((word) => !EMPTY_WORD.test(word));
  return new Set(words.map((word) => {
    // "Paguei" and "ficou" are spelled to keep the sound of "pagou" and "fiquei".
    const root = word.replace(ENDING, "").replace(/gu$/, "g").replace(/qu$/, "c");
    const kept = (root.length < LEAST_ROOT ? word : root).slice(0, 5);
    return FIRST_PERSON_ROOTS.get(kept) ?? kept;
  }));
}

const sharedRoots = (roots: ReadonlySet<string>, others: ReadonlySet<string>) => [...roots].filter((root) => others.has(root)).length;
const without = (roots: ReadonlySet<string>, others: ReadonlySet<string>) => new Set([...roots].filter((root) => !others.has(root)));

// Two words in common, or one when the text has little else.
function talksAbout(roots: ReadonlySet<string>, subject: ReadonlySet<string>): boolean {
  const shared = sharedRoots(roots, subject);
  return shared >= 2 || (shared === 1 && roots.size <= 2);
}

const painOf = ({ leadCase }: PedagogyScenario) => rootsOf(`${leadCase?.need ?? ""} ${leadCase?.complaint ?? ""}`);

// Another problem the company registered, and not the one of this lead. A few of them, each of a few words.
function namesOtherPain(roots: ReadonlySet<string>, scenario: PedagogyScenario): boolean {
  const own = sharedRoots(roots, painOf(scenario));
  return scenario.context.offering.split("; ").filter((pain) => pain !== scenario.leadCase?.need).map(rootsOf)
    .some((pain) => { const shared = sharedRoots(roots, pain); return shared > own && shared >= Math.min(2, pain.size); });
}

// The lead tells the problem in its own words, so the lines about it count as the registered problem does. Other words may still be about it:
// "travando" is a computer that does not run games.
function painVerdict(text: string, { scenario, leadTexts }: Conversation): Verdict {
  const written = rootsOf(text);
  if (!written.size || SAYS_NOTHING.test(unaccented(text)) || namesOtherPain(written, scenario)) return "wrong";
  // The lead arrives with the registered problem, so whoever writes it down heard it, whatever the words of the first message.
  if (talksAbout(written, painOf(scenario))) return "right";
  return talksAbout(written, new Set(leadTexts.flatMap((line) => [...rootsOf(line)]))) ? "right" : "not-said";
}

// "30 dias" is in any condition with a deadline, so it names none.
const UNIT_WORDS = rootsOf("meses anos horas semanas úteis corridos");
const CLAUSE_END = /[,;.!?]\s+|\n+/;

// The part of the text that names the condition, clause by clause: by the words of the company, or by the ones for that kind of condition.
function condition(text: string, negotiation: NegotiationCase): { own: WrittenAmount[]; named: string[] } {
  const written = answerText(negotiation);
  const kind = conditionKind(written);
  const words = without(rootsOf(written), UNIT_WORDS);
  // With no number to check, one common word of its text ("cliente", "empresa") is not the condition.
  const least = readAmounts(written).length || kind === "other" ? 1 : Math.min(2, words.size);
  const isNamed = (clause: string) => sharedRoots(words, rootsOf(clause)) >= least || (kind !== "other" && CONDITION_WORDS[kind].test(unaccented(clause)));
  return { own: readAmounts(written), named: text.split(CLAUSE_END).filter(isNamed) };
}

// The number may come in another clause ("garantia, fechamos 90 dias"), but there it needs its unit: "falei 10 min" is not "10x".
function numberFits(text: string, { own, named }: ReturnType<typeof condition>): boolean {
  const written = [...named.flatMap(readAmounts), ...readAmounts(text).filter(({ kind }) => kind !== "plain")];
  return !own.length || own.some((amount) => written.some((other) => sameAmount(amount, other)));
}

// The seller may write the objection as the lead said it, the reason that was behind it, or the price or the days the lead complained about.
function namesObjection(text: string, { objection, sign, reason }: NegotiationCase, objectionLine = ""): boolean {
  const roots = rootsOf(text);
  const written = readAmounts(text);
  return Boolean(OBJECTION_WORDS[objectionTopic(objection)]?.test(unaccented(text)))
    || sharedRoots(roots, rootsOf(objection)) > 0 || sharedRoots(roots, rootsOf(`${objectionLine} ${sign} ${reason}`)) >= 2
    || readAmounts(objectionLine).some((amount) => written.some((other) => sameAmount(amount, other)));
}

// The lead complained and accepted the condition in the conversation, or there would be no report.
function notesVerdict(text: string, { scenario, money }: Conversation): Verdict {
  const { negotiation, sale } = scenario;
  if (!negotiation) return "not-said";
  const agreed = condition(text, negotiation);
  if (!agreed.named.length || !numberFits(text, agreed) || strangeMoney(text, money)) return "wrong";
  if (namesObjection(text, negotiation, sale?.objectionLine)) return "right";
  // Any other word may be the objection said in another way. Only the condition alone certainly leaves it out.
  return without(rootsOf(text), rootsOf(`${answerText(negotiation)} ${HANDOFF_TALK}`)).size ? "not-said" : "wrong";
}

const FIELD_VERDICTS: Readonly<Record<CrmFieldId, (text: string, conversation: Conversation) => Verdict>> = {
  contactName: contactVerdict, budget: budgetVerdict, authority: deciderVerdict, pain: painVerdict, timing: timingVerdict, notes: notesVerdict,
};

export function reviewCrm({ crm, scenario, leadTexts }: { crm: Partial<CrmState>; scenario: PedagogyScenario; leadTexts: string[] }): CrmFieldReview[] {
  const conversation = readConversation(scenario, leadTexts);
  return HANDOFF_FIELDS.map((field) => {
    const text = crm[field]?.trim();
    return { field, verdict: text ? FIELD_VERDICTS[field](text, conversation) : "wrong" };
  });
}

// The wrong number is looked for next to the condition, where the seller wrote it.
function conditionProblem(report: string, negotiation: NegotiationCase): { notice: string; excerpt: string } | null {
  const agreed = condition(report, negotiation);
  if (!agreed.named.length) return { notice: REPORT_NOTICES.condition, excerpt: "" };
  if (numberFits(report, agreed)) return null;
  const kinds = new Set(agreed.own.map(({ kind }) => kind));
  const excerpt = agreed.named.flatMap(readAmounts).find(({ kind }) => kinds.has(kind))?.excerpt;
  return excerpt ? { notice: REPORT_NOTICES.wrongConditionNumber, excerpt } : { notice: REPORT_NOTICES.conditionNumber, excerpt: "" };
}

type Claims = { report: string; scenario: PedagogyScenario; leadTexts: string[] };

// Whoever read the report compares it with what the lead said, and here the seller also tells the offer, the objection and what was agreed.
// What is left has words nobody brought.
export function unsaidClaims(claims: string[], { report, scenario, leadTexts }: Claims): string[] {
  const { negotiation, leadCase, identity } = scenario;
  const agreed = negotiation ? [negotiation.objection, ...offerLines(negotiation.offer), ...negotiation.conditions.map(({ text }) => text)] : [];
  const known = new Set([...COMMON_STEMS, ...stemsOf([HANDOFF_TALK, identity.contact.name, leadCase?.need, ...agreed, ...leadTexts].join(" "))]);
  const aboutObjection = negotiation && OBJECTION_WORDS[objectionTopic(negotiation.objection)];
  const isKnown = (word: string) => known.has(word.slice(0, 4)) || Boolean(aboutObjection?.test(word));
  return claims.filter((claim) => includesText(report, claim) && !(unaccented(claim).match(/\d+|[a-z]{4,}/g) ?? []).every(isKnown));
}

// The AI that finds no problem in the report may have missed it: it only counts when the server does not find the problem either, as the
// company wrote it or as the lead told it on arriving. One word alone is chance: "alta" is in "alta resolução" and in "parcela alta".
function tellsProblem(report: string, { scenario, leadTexts: [opening = ""] }: Conversation): boolean {
  const roots = without(rootsOf(report), rootsOf(HANDOFF_TALK));
  const pain = painOf(scenario);
  return (sharedRoots(roots, pain) >= Math.min(2, pain.size) || sharedRoots(roots, rootsOf(opening)) >= 2) && !namesOtherPain(roots, scenario);
}

// How many things the lead told about the purchase the report repeats: how much it can spend, until when it needs it and who decides.
function purchaseFactsIn(report: string, { scenario: { sale }, spoken, leadAmounts }: Conversation): number {
  if (!sale) return 0;
  const written = readAmounts(report);
  const repeats = (fact: string, kind: WrittenAmount["kind"]) => readAmounts(fact).some((own) =>
    leadAmounts.some((amount) => sameAmount(amount, own)) && written.some((amount) => (amount.kind === kind || (kind === "money" && isMoney(amount))) && sameAmount(amount, own)));
  const text = spokenForm(report);
  const [decider] = groupsIn(spokenForm(sale.facts.decider));
  const tellsWho = decider ? groupsIn(text).includes(decider) && spoken.some((line) => groupsIn(line).includes(decider)) : DECIDES_ALONE_WORDS.test(text) && spoken.some((line) => LEAD_DECIDES_ALONE.test(line));
  return [repeats(formatPrice(sale.facts.budget), "money"), repeats(deadlineText(sale.facts.deadlineDays), "period"), tellsWho].filter(Boolean).length;
}

const REPORT_CLAUSE = /[,;:.!?\n()+/]+|\s-+\s|\s(?:e|mas|pq|porque|pois)\s/i;

// Whether the report has two things the lead told. The problem and the condition prove nothing: the seller has to write them anyway. A clause
// about something the lead said is a proof, and so is each purchase fact. When no AI read the report, a clause in words of the seller's own may
// be one too, and only a report with nothing else is certainly short of them. At most 600 characters against some dozens of lines.
function citesFacts(report: string, conversation: Conversation, judged: boolean): boolean {
  const { leadCase, negotiation, identity, sale } = conversation.scenario;
  const owed = rootsOf([leadCase?.need, leadCase?.complaint, negotiation && answerText(negotiation), HANDOFF_TALK, identity.contact.name].join(" "));
  const clauses = report.split(REPORT_CLAUSE).map((clause) => without(rootsOf(clause), owed)).filter(({ size }) => size > 0);
  const aboutPurchase = sale ? rootsOf(`posso gastar preciso receber quem decide ${sale.facts.decider}`) : new Set<string>();
  const lines = conversation.leadTexts.flatMap(sentencesOf).map((line) => without(without(rootsOf(line), owed), aboutPurchase));
  const used = new Set<string>();
  const proofs = clauses.filter((clause) => {
    const isProof = lines.some((said) => talksAbout(clause, said) && sharedRoots(without(clause, used), said) > 0);
    if (isProof) for (const root of clause) used.add(root);
    return isProof || (!judged && clause.size >= 2);
  });
  return proofs.length + purchaseFactsIn(report, conversation) >= MIN_DIAGNOSIS_SUPPORTS;
}

function crmNotice(crm: CrmFieldReview[], fill: (notice: string, excerpt?: string) => string): string | null {
  const wrong = crm.filter(({ verdict }) => verdict === "wrong").map(({ field }) => field);
  if (wrong.length > 1) return fill(REPORT_NOTICES.crmFields, wrong.map((field) => getCrmFieldLabel(field, 5)).join(", "));
  return wrong.length ? fill(CRM_FIELD_NOTICES[wrong[0]]) : null;
}

const NOT_JUDGED: Pick<DiagnosisReview, "supports" | "problem" | "invented"> = { supports: [], problem: null, invented: null };
type ReportInput = { report: string; crm: CrmFieldReview[]; scenario: PedagogyScenario; diagnosis: DiagnosisReview | null; leadTexts: string[] };

// `diagnosis` is null when no AI answered. The notice tells everything there is to fix, because the next report may be the last one.
export function reviewReport({ report, crm, scenario, diagnosis, leadTexts }: ReportInput): { approved: boolean; notice: string | null } {
  const conversation = readConversation(scenario, leadTexts);
  const { supports, problem, invented } = diagnosis ?? NOT_JUDGED;
  const [name] = scenario.identity.contact.name.trim().split(/\s+/);
  const fill = (notice: string, excerpt = "") => notice.replace("{nome}", name).replace("{trecho}", () => excerpt);
  const agreed = scenario.negotiation ? conditionProblem(report, scenario.negotiation) : null;
  const claim = unsaidClaims(invented ? [invented] : [], { report, scenario, leadTexts })[0]?.trim().replace(/[.!?;,\s]+$/, "");
  const number = strangeMoney(report, conversation.money);
  const alreadyQuoted = number && [agreed?.excerpt, claim].some((excerpt) => excerpt?.includes(number));
  const notices = [
    agreed && fill(agreed.notice, agreed.excerpt),
    claim && fill(REPORT_NOTICES.invented, claim),
    number && !alreadyQuoted && fill(REPORT_NOTICES.unknownNumber, number),
    crmNotice(crm, fill),
    problem === "conclusion" && !tellsProblem(report, conversation) && fill(REPORT_NOTICES.need),
    supports.length < MIN_DIAGNOSIS_SUPPORTS && !citesFacts(report, conversation, diagnosis !== null) && fill(REPORT_NOTICES.facts),
  ].filter(Boolean);
  return { approved: !notices.length, notice: notices.join(" ") || null };
}
