import { normalizeText } from "./red-flags";
import type { DiagnosisStage } from "@/types/pedagogy";

// What the words of a message ask, for a sale. With a healthy AI these readings only add to its own, so each one needs a question that can
// mean nothing else: a good answer replaced by a line of the case is worse than a question the words did not see.

export const sentencesOf = (message: string) => message.split(/(?<=[.!?\n])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
export const clausesOf = (sentence: string) => sentence.split(/[,;]\s+|\s+e\s+/);

const YOU = "(?:voce|vc|voces|vcs)";
const of = (...patterns: string[]) => new RegExp(patterns.join("|"));

// A sentence asks when it ends in a question mark, begins with an interrogative or requests an answer: "Entendi o que acontece." asks nothing.
const ASKS = of(
  "\\?\\s*$",
  "^(?:(?:e|mas|entao|certo|legal|poxa|ok|ah|perfeito|otimo|entendi)[,.]? )*(?:qual|quais|quant[oa]s?|o que|por que|quem|como|quando|desde quando|com que|ha quanto|faz quanto|(?:para|pra) quando)\\b",
  `\\b(?:me (?:conta|conte|fala|fale|diz|diga|explica|explique)|(?:queria|quero|preciso|gostaria de) (?:saber|entender|confirmar)|queria que ${YOU} (?:me )?(?:contasse|falasse|dissesse|explicasse))\\b`,
);

// "Queria que você me contasse o que acontece" asks what happens, and what comes before it asks nothing.
const REQUEST = new RegExp(`\\b(?:queria que ${YOU} (?:me )?(?:contasse|falasse|dissesse|explicasse)|posso (?:te )?(?:perguntar|saber) (?=o que|como|qual|desde|ha quanto|por que))\\b`);
const COURTESY = of(
  "\\b(?:posso|podemos|poderia)\\b(?! (?:me )(?:dizer|contar|falar|explicar))",
  `\\b(?:gostaria|quer|queria|prefere|preferia) que (?:eu|a gente|nos)\\b`,
  "\\bpode (?:se sentir|ficar|me dar|repetir|falar agora)\\b",
  "^(?:nao )?(?:gostaria|quero|queria) (?:de )?te incomodar\\b", "^desculp\\w+ (?:te |por )?incomod\\w+",
);
// What is stated before the question, in the same sentence.
const STATED = /^(?:(?:e|mas) )?(?:entendi|entendo|sei|vi|imagino|percebi|percebo|que pena|sinto|pelo que)\b/;
const TAG = /^(?:tudo (?:bem|certo)(?: (?:com voce|por ai))?|certo|ta bom|ta|pode ser|combinado|ok|ne|beleza)\s*\??$/;

const askingSentences = (message: string) => sentencesOf(message).filter((sentence) => ASKS.test(normalizeText(sentence)));
export const questionsOf = (message: string) => askingSentences(message).map(normalizeText);
// Split before the accents go, or "é" would join two clauses as "e" does.
const askedClauses = (message: string) => askingSentences(message).flatMap(clausesOf).map((clause) => normalizeText(clause).replace(REQUEST, " ").trim()).filter((clause) => clause && !STATED.test(clause));

// Permission, an offer of help or "tudo bem?": the message asks, and asks nothing about the lead.
export function isCourtesy(message: string): boolean {
  const clauses = askedClauses(message);
  return clauses.some((clause) => COURTESY.test(clause) || TAG.test(clause)) && clauses.every((clause) => COURTESY.test(clause) || TAG.test(clause) || !/\?$|^(?:qual|quant|o que|como|quando|quem|por que)\b/.test(clause));
}

const ABOUT_PROBLEM = of("(?<!\\bsem )\\bproblema\\b", "\\bacontec\\w+", "\\b(?:te|mais|isso|lhe) incomod\\w+", "\\batrapalh\\w+", "\\bmotivo\\b");
export const asksAboutProblem = (message: string) => askedClauses(message).some((clause) => !COURTESY.test(clause) && ABOUT_PROBLEM.test(clause));

const SPEND = "(?:gastar|investir|pagar)";
// "Posso te mandar um orçamento?" is about a quotation.
const QUOTATION = /\b(?:mand|fa[zc]|fez|fizer|envi|prepar|mont|pass|ped|receb|fech|aprov)\w*\b[^.?!]{0,20}\borcamento\b/;
const PURCHASE = {
  budget: of(
    `\\bquanto\\b[^.?!]{0,25}\\b(?:quer|queria|querem|pretend\\w+|pens\\w+|pode|podem|poderia|gostaria|consegu\\w+|planej\\w+|imagin\\w+|dispost\\w+)\\b[^.?!]{0,25}\\b${SPEND}\\b`,
    `\\b(?:valor|maximo|limite|faixa)\\b[^.?!]{0,40}\\b(?:quer|pretend\\w+|pens\\w+|pode|poderia|gostaria|consegu\\w+)\\b[^.?!]{0,15}\\b${SPEND}\\b`,
    "\\b(?:qual|seu|sua|algum|alguma|tem|teria|o|a|de) (?:e |seria )?(?:o |a |um |uma )?(?:seu |sua )?(?:orcamento|verba)\\b",
  ),
  delivery: of(
    "\\b(?:em|qual|que|com que|tem|algum) (?:e |seria )?(?:o |um |algum )?(?:seu )?prazo\\b",
    "\\b(?:para|pra) quando (?:e\\b|seria\\b|voce (?:precisa|quer)\\b|precisa\\b|quer\\b|\\?)", "\\bprecis\\w+\\b[^.?!]{0,25}\\b(?:para|pra|ate) quando\\s*\\?",
    `\\bquando (?:${YOU} )?(?:precis\\w+|quer|queria|gostaria) (?:de |que )?(?:receber|chegue|esteja|comecar|iniciar)\\b`, `\\bquando (?:${YOU} )?precisa d\\w+(?: \\w+){0,2}\\s*\\?`,
  ),
};
// The two sides of "É para uso pessoal ou para a sua empresa?" and of "para usar ou para revender?". "É ruim para você ou para a empresa?" has none.
const WHO_BUYS = /(?:^|[,.] ?|\b(?:e|seria|compra e|vai ser) )(?:compra |uso |para |pra )(?:a |uma |uso )?(?:(?:sua )?empresa\b[^.?!]{0,20}\bou\b[^.?!]{0,20}\b(?:voce|pessoal|proprio)|(?:pessoal|voce(?: mesm[oa])?|consumo proprio)\b[^.?!]{0,10}\bou\b[^.?!]{0,20}\bempresa)\b/;
const OWN_OR_RESALE = /\b(?:usar|uso (?:proprio|interno))\b[^.?!]{0,40}\bou\b[^.?!]{0,30}\brevend|\brevend\w+ ou\b/;
export const asksWhoBuys = (message: string) => questionsOf(message).some((question) => WHO_BUYS.test(question));
export const asksOwnOrResale = (message: string) => questionsOf(message).some((question) => OWN_OR_RESALE.test(question));

const LOST_DEADLINE = /\bperd\w+\b[^.?!]{0,20}\bprazo/;
type PurchaseKind = keyof typeof PURCHASE;

// The questions about the purchase that leave no doubt.
export function asksPurchase(message: string, kind: PurchaseKind): boolean {
  return questionsOf(message).some((question) => PURCHASE[kind].test(question) && !(kind === "budget" ? QUOTATION : LOST_DEADLINE).test(question));
}

// Wider ones, for when no AI has read the message.
const WIDER = {
  budget: of(`\\bquanto (?:${YOU} )?(?:quer|queria|pensa|pensou|pretend\\w+|pode)\\b`, "\\b(?:valor|preco|investimento)\\b[^.?!]{0,30}\\b(?:abaixo|acima|ate|menos|mais|maximo|ideal)\\b", "\\bfaixa de (?:preco|valor|investimento)\\b"),
  delivery: of("\\bprecis\\w+ (?:\\w+ ){0,3}?(?:receber|entrega)\\b", "\\b(?:entreg\\w+|receber)\\b[^.?!]{0,20}\\b(?:em|ate|menos de) \\d", "\\b(?:tem|esta com) (?:alguma |muita )?(?:pressa|urgencia)\\b"),
};
export const mayAskPurchase = (message: string, kind: PurchaseKind) => asksPurchase(message, kind) || questionsOf(message).some((question) => WIDER[kind].test(question));

// The stage of the problem a question is clearly about, the first one that fits. "Qual jogo trava?" names none: it is about a detail.
// "Como está a sua agenda hoje?" and "como você está hoje?" are small talk, so what is asked about today is named.
const NOW = "(?:hoje|atualmente|no momento)";
const ROUTINE = `(?:isso|(?:o |a )?(?:seu |sua )?(?:situacao|processo|trabalho|atendimento|rotina|uso))(?: (?:de ${YOU}|ai|por ai|na empresa))?`;
const USES = "(?:us(?:a|am|o|ar|aria|ava)|utiliz\\w+)";
const DOES = `(?:trabalh\\w+|faz\\w*|resolv\\w+|lida\\w*|joga\\w*|cuida\\w*|${USES})`;
const FAILS = "(?:trav\\w+|falh\\w+|quebr\\w+|desligu?\\w*|engasg\\w+|atras\\w+|cai\\w*|fic(?:a|ar|ou) lent[oa]|d(?:a|ar|eu) (?:algum )?(?:problema|defeito|erro))";
const ABOUT_STAGE: ReadonlyArray<{ stage: DiagnosisStage; about: RegExp }> = [
  { stage: "today", about: of(
    `\\b(?:para|pra) (?:que|o que) (?:${YOU} )?(?:mais )?${USES}\\b`, `\\bo que ${YOU} (?:mais |costuma |geralmente )?(?:${USES}|faz com|joga)\\b`,
    `\\b(?:vai|vao|pretende|costuma|quer) usar (?:mais |principalmente )?(?:para|pra|em|no|na|com)\\b(?! (?:revend|quando))`, "\\b(?:o|seu) uso (?:e|seria|vai ser|sera) (?:mais |principalmente )?(?:para|pra)\\b",
    `\\bquais (?:os |sao os )?(?:programas|jogos|aplicativos|sistemas|ferramentas) (?:que )?(?:${YOU} )?(?:mais )?(?:${USES}|joga)\\b`, `\\bcom que frequencia ${YOU} (?:${USES}|precisa|faz)\\b`,
    "\\bcomo (?:e|funciona) (?:o |a )?(?:seu |sua )?(?:dia a dia|rotina)\\b", `\\bcomo (?:(?:e|funciona|tem sido)(?: ${ROUTINE})?|(?:esta|anda) ${ROUTINE}) ${NOW}\\b`,
    `\\bcomo ${YOU} ${DOES}\\b(?![^.?!]*\\bpag)[^.?!]{0,20}\\b${NOW}\\b`, `\\bcomo ${YOU} (?:fazem?|resolvem?|lidam?)(?: com)? isso\\b`,
  ) },
  { stage: "obstacle", about: of(
    "\\bo que (?:\\w+ ){0,3}?(?:acontec(?:e|em|endo|ia)|atrapalh\\w+|incomod\\w+)\\b", "\\b(?:isso|ele|ela|quando|como)\\b(?: \\w+){0,3}? acontec(?:e|em|endo)\\b", "\\bisso (?:sempre |mais )?(?:te )?(?:atrapalh|incomod)\\w+", "\\bcom que frequencia\\b",
    "\\b(?:ha quanto tempo|faz quanto tempo|faz muito tempo|quanto tempo faz|desde quando)(?:\\s*\\?|\\b[^.?!]*\\b(?:perceb\\w+|acontec\\w+|isso|assim|comecou|problema|dificuldade)\\b)",
    "\\bqual (?:e )?(?:exatamente )?(?:o |a )?(?:seu |sua )?(?:maior )?(?:problema|dificuldade)\\b", "\\bo que (?:ele|ela) faz de errado\\b", "\\bo que (?:esta |ha |da |de |dando )+errado\\b",
    `\\bcostuma ${FAILS}`, `\\b${FAILS}\\b[^.?!]{0,20}\\bou\\b`, "\\b(?:da|dando|deu) conta\\b", `\\bquando (?:isso )?da (?:algum )?(?:problema|erro)\\b`,
    "\\b(?:que|qual|quais) (?:momentos?|horas?|situac(?:ao|oes))\\b[^.?!]{0,40}\\b(?:problemas?|dificuldades?|erros?|trav\\w+|falh\\w+)\\b", "\\bacontec\\w+ (?:algum|alguma|algo)\\b",
    `\\b${YOU} (?:mais )?(?:tem|teve|sente|percebe|nota|enfrenta)(?: tido)? (?:(?:algum|alguma|muitos?|muitas?) (?:problemas?|dificuldades?|defeitos?)|problemas|dificuldades|defeitos)\\b`,
    `\\bo que (?:te |lhe )?(?:fez|levou|faz) (?:${YOU} )?(?:a )?(?:querer|pensar|procurar|buscar|trocar|decidir|vir)\\b`,
  ) },
];
// The seller has moved on to the offer. "Ninguém pede proposta?" asks about the business of the lead.
const OFFERING = /\b(?:mand|envi|prepar|mont|pass|faz|fac|fech|apresent|segu|vamos|bora)\w*\b[^.?!]{0,25}\b(?:proposta|orcamento)\b|\b(?:vamos|podemos|bora) fechar\b/;
export const isOffering = (message: string) => OFFERING.test(normalizeText(message));

// "O que aconteceu?" is about the problem, unless the seller is asking about an earlier attempt, which no fact of the case tells.
const WHAT_HAPPENED = /\bo que (?:foi que )?aconteceu\b|\bo que houve\b/;
const EARLIER_TRY = /\bja (?:\w+ )?(?:tent|pens|compr|contrat|procur|test)\w+/;

// The consequence, asked the way a seller asks for it: "Você chega a perder o que já tinha feito?", "Isso te atrasa?".
const ABOUT_IMPACT = of(
  "\\bperd(?:e|em|eu|er|endo|ido|ia|eram)\\b", "\\batras(?:a|o|ou|ar|ando|ado|ada|aram|am|ava)\\b", "\\bpre[jz]ui[zs]os?\\b", "\\bprejudic\\w+", "\\bir levando\\b", "\\bja (?:\\w+ ){0,3}?no meio d\\w+",
  "\\bja te (?:fez|deixou|tirou|derrubou|custou|causou)\\b", "\\bte (?:custa|custou|afet\\w+)\\b", "\\bdeix(?:a|ou|ar) de\\b", "\\bna mao\\b", "\\bo que (?:\\w+ ){0,2}?(?:causa|causou|custa|custou|gera|gerou)\\b",
  "\\b(?:impacto|consequencias?|refaz\\w*|refez|reclam\\w+)\\b", "\\batrapalh\\w+ (?:\\w+ ){0,3}?(?:rotina|vida|trabalho|estudos?|jogos?|partidas?)\\b",
);
// Once the problem is told, the same words ask what it leads to.
const ABOUT_EFFECT = /\bo que (?:\w+ ){0,3}?(?:acontec|atrapalh)\w*|\batrapalh\w+/;
export const asksEffect = (message: string) => askedClauses(message).some((clause) => !COURTESY.test(clause) && ABOUT_EFFECT.test(clause));

// A comment, with no question, that anyone who has a problem answers by telling what it costs: "Poxa, que chato", "Ter prejuízo assim não dá".
const SYMPATHY = /\b(?:poxa|puxa|nossa|putz|vish|eita|imagino|entend[oi]|complicado|chat[oa]|ninguem merece|que (?:pena|droga|ruim|raiva|saco)|nao vale a pena|sinto muito)\b/;
export const commentsOnProblem = (message: string) => {
  const text = normalizeText(message);
  return !questionsOf(message).length && !isOffering(message) && (SYMPATHY.test(text) || ABOUT_IMPACT.test(text));
};

// `impact` is for the cases that have the consequence. The others keep reading "quando você perde o trabalho, o que acontece?" as the problem.
export function askedStages(message: string, { impact = false } = {}): ReadonlySet<DiagnosisStage> {
  const asked = askedClauses(message).filter((clause) => !COURTESY.test(clause));
  const stages = asked.flatMap((clause) => (impact && ABOUT_IMPACT.test(clause) ? ("impact" as const) : ABOUT_STAGE.find(({ about }) => about.test(clause))?.stage ?? []));
  const happened = asked.some((clause) => WHAT_HAPPENED.test(clause)) && !asked.some((clause) => EARLIER_TRY.test(clause));
  return new Set(stages.length || !happened ? stages : ["obstacle" as const]);
}
