import type { ObjectionTopic } from "@/constants/negotiation-ideas";
import type { ConditionKind } from "@/constants/negotiation-stories";
import { DECIDES_ALONE, SHARED_DECIDERS } from "@/constants/opportunity-stories";
import type { DiSCProfile } from "@/types/domain";
import type { CrmFieldId } from "@/types/pedagogy";

// How a seller names what the case is about, read without accents. Meant to be generous: a wrong field refuses the report.
type PersonGroup = "board" | "partner" | "boss" | "sibling" | "family";

// Who can decide besides the lead. The first group found in the case is the one the lead tells.
export const DECIDER_WORDS: ReadonlyArray<{ group: PersonGroup; said: RegExp }> = [
  { group: "board", said: /\bdiret(?:or|ore|oria)\w*|\bdirecao\b|\bdir\b/ },
  { group: "partner", said: /\bsoci(?:[oa]s?|edade)\b/ },
  { group: "boss", said: /\bchef\w*|\bgeren(?:te|cia)\w*|\bgest(?:or|ao)\w*|\bsupervis\w+|\bcoordena\w+|\blider\w*|\bsuperior\w*/ },
  { group: "sibling", said: /\birma(?:o|os|s)?\b/ },
  { group: "family", said: /\bfamili\w+|\bparentes?\b|\bcasa\b|\bespos\w+|\bmarido\b|\bmulher\b|\bfilh\w+|\bpais?\b|\bmae\b|\bcasal\b/ },
];

// Whoever is above the lead, without saying who: it may be the board or the boss.
export const ABOVE_THE_LEAD = /\bsuperior\w*|\bchef\w*/;
// Somebody else decides, and the text does not say who.
export const UNNAMED_DECIDER = /\baprovac|\bautorizac|\bempresa\b|\bcomite\b|\bequipe\b|\btime\b|\bfinanceiro\b|\bresponsave(?:l|is)\b/;

// The lead as the seller calls it, besides its own name.
export const LEAD_WORDS = /\beu\b|\bpacientes?\b|\balun[oa]s?\b|\btitular\b|\bel[ea]\b|\bpropri[oa]\b|\bmesm[oa]\b|\bclientes?\b|\blead\b|\bcomprador\w*|\bcontato\b|\bquem (?:esta )?compr\w+|\b(?:eh|decisao|so) del[ea]\b|\beh (?:[ao] )?decisora?\b/;
export const DECIDES_ALONE_WORDS = /\bsozinh\w+|\bpor conta propria\b|\bautonomia\b/;
// How a lead says that nobody else decides: "Não decido na hora" is about something else.
export const LEAD_DECIDES_ALONE = /^eu[.!]?$|\beh comigo\b|\b(?:so|sou|apenas|somente) eu\b|\beu mesm[oa]\b|\b(?<!nao )(?:decido|escolho)\b|\bso quem (?:esta )?compr\w+|\bdecisao eh (?:so |toda )?minha\b|\b(?:decid|escolh|aprov)\w*[^.!?]*\b(?:sozinh|ninguem)/;

export const OBJECTION_WORDS: Readonly<Record<ObjectionTopic, RegExp | null>> = {
  price: /\$\$|\bvlr\b|\bprec[oi]|\bcar[oa]s?\b|\bvalor|\borcament|\bverba\b|\bbarat|\bcust[oa]|\bdinheiro\b|\bpesad[oa]|\bpesou\b|\binvestiment|\bsalgad|\bpuxad|\balt[oa]\b|\bacima\b/,
  delivery: /\bprazo|\bentreg|\bdemor|\besper|\batras|\bcheg|\btempo\b/,
  trust: /\bconfi|\bdesconfi|\bqualidade\b|\bgolpe|\bmedo\b|\binsegur|\bduvid|\breceio|\bdefeito|\breputac|\bfuncion|\bnao conhec|\brisco/,
  opinion: /\bpens|\bopini|\bsoci[oa]|\bmarido\b|\bespos|\bfamili|\bchefe|\bdiret(?:or|ori)|\baprov|\bindecis|\bdecid|\bconsult|\bconvers|\bfalar com\b|\boutr[oa]s? pessoas?\b|\bcalma\b/,
  // The company wrote it in its own words, and nobody can list the other ways of saying it.
  general: null,
};

export const CONDITION_WORDS: Readonly<Record<Exclude<ConditionKind, "other">, RegExp>> = {
  warranty: /\bgarant|\bgar\b/,
  exchange: /\btroc|\bdevol|\barrepend|\bde volta\b|\breembols|\bdesist/,
  support: /\bsuporte|\bassistencia|\batend|\brespo|\bajuda|\bacompanh/,
  discount: /\bdescont|\babat|%|\bpor cento\b|\bmais barat/,
  instalments: /\bparc|\bprestac|\bvezes\b|\bvzs?\b|\d\s*x\b|\bx\b|\bdivid|\bjuros\b/,
  delivery: /\bentreg|\bcheg|\breceb|\bprazo|\d\s*h(?:oras?|rs?|s)?\b|\binici|\bcomec|\benvi|\bfrete|\bretira|\binstala|\bimplanta/,
};

