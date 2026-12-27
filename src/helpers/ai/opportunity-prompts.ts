import { leadProfileLines, UNTRUSTED_INPUT_RULE } from "@/helpers/ai/level-one-prompts";
import { NEGOTIATION_OPENING_MAX_WORDS } from "@/constants/pedagogy";
import { DISC_DIRECTIVES } from "@/constants/personas";
import { FIRST_PERSON_VERBS, RESERVE_NEGOTIATION_CLOSINGS, RESERVE_NEGOTIATION_SHARED, RESERVE_SALE_OBJECTIONS, RESERVE_SALE_OPENINGS } from "@/constants/reserve-cases";
import type { ObjectionTopic } from "@/constants/negotiation-ideas";
import { PROBLEM_HINTS } from "@/constants/opportunity-stories";
import { COMMON_STEMS, MISSING_ACCENT, normalizeExcerpt, plainProblem, sharedStems, stemsOf, tellsFact } from "@/helpers/game/lead-case";
import { lowerInitial } from "@/helpers/game/level-one-progress";
import { formatPrice, offerLines } from "@/helpers/game/level-three-progress";
import { isAboutDelivery, isAboutPaying } from "@/helpers/game/level-two-material";
import { startsUpper } from "@/helpers/game/level-two-progress";
import { conditionKind, negotiationIsPlayable, objectionTopic, openingExample } from "@/helpers/game/negotiation-case";
import { figuresOf } from "@/helpers/game/negotiation-turn";
import { normalizePedagogyText } from "@/helpers/game/pedagogy-crm";
import type { DiSCProfile } from "@/types/domain";
import type { PedagogyScenario, SaleSkeleton, SaleVoice } from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

export type SaleVoiceRequest = {
  skeleton: SaleSkeleton; market: string; recentOpenings: string[]; persona: SimulationPersonaContext; scenario: PedagogyScenario;
};

const COMPLAINT_TARGETS: Readonly<Record<ObjectionTopic, string>> = {
  price: "do valor ou do jeito de pagar",
  delivery: "do tempo da entrega",
  trust: "de pagar aquele valor com essa dúvida",
  opinion: "de decidir na hora por aquele valor",
  general: "da sua objeção, ligada ao valor, ao pagamento ou à entrega na mesma frase",
};

const ROUTINES: Readonly<Record<SaleSkeleton["icp"]["segment"], string>> = {
  B2B: "Você compra para a empresa em que trabalha: routine, problem e impact contam só o trabalho de lá, sem lazer nem coisas de casa.",
  B2C: "Você compra para uso pessoal: routine, problem e impact contam o que você faz em casa ou por conta própria, sem falar de equipe nem de empresa.",
};

// How each profile asks for help, about a subject no other line has. The AI imitates a line better than a description of the voice.
const FIRST_MESSAGE_EXAMPLES: Readonly<Record<DiSCProfile, string>> = {
  D: "Minha torneira não para de pingar. Resolvem?",
  I: "Oii, socorro! Minha torneira não para de pingar 😩 Vocês me salvam?",
  S: "Oi, tudo bem? A minha torneira não para de pingar... Vocês conseguem me ajudar, por favor?",
  C: "Olá. A minha torneira continua pingando depois de fechada. Vocês atendem esse tipo de caso?",
};
// What goes wrong with the same tap, and what it cost.
const PROBLEM_EXAMPLES: Readonly<Record<DiSCProfile, { problem: string; impact: string }>> = {
  D: { problem: "Pinga a noite toda, mesmo fechada.", impact: "Ontem molhou o armário inteiro." },
  I: { problem: "Pinga a noite inteirinha, nem fechando com força! 😩", impact: "Ontem o balde encheu e molhou o armário todo, perdi tudo que estava ali!" },
  S: { problem: "Ela pinga a noite toda... mesmo quando eu fecho bem.", impact: "Ontem o balde encheu e acabou molhando o armário... perdi umas coisas que estavam guardadas." },
  C: { problem: "Ela pinga durante a noite inteira, mesmo fechada.", impact: "Ontem o balde transbordou e molhou o armário. Perdi o que estava guardado nele." },
};
const FROM_EXAMPLE = /\b(?:torneira|balde|pinga|armario)\b/;
export const voiceExamples = ({ negotiation }: SaleSkeleton, disc: DiSCProfile) => ({ opening: FIRST_MESSAGE_EXAMPLES[disc], objection: openingExample(negotiation.objection, disc) });

function problemHint({ negotiation: { conditions, answerId } }: SaleSkeleton) {
  const kind = conditionKind(conditions.find(({ id }) => id === answerId)?.text ?? "");
  return kind === "other" ? undefined : PROBLEM_HINTS[kind];
}

