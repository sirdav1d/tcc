// "plain" is a number with no unit: it stands for any other with the same digits, as "garantia de 90" does for "90 dias".
type AmountKind = "plain" | "money" | "percent" | "times" | "period";
// Periods are in days, and `slack` is how far a rounder unit may be: "duas semanas" is how people say fifteen days.
export type WrittenAmount = { kind: AmountKind; raw: number; value: number; slack: number; unitDays: number; excerpt: string; article: boolean };

const ONES = { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const TEENS = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const TENS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const HUNDREDS = { cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const NUMBER_WORDS: ReadonlyMap<string, number> = new Map(Object.entries({ um: 1, uma: 1, ...ONES, ...TEENS, ...TENS, ...HUNDREDS }));

const anyOf = (words: object) => Object.keys(words).join("|");
const BELOW_HUNDRED = `(?:${anyOf(TENS)})(?:\\s+e\\s+(?:um|uma|${anyOf(ONES)}))?|${anyOf(TEENS)}|${anyOf(ONES)}`;
const NUMBER = `\\d+(?:[.,]\\d+)*|(?:${anyOf(HUNDREDS)})(?:\\s+e\\s+(?:${BELOW_HUNDRED}))?|${BELOW_HUNDRED}`;
const TIME = "an(?:o|inho)s?|(?:se|tri|bi)mestres?|mes(?:es)?|quinzenas?|semanas?|dias?|d|horas?|hrs?|hs?";
const COUNTED = `%|(?:por\\s+cento|x|vezes|vzs?|parc(?:elas?)?|prestac\\w+|${TIME})\\b`;
// A number with a bar before another is a date or a "24/7", and one glued to letters is the name of something ("16GB").
const AMOUNT = new RegExp(
  "(?<!\\w|\\d[.,/])(?<currency>r\\$\\s*)?"
  + `(?:(?:(?<thousands>${NUMBER})\\s*(?:mil|(?<k>k))|mil)\\b(?:\\s+(?:e\\s+)?(?<rest>${NUMBER})(?!\\w|/\\d|\\s*(?:${COUNTED}|mil\\b)))?`
  + `|(?<number>${NUMBER})|(?<article>uma?)(?=\\s+(?:${TIME})\\b)|(?<half>mei[oa])(?=\\s+(?:${TIME})\\b))`
  + `(?:\\s*(?<unit>${COUNTED}|reais\\b)(?<andHalf>\\s+e\\s+mei[oa]\\b)?|(?!\\w|/\\d))`, "g");
// "10 mil seguidores" is no money: "mil" is, when what comes next is a sign or a word that goes on with the sentence.
const AFTER_MONEY = /^\s*(?:$|[.,;:!?)/+\n-])|^\s+(?:por|no|na|em|a vista|p\/|pra|pro|para|e|ou|mas|ate|ela|ele|de (?:orcamento|verba|limite|entrada|teto))\b/;

type Unit = { kind: AmountKind; days?: number };
const UNITS: ReadonlyArray<Unit & { name: RegExp }> = [
  { name: /^(?:%|por)/, kind: "percent" }, { name: /^(?:x|parc|pres)/, kind: "times" }, { name: /^reais/, kind: "money" },
  { name: /^an/, kind: "period", days: 365 }, { name: /^seme/, kind: "period", days: 180 }, { name: /^tri/, kind: "period", days: 90 }, { name: /^bi/, kind: "period", days: 60 }, { name: /^mes/, kind: "period", days: 30 }, { name: /^quin/, kind: "period", days: 15 }, { name: /^sem/, kind: "period", days: 7 },
  { name: /^d/, kind: "period", days: 1 }, { name: /^h/, kind: "period", days: 1 / 24 },
];
const SLACK_BY_UNIT: ReadonlyMap<number, number> = new Map([[365, 5], [180, 3], [90, 2], [60, 2], [30, 1], [15, 1], [7, 0.5]]);

// Same length as the text, so what is found here can be quoted from it.
export const unaccented = (text: string) => text.normalize("NFC").replace(/[\u0080-\uffff]/g, (letter) => letter.normalize("NFD")[0]).toLowerCase();

// Dots and commas before three digits separate the thousands, and before one or two, the cents.
function numberIn(written: string): number {
  const digits = /^(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(written);
  if (digits) return Number(`${digits[1].replace(/\D/g, "")}.${digits[2] ?? 0}`);
  return written.split(/\s+/).reduce((sum, word) => sum + (NUMBER_WORDS.get(word) ?? 0), 0);
}

function rawAmount({ thousands, rest, number, article, half, andHalf }: Record<string, string | undefined>): number {
  if (half) return 0.5;
  if (article || number) return (number ? numberIn(number) : 1) + (andHalf ? 0.5 : 0);
  return (thousands ? numberIn(thousands) : 1) * 1_000 + (rest ? numberIn(rest) : 0);
}

function unitOf({ currency, unit, number, k }: Record<string, string | undefined>, before: string, after: string): Unit {
  if (currency) return { kind: "money" };
  // "3 vezes por semana" is not a way of paying.
  if (unit?.startsWith("v")) return { kind: /\b(?:em|ate|de)\s*$/.test(before) ? "times" : "plain" };
  const known = UNITS.find(({ name }) => unit && name.test(unit));
  // "4K" is how sharp a screen is, and "1,3k" is a price: only what it is compared with can tell.
  return known ?? { kind: !number && !k && AFTER_MONEY.test(after) ? "money" : "plain" };
}

// Every number of a text as sellers and leads write it: "R$ 1.500,00", "1,5 mil", "mil e quinhentos", "duas semanas", "48h", "10x".
export function readAmounts(text: string): WrittenAmount[] {
  const plain = unaccented(text);
  const original = text.normalize("NFC");
  return [...plain.matchAll(AMOUNT)].map((match) => {
    const groups = match.groups!;
    const raw = rawAmount(groups);
    const { kind, days = 0 } = unitOf(groups, plain.slice(0, match.index), plain.slice(match.index + match[0].length));
    return {
      kind, raw, value: days ? raw * days : raw, slack: days ? Math.max(1, raw) * (SLACK_BY_UNIT.get(days) ?? 0) : 0, unitDays: days,
      excerpt: original.slice(match.index, match.index + match[0].length).trim(), article: groups.article !== undefined,
    };
  });
}

const EXACT = 0.01;
const isNear = (left: WrittenAmount, right: WrittenAmount) => Math.abs(left.value - right.value) <= Math.max(left.slack, right.slack) + EXACT;

export function sameAmount(left: WrittenAmount, right: WrittenAmount): boolean {
  const kinds = new Set([left.kind, right.kind]);
  const comparable = kinds.size === 1 || kinds.has("plain");
  if (kinds.has("money")) return comparable && isNear(left, right);
  if (kinds.size === 1 && left.unitDays !== right.unitDays) return isNear(left, right);
  // "Parcelo em 10 meses" is "10x".
  const inInstalments = kinds.has("times") && [left, right].some(({ unitDays }) => unitDays === 30);
  return (comparable || inInstalments) && left.raw === right.raw;
}

const LEAST_MONEY = 100;

// "Duas coisas" and "um dia" are ways of speaking. A price, a period, a percentage or a number of instalments says something.
export const saysSomething = ({ kind, raw, article }: WrittenAmount) =>
  !article && (kind === "plain" ? raw >= LEAST_MONEY : kind !== "percent" || raw !== 100);

// The money of a case: what is stated in it, what the seller works out from it and the price of one unit.
export type CaseMoney = { stated: number[]; workedOut: number[]; price: number | undefined };
const MANY_UNITS = 50;
const isAbout = (said: number, real: number, share: number) => Math.abs(said - real) <= Math.max(1, real * share);

// People say "uns R$ 260" for 258,33 and "R$ 1.300" for 1.340, and the price of two units is twice the price.
function isCaseMoney(said: number, { stated, workedOut, price }: CaseMoney): boolean {
  const units = price ? Math.round(said / price) : 0;
  return stated.some((real) => isAbout(said, real, 0.04)) || workedOut.some((real) => isAbout(said, real, 0.08)) || (units > 1 && units <= MANY_UNITS && isAbout(said, price! * units, 0));
}

// The first amount written as money that is none of the case. A bare number, a percentage, a year, a time or a period may be about anything.
export function strangeMoney(text: string, money: CaseMoney): string | null {
  return readAmounts(text).find(({ kind, value }) => kind === "money" && value > 0 && !isCaseMoney(value, money))?.excerpt ?? null;
}