// A date cannot be compared with a number of days: only the day of the conversation would tell.
export const WRITTEN_DATE = /\b\d{1,2}\/\d{1,2}\b|\bdia \d{1,2}\b|\b\d{1,2} de (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\w*/;

// A deadline with no number of days, which cannot be compared either.
export const UNCOUNTED_DEADLINE = /\b(?:essa|esta|nessa|nesta|proxima) (?:semana|quinzena)\b|\b(?:semana|mes) (?:que|q) vem\b|\b(?:esse|este|proximo) mes\b|\b(?:fim|final) d[eoa]\b|\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje)\b|(?<!\bsem )\b(?:urgen\w+|pressa)\b|\brapid\w*|\bquanto antes\b/;

// A field filled in to say that there is nothing to say.
export const SAYS_NOTHING = /^\W*(?:(?:x+|n[ai]|n\/a|ok|sim|nao|teste|nada|sei la|nao (?:sei|disse|informou|falou|contou|lembro|perguntei|tem)|sem (?:info\w*|resposta)|a (?:definir|confirmar|combinar))\W*)*$/;

// Talking about the sale itself is not a fact about the lead.
export const HANDOFF_TALK = "achou fechou combinou acordo aceitou topou convenceu resolveu ofereci proposta condição objeção cliente orçamento reunião vendedor empresa especialista";

// {nome} is the lead. Each line stands alone, and none of them says the right value.
export const REPORT_NOTICES = {
  condition: "O relatório não diz qual condição convenceu {nome}.",
  conditionNumber: "O relatório não traz o número certo da condição que convenceu {nome}.",
  wrongConditionNumber: "A condição que convenceu {nome} não tem este número: “{trecho}”.",
  invented: "{nome} não disse isto: “{trecho}”.",
  unknownNumber: "Este número do relatório não apareceu na conversa com {nome}: “{trecho}”.",
  need: "O relatório não diz do que {nome} precisa.",
  facts: "O relatório precisa citar pelo menos duas coisas que {nome} contou.",
  crmFields: "Estes campos do CRM não são o que {nome} contou: {trecho}.",
} as const;

export const CRM_FIELD_NOTICES: Readonly<Record<CrmFieldId, string>> = {
  contactName: "O contato do CRM não é a pessoa com quem você conversou.",
  budget: "O orçamento do CRM não é o que {nome} contou.",
  authority: "Quem decide a compra, no CRM, não é quem {nome} citou.",
  pain: "O problema do CRM não é o que {nome} contou.",
  timing: "O prazo do CRM não é o que {nome} contou.",
  notes: "O CRM precisa ter a objeção de {nome} e a condição que vocês combinaram, com o número certo.",
};

export const MEETING_HOURS = { "de manhã": [9, 10, 11], "à tarde": [14, 15, 16, 17] } as const;