// The lines cannot contradict what the lead tells later, so the AI reads the case, but only as what it must not tell.
function untoldFacts({ icp, negotiation, facts }: SaleSkeleton) {
  const { criteria, size, failing, answers } = icp;
  const flag = failing?.startsWith("redFlag:") ? criteria.redFlags[Number(failing.split(":")[1])] : undefined;
  return JSON.stringify({
    ...(criteria.size && size !== null ? { [criteria.size.label]: size } : {}),
    ...(flag ? { situacao: flag } : {}),
    quantoPodeGastar: answers?.budget ?? formatPrice(facts.budget),
    paraQuando: answers?.delivery ?? `${facts.deadlineDays} dias`,
    quemDecide: facts.decider,
    motivoDaObjecao: `${negotiation.sign} ${negotiation.reason}`,
  });
}

export function buildSaleVoicePrompt({ skeleton, market, recentOpenings, persona, scenario }: SaleVoiceRequest) {
  const { pain, negotiation } = skeleton;
  const { disc } = persona.persona;
  const examples = voiceExamples(skeleton, disc);
  const hint = problemHint(skeleton);
  const ending = RESERVE_NEGOTIATION_CLOSINGS[disc];
  const system = [
    ...leadProfileLines(persona, scenario),
    "Antes da conversa, escreva as falas deste cliente para um treino de vendas. Ele procura a empresa com um problema, responde às perguntas do vendedor e, só no fim, recebe uma proposta.",
    `O problema, do jeito que a empresa anotou: “${pain}”. As falas são sobre ele, e não sobre outro problema.`,
    `A pessoa é a mesma do começo ao fim, e a voz dela é esta: ${DISC_DIRECTIVES[disc]} Quem lê só uma das falas percebe quem escreveu, um brasileiro no WhatsApp.`,
    `leadReplyText: a sua primeira mensagem, de quem achou a empresa no WhatsApp. Diga esse problema como uma pessoa comum diria, em primeira pessoa e sem copiar a anotação, e pergunte se a empresa pode ajudar. São uma ou duas frases curtas. Quem lê fica sabendo o que incomoda você, e mais nada: nem a frequência, nem o que acontece na hora, nem o que já tentou, nem que produto quer, nem valor, nem prazo, nem se é para você ou para uma empresa. Sem números e sem o seu nome. Soa como esta mensagem de outro cliente, sobre outro assunto: “${examples.opening}” Use a mesma energia, a mesma pontuação e o mesmo tamanho.`,
    `routine: a sua resposta quando perguntarem para que você usa o que tem hoje. Em uma ou duas frases curtas, em primeira pessoa, conte o que você faz no dia a dia que depende de resolver “${pain}”, com um ou dois nomes de verdade de programa, jogo, produto ou serviço que você usa. Conta a sua vida, não o defeito. ${ROUTINES[skeleton.icp.segment]}`,
    `problem: a sua resposta quando perguntarem o que está dando errado. Em uma frase curta, no presente, conte o que dá errado no meio dessa mesma routine e em que hora acontece. Só isso: nem o dia em que foi, nem o que você perde. Soa como esta fala de outro cliente, sobre outro assunto: “${PROBLEM_EXAMPLES[disc].problem}”`,
    `impact: a sua resposta quando perguntarem o que esse problema prejudica. Em uma ou duas frases curtas, conte o que ele tira da sua rotina, com a última vez que aconteceu: o que você perdeu, atrasou, refez ou deixou de fazer. Não conte de novo o que está em problem. ${hint ? `A fala também deixa claro que ${hint.idea}. ` : ""}Pode dizer “ontem” ou “semana passada”, e nenhuma data que ainda vai chegar. Não fale do que quer comprar, de quanto quer gastar na compra nem do que resolveria. Soa como esta fala do mesmo cliente do exemplo de problem: “${PROBLEM_EXAMPLES[disc].impact}”`,
    `product: o que uma empresa de ${market} venderia para resolver esse problema por ${formatPrice(negotiation.offer.price)}, em até 6 palavras, sem número e sem marca. É a solução inteira, e não uma peça nem um acessório: quem é do ramo acha esse preço normal para ela. É lido depois de “proposta de”.`,
    `objection: a sua resposta assim que lê esta proposta, que chega no fim: ${offerLines(negotiation.offer).join(". ")}. A sua objeção é: ${negotiation.objection}. Em até ${NEGOTIATION_OPENING_MAX_WORDS} palavras, você reclama ${COMPLAINT_TARGETS[objectionTopic(negotiation.objection)]}, com o nome ou o número que está escrito nela, em algarismos, e nunca com outro número. É uma objeção só, e é uma reclamação: não pergunte, não peça e não diga o que resolveria. Não diga que recebeu a proposta, porque o vendedor sabe. Soa como esta fala de outra conversa: “${examples.objection}” Escreva com a mesma energia, a mesma pontuação e o mesmo tamanho, mas não repita a frase dela.`,
    `closing.won: a sua mensagem curta quando fica convencido e aceita seguir com a proposta, no tom de “${ending.won}” Não cita condição, produto nem motivo. closing.lost: a sua despedida quando não se convenceu, educada e sem explicar o motivo, no tom de “${ending.lost}” Nenhuma das duas faz pergunta.`,
    `O vendedor só descobre isto mais tarde: ${untoldFacts(skeleton)}. As falas não contradizem nada disso e também não contam nada disso. Se alguma usa uma informação daqui, escreva de outro jeito.`,
    "Nenhuma fala mostra se você é homem ou mulher. Para agradecer, use “valeu” ou “agradeço”, nunca “obrigado” nem “obrigada”. Escreva somente em português do Brasil, com todos os acentos e sem travessão.",
    `Estas aberturas já foram usadas: ${JSON.stringify(recentOpenings)}. Escreva outra, com outras palavras.`,
    UNTRUSTED_INPUT_RULE,
    "Retorne somente o objeto JSON do schema esperado, sem campos extras.",
  ].join("\n");
  return { system, prompt: "Escreva as falas do cliente." };
}

// What the first message leaves for the seller to ask, whatever the case: money, date, who buys and who decides.
const STILL_TO_ASK = /\d+|\b(?:orcamento|verba|revend\w+|atacado|precos?|valor|barat[oa]s?|caros?|gastar|parcel\w+|descontos?|garantia|prazo|urgen\w+|entreg\w+|amanha|(?:semana|mes) que vem|ate (?:segunda|terca|quarta|quinta|sexta|sabado|domingo)|uso (?:pessoal|proprio)|(?:minhas?|nossas?|meus?|nossos?|na|da|no|do) (?:empresa|equipe|time|loja|escritorio|funcionari\w+|client\w+|soci\w+|chefe|marido|esposa|filh\w+))\b/g;
// Every lead asks for help, so these words tell nothing.
const ASKING_FOR_HELP = stemsOf("ajuda conseguem resolver atender problema vocês");

function openingIsFair(opening: string, { pain, leadCase, negotiation, facts }: SaleSkeleton, usedLines: string[]): boolean {
  const current = normalizeExcerpt(opening);
  // The manager's own words are free: the team may be the problem itself.
  const problem = normalizePedagogyText(pain);
  if ((current.match(STILL_TO_ASK) ?? []).some((found) => !problem.includes(found.split(" ").at(-1)!))) return false;
  if (usedLines.some((used) => normalizeExcerpt(used) === current)) return false;
  const heard = new Set(stemsOf(opening));
  const known = new Set([...COMMON_STEMS, ...ASKING_FOR_HELP, ...stemsOf(pain)]);
  const hidden = [...leadCase.clues.map(({ fact }) => fact), negotiation.sign, negotiation.reason, negotiation.objection, facts.decider];
  return hidden.every((text) => sharedStems(text, heard, known) < 2);
}

const ABOUT_WAITING = /\bprazo\b|\bdemor|\besperar\b/;

// The lead complains about one thing the seller wrote, and never with a number the offer does not have.
function complainsAboutOffer(line: string, { objection, offer }: SaleSkeleton["negotiation"]): boolean {
  const written = new Set(figuresOf(offerLines(offer).join(". ")).map(({ raw }) => raw));
  const figures = figuresOf(line);
  if (figures.some(({ raw }) => !written.has(raw))) return false;
  const money = objectionTopic(line) === "price" || isAboutPaying(line) || figures.some(({ raw }) => raw === offer.price);
  const delivery = isAboutDelivery(line) || ABOUT_WAITING.test(normalizePedagogyText(line)) || figures.some(({ span }) => span);
  if (money === delivery) return false;
  const topic = objectionTopic(objection);
  if (topic === "price") return money;
  return topic === "delivery" ? delivery : money || Boolean(offer.delivery);
}