// The national holidays that fall on the same day every year, as month and day.
export const FIXED_HOLIDAYS: ReadonlySet<string> = new Set(["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]);

type Voices = Readonly<Record<DiSCProfile, string>>;

// {horarios} is "na quinta de manhã ou na sexta à tarde".
export const MEETING_AVAILABILITY: Voices = {
  D: "Para a reunião, só consigo {horarios}.",
  I: "Bora marcar essa reunião! Eu consigo {horarios} 😄",
  S: "Para a reunião, eu consigo {horarios}. Fica bom para vocês?",
  C: "Para a reunião, tenho disponibilidade {horarios}.",
};

// What the lead answers to the time the seller chose. The wrong one sends the seller back to what the lead has already said.
export const MEETING_REPLIES: Readonly<Record<DiSCProfile, { fits: string; busy: string }>> = {
  D: { fits: "Fechado. Até lá.", busy: "Nesse horário não dá. Já falei quando posso." },
  I: { fits: "Fechou, já marquei aqui na agenda! Até lá 😄", busy: "Ai, nesse horário eu não consigo 😅 Dá uma olhadinha no que eu te falei antes?" },
  S: { fits: "Esse horário fica ótimo para mim, já deixei anotado. Até lá.", busy: "Nesse horário eu não consigo, desculpe. Pode ser em um daqueles horários que eu comentei antes?" },
  C: { fits: "Horário confirmado. A reunião já está na minha agenda.", busy: "Não tenho disponibilidade nesse horário. Peço que considere os períodos que informei antes." },
};

// The questions about the purchase that leave no doubt, besides the ones of any sale: a good reply is replaced by the line of the case only
// for these. "Você decidiu rápido, hein?" is not one of them.
const ASKED_TO_CONFIRM = "\\bconfirm\\w*\\b[^.?!]*";
export const CLEAR_QUESTIONS: Readonly<Record<"budget" | "timing" | "authority", RegExp>> = {
  budget: new RegExp(`${ASKED_TO_CONFIRM}\\b(?:orcamento|verba)\\b|\\b(?:orcamento|verba)\\b[^.?!]*\\bquais sao\\b`),
  timing: new RegExp(`${ASKED_TO_CONFIRM}\\bprazo\\b|\\bprazo\\b[^.?!]*\\bquais sao\\b`),
  authority: /\bquem (?:mais |e que |vai |que )*(?:decid\w+|aprova\w*|autoriza\w*|participa\w*|escolhe\w*|bate o martelo|da a palavra final)\b|\b(?:voce|vc) (?:que |mesm[oa] )?(?:decide|aprova|escolhe)\b|\b(?:mais alguem|alguem mais|outra pessoa)\b[^.?!]*\b(?:decid|decis|aprov|particip|opin)|\bprecisa (?:consultar|falar com|da aprovacao|de aprovacao)\b|\ba decisao (?:e|fica|depende|passa)\b/,
};
// Read when no AI answered, so there is no good reply to lose.
export const WIDE_QUESTIONS: typeof CLEAR_QUESTIONS = {
  budget: /\borcamento|\bverba\b|\bgastar\b|\binvesti|\bvalor que (?:voce|vc)\b|\bquanto (?:voce |vc )?(?:quer|queria|pensa|pensou|pretend\w+|pode|tem|tinha|gostaria|separou)\b/,
  timing: /\bprazo|\b(?:para|pra|ate) quando\b|\bquando (?:voce |vc )?(?:precisa|quer|queria|gostaria)\b|\burgen|\bpressa\b|\bquantos dias\b/,
  authority: /\bquem (?:mais )?decid|\bdecis(?:ao|or)\b|\bdecide\b|\bmais alguem\b|\balguem mais\b|\b(?:alguem|precisa\w*)\b[^.?!]*\b(?:aprov|autoriz|consultar)/,
};
// "Anotei 1500, certo?" waits for a yes or a no about that number.
export const WAITS_FOR_YES = /\bconfirm|\bcerto\b|\bne\b|\bisso\b|\bcorreto\b|\banot/;
export const ASKS_SOMETHING = /\?|\b(?:me (?:conta|conte|fala|fale|diz|diga|confirma|confirme|lembra|lembre|passa|passe)|qual|quais|quant[oa]s?|quem|quando|(?:queria|quero|preciso|gostaria de) (?:saber|confirmar|entender|anotar))\b/;
// The times come with the approved report, so until then the lead only waits for them.
export const ABOUT_MEETING = /\breuniao|\bagenda|\bhorarios?\b|\bespecialista\b|\bcloser\b|\bligar\b|\bligacao\b|\bdisponi|\bmarcar\b|\bque dia\b/;
export const ASKS_WHEN = /\bque (?:dia|horas?)\b|\bquando (?:voce|vc|da|podemos|a gente)\b|\bhorarios?\b|\bagenda\b|\bdisponi/;
export const REASON_QUESTION = /\bobjec|\bpreocup|\bduvida|\breceio|\bmedo\b|\bsegur(?:ou|ava|ando)\b|\bmotivo\b|\bincomodou\b|\bquase\b|\bdesist/;
export const AGREED_QUESTION = /\bcombin|\bfech(?:ar|ou)|\bcondic|\bconvenc|\bmudou de ideia\b|\bacord(?:o|amos)\b|\baceit/;

// The case speaks of the lead as "quem está comprando", and here the lead speaks of itself. The others are said as they are written.
export const DECIDERS_IN_FIRST_PERSON: ReadonlyMap<string, string> = new Map([
  [DECIDES_ALONE, "Quem decide sou eu."],
  [SHARED_DECIDERS.B2B[1], "Quem decide sou eu, junto com um sócio."],
  [SHARED_DECIDERS.B2C[1], "Quem decide sou eu, junto com um irmão."],
]);

// Asked about the meeting, a day the lead brings here could deny the times it can make later.
export const DAY_NAMES = /\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|de manha|a tarde|a noite)\b/g;
export const REOPENS_OBJECTION = /\bainda (?:acho|estou|to|tenho|fico|me)\b[^.!?]*\b(?:car[oa]|pesad\w+|duvidas?|insegur\w+|receio|medo|preocup\w+|pensando)\b|\bnao (?:vou|quero|sei se) (?:mais )?(?:fechar|seguir|comprar|querer)\b|\bdesisti\b|\bmudei de ideia\b|\bdesconto maior\b/;

// Said with no AI. `agreed` takes the condition; `when` sends the choice of the time back to the seller.
export const HANDOFF_LINES: Readonly<Record<DiSCProfile, { nod: string; when: string; agreed: string }>> = {
  D: { nod: "Certo.", when: "Manda os horários que eu vejo.", agreed: "Isto me convenceu: {condicao}." },
  I: { nod: "Combinado! 😄", when: "Me manda os horários que eu vejo aqui! 😊", agreed: "O que me convenceu foi isto: {condicao}! 🙌" },
  S: { nod: "Tudo bem, fico no aguardo.", when: "Pode me mandar os horários, por favor? Aí eu vejo qual dá certo.", agreed: "O que me deixou em paz para fechar foi isto: {condicao}." },
  C: { nod: "De acordo.", when: "Envie os horários disponíveis, e eu verifico qual é possível.", agreed: "O que me convenceu foi esta condição: {condicao}." },
};