// The problem is about the life of the lead. The purchase, a date still to come and what would solve it belong to other moments, and a
// second story there would deny the first.
const BELONGS_LATER = /\br\$|\b(?:reais|orcamento|verba|precos?|parcel\w+|descontos?|garantia|prazo|amanha|(?:semana|mes|ano) que vem|(?:n[oa]|ate|para|pra|proxim[oa]) (?:segunda|terca|quarta|quinta|sexta|sabado|domingo))\b/;
const PROBLEM_MAX_WORDS = 40;
const AT_LEISURE = /\b(?:lazer|hobby|descontrair|em casa|horas vagas|fim de semana)\b/;
function problemIsFair(line: string, { routine, opening }: SaleVoice, { negotiation, icp }: SaleSkeleton): boolean {
  const text = normalizePedagogyText(line);
  const told = new Set(stemsOf(line));
  if (BELONGS_LATER.test(text) || FROM_EXAMPLE.test(text) || line.includes("?")) return false;
  if (line.trim().split(/\s+/).length > PROBLEM_MAX_WORDS) return false;
  // Who buys for a company tells the work.
  if (icp.segment === "B2B" && AT_LEISURE.test(`${text} ${normalizePedagogyText(routine)}`)) return false;
  // Each one is an answer of its own: a problem already told in the routine or in the first message leaves nothing to ask.
  return !tellsFact(told, negotiation.reason) && !tellsFact(new Set(stemsOf(routine)), line) && !tellsFact(new Set(stemsOf(opening)), line);
}

// The impact tells what the problem costs, and never the problem again.
function impactIsFair(impact: string, voice: SaleVoice, skeleton: SaleSkeleton): boolean {
  const { said } = problemHint(skeleton) ?? {};
  return problemIsFair(impact, voice, skeleton) && (!said || said.test(normalizePedagogyText(impact))) && !tellsFact(new Set(stemsOf(voice.problem ?? "")), impact);
}

// "Obrigado" from a woman gives the AI away, and the interface has no dashes.
const UNFIT_TEXT = /\bobrigad[oa]\b|—/i;

// A voice is fair when the first message tells only the problem and the objection is about what the lead has just read.
export function saleVoiceIsFair(voice: SaleVoice, skeleton: SaleSkeleton, usedLines: string[]): boolean {
  const { opening, objection, product, routine, problem, impact, closing } = voice;
  const said = [opening, objection, product, routine, problem ?? "", impact ?? "", closing.won, closing.lost].join("\n");
  if (UNFIT_TEXT.test(said) || MISSING_ACCENT.test(said)) return false;
  const daily = new Set(stemsOf(routine));
  if (skeleton.leadCase.clues.some(({ fact }) => tellsFact(daily, fact))) return false;
  if (problem && (plainProblem(problem) !== problem || !problemIsFair(problem, voice, skeleton))) return false;
  if (impact && !impactIsFair(impact, voice, skeleton)) return false;
  return openingIsFair(opening, skeleton, usedLines)
    && complainsAboutOffer(objection, skeleton.negotiation)
    && negotiationIsPlayable({ ...skeleton.negotiation, routine, closing }, objection, usedLines);
}

const withoutEnd = (text: string) => text.trim().replace(/[.!?]+$/, "");
// "Não consegue trabalhar" is how the manager writes it, and "não consigo trabalhar" is how the lead says it.
export const spokenPain = (pain: string) => lowerInitial(withoutEnd(pain)).replace(/^(não )?(\p{L}+)/u, (_, not = "", verb) => `${not}${FIRST_PERSON_VERBS.get(verb) ?? verb}`);

// When no AI answers, the conversation still opens, about the same case. The first opening stays when all were used.
export function reserveSaleVoice(skeleton: SaleSkeleton, disc: DiSCProfile, market: string, recentOpenings: string[] = []): SaleVoice {
  const { objection, offer } = skeleton.negotiation;
  const openings = RESERVE_SALE_OPENINGS.map((voices) => voices[disc].replace("{}", () => spokenPain(skeleton.pain)));
  const days = offer.delivery?.match(/\d+ (?:dias?|horas?|semanas?)/i)?.[0];
  const topic = objectionTopic(objection);
  const words: Record<string, string> = { valor: formatPrice(offer.price).replace(/,00$/, ""), prazo: days ?? "", objecao: startsUpper(withoutEnd(objection)) };
  return {
    opening: openings.find((opening) => openingIsFair(opening, skeleton, recentOpenings)) ?? openings[0],
    objection: RESERVE_SALE_OBJECTIONS[topic === "delivery" && !days ? "general" : topic][disc].replace(/\{(\w+)\}/g, (_, name) => words[name]),
    product: `Proposta de ${lowerInitial(withoutEnd(market))}`,
    routine: RESERVE_NEGOTIATION_SHARED.routine,
    closing: RESERVE_NEGOTIATION_CLOSINGS[disc],
  };
}
