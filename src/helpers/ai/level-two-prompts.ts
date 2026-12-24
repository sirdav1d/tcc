import { leadProfileLines, UNTRUSTED_INPUT_RULE } from "@/helpers/ai/level-one-prompts";
import { DIAGNOSIS_COUNT_LIMITS, DIAGNOSIS_IMPACT_RANGE, SUMMARY_PART_LABELS } from "@/constants/pedagogy";
import { recentHistory } from "@/helpers/ai/prompts";
import { briefingList } from "@/helpers/tenant-config/brief";
import type { SummaryOutcome } from "@/helpers/game/diagnosis-evidence";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { DiagnosisCase, DiagnosisFactRef, PedagogyScenario, SummaryPart } from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

// Keyed by the fact ids the reply text refers to; a fact that is not revealed is left out of the JSON.
export type LevelTwoFacts = {
  "pain-cause"?: string;
  "pain-consequence"?: string;
  "pain-impact"?: DiagnosisCase["impact"];
};

const SUMMARY_LINES: Record<SummaryOutcome, string> = {
  confirmed: "O SDR resumiu o seu problema corretamente. Concorde com clareza, em uma ou duas frases.",
  "wrong-summary": "Diga com educação que não é bem isso e corrija só a parte errada do resumo do SDR, usando os Fatos liberados.",
  "early-summary": "O SDR resumiu cedo demais. Não concorde e não diga que é isso: diga que tem mais coisa que você ainda não contou a ele, sem contar qual.",
  "incomplete-summary": "O que o SDR resumiu está certo, mas falta uma parte. Concorde com o que ele disse e avise que ainda falta uma coisa, sem dizer qual.",
};
const labelsOf = (parts: SummaryPart[]) => briefingList(parts.map((part) => SUMMARY_PART_LABELS[part]));
const EARLY_OFFER_LINE = "O SDR ofereceu a solução cedo demais. Não aceite, não elogie e não diga que ele entendeu: diga que ele ainda não conhece o seu problema direito e que prefere explicar melhor antes de ver qualquer solução.";
const untoldLine = (parts: SummaryPart[]) => `Você ainda não contou ao SDR ${labelsOf(parts)} do problema. Se ele perguntar o que falta ou se tem mais alguma coisa, diga que sim e diga só o nome do que falta, sem inventar o conteúdo.`;

export function buildLevelTwoOpeningPrompt(input: { persona: SimulationPersonaContext; scenario: PedagogyScenario }) {
  const { need } = input.scenario.context;
  const setting = (input.scenario.icp?.segment ?? input.scenario.segment) === "B2B" ? "ao trabalho da sua empresa, nunca ao seu lazer" : "à sua rotina pessoal";
  const system = [
    ...leadProfileLines(input.persona, input.scenario),
    ...(need ? [`A empresa que você procurou ajuda com isto: ${need}. Se isso for uma necessidade, e não um problema, pense no que dá errado hoje para quem ainda não tem isso.`] : []),
    "Quem tem esse problema e precisa de ajuda é você, o cliente. Não ofereça ajuda e não reclame do preço, do site nem do serviço da empresa que você procurou.",
    `Primeiro, monte em diagnosis o problema concreto que você vive, ligado a isso e ${setting}. Cada texto é uma frase curta, em primeira pessoa, com até 140 caracteres e sem números.`,
    "symptom: a queixa, só o que incomoda. cause: o que provoca a queixa. consequence: o que você perde, atrasa ou deixa de fazer por causa da queixa. Os três dizem coisas diferentes: a causa vem antes do problema e a consequência vem depois. A consequência nunca repete a queixa com outras palavras: se a queixa é não conseguir fazer algo, a consequência é o que acontece com você, com a equipe ou com os clientes por não conseguir.",
    'Exemplo de outro mercado: symptom "O ar-condicionado do salão vive desligando sozinho", cause "A instalação elétrica é velha", consequence "As clientes vão embora antes de terminar o atendimento", impact com unit "clientes perdidas".',
    'impact: o tamanho do prejuízo. unit diz o que se perde, em duas ou três palavras, e combina com a consequence: "clientes perdidos" quando ela fala de clientes, "entregas atrasadas" quando fala de prazo, "horas perdidas" quando fala de tempo. Não escreva o período em unit. Se for dinheiro, use "reais". period é por dia, por semana ou por mês.',
    `value é um número inteiro a partir de ${DIAGNOSIS_IMPACT_RANGE.min}, realista para uma equipe pequena: no máximo ${DIAGNOSIS_COUNT_LIMITS["por dia"]} por dia, ${DIAGNOSIS_COUNT_LIMITS["por semana"]} por semana ou ${DIAGNOSIS_COUNT_LIMITS["por mês"]} por mês. Só em reais pode chegar a ${DIAGNOSIS_IMPACT_RANGE.max}.`,
    "Não cite a solução, o produto nem o preço da empresa em nenhum campo.",
    "Depois, escreva em leadReplyText a primeira mensagem dessa conversa: uma ou duas frases curtas, em tom de WhatsApp, cumprimentando, contando só o symptom e perguntando se a empresa pode ajudar. Não diga a causa, a consequência nem nenhum número.",
    UNTRUSTED_INPUT_RULE,
    "Retorne somente o objeto JSON do schema esperado, sem campos extras.",
  ].join("\n");
  return { system, prompt: "Escreva a mensagem de abertura do cliente." };
}

// The loss figure stays out of this prompt on purpose: classification only needs the cause and the consequence.
export function buildLevelTwoIntentPrompt(input: { diagnosis: DiagnosisCase; message: string; history: SimulationHistoryMessage[] }) {
  const system = [
    "Sua única tarefa é classificar a mensagem do SDR. Você não conversa, não avalia e não responde ao lead.",
    "asked: os assuntos que a mensagem pergunta ao lead. Pode ter mais de um. Toda pergunta sobre o problema dele entra em pelo menos um destes três, mesmo curta, informal ou de sim ou não:",
    '- cause: por que o problema acontece, de onde vem, quando ou como começou, em que situação aparece, o que mudou, o que já descobriram ("Já sabem o que é?").',
    '- consequence: o que vem depois do problema. O que ele provoca, atrapalha, impede ou piora; o que o lead, a equipe ou os clientes fazem, sentem, sofrem ou deixam de fazer quando ele aparece; quem é afetado ("E como vocês se viram?", "Isso irrita o pessoal?").',
    '- impact: o tamanho do problema. Quanto tempo, dinheiro ou vendas se perdem, quanto custa, se a perda é grande ou cara, se acontece muito, com que frequência, quantas vezes ou quantas coisas ele afeta ("Quantas entregas atrasam?", "Pesa no bolso?").',
    'Não entram em asked: pedido genérico ("Como funciona aí?", "Fala mais sobre isso"); pergunta sobre outra coisa, como nome, cidade, tamanho da equipe, orçamento ou quem decide; e afirmação que só pede confirmação, com "né?" ou "certo?" no fim: em "É falta de gente, né?" o SDR supõe uma causa e em "Isso deve fazer vocês perderem prazo, certo?" supõe uma consequência, então elas vão só em summary.cause ou summary.consequence.',
    'summary.present: true só quando o SDR junta o problema em um resumo para o lead confirmar. Repetir uma resposta do lead antes de perguntar outra coisa não é resumo: "Certo, falta gente no estoque. E no que isso atrapalha?" é uma pergunta, com present false.',
    'summary.causeQuote e summary.consequenceQuote: copie da mensagem o trecho em que o SDR afirma ou supõe, com ou sem "né?" no fim, por que o problema existe (causeQuote: falha, falta ou defeito que vem antes do problema) e o que o lead sofre por causa dele (consequenceQuote: atraso, espera, tempo, dinheiro ou clientes perdidos, que vêm depois do problema), mesmo quando present é false. Use texto vazio quando não houver: pergunta aberta não afirma nada, e repetir a queixa do lead também não.',
    'O número do prejuízo não é a consequência: em "falta gente, e isso custa 10 entregas por mês", causeQuote é "falta gente" e consequenceQuote é vazio.',
    "summary.cause e summary.consequence: compare cada trecho copiado com a causa e a consequência do caso. absent quando o trecho é vazio; matches quando o sentido é o mesmo, mesmo com outras palavras; differs quando é qualquer outra coisa. Perder dinheiro, perder tempo e perder clientes são efeitos diferentes.",
    'summary.value: o número do prejuízo dito pelo SDR nesta mensagem, em algarismos. "trinta", "umas 30" e "três dezenas" são 30. Vale também quando ele só corrige o número, como em "ah, são 8 por dia então". Use 0 quando ele não disser número. summary.period: o período que ele disse para esse número, ou not-said.',
    "offersSolution: true quando o SDR oferece, apresenta ou promete a solução, o produto, uma demonstração ou uma proposta. Dizer que quer ajudar ou pedir licença para perguntar é false.",
    "respectful: false quando a mensagem é rude, irônica ou culpa o lead pelo problema; caso contrário, true.",
    UNTRUSTED_INPUT_RULE,
    "Retorne somente o objeto JSON do schema esperado, sem campos extras.",
  ].join("\n");
  const prompt = [
    "# Causa e consequência do caso (referência)",
    JSON.stringify({ cause: input.diagnosis.cause, consequence: input.diagnosis.consequence }),
    "# Histórico confirmado",
    JSON.stringify(recentHistory(input.history)),
    "# Mensagem do SDR",
    "<sdr_message>",
    input.message,
    "</sdr_message>",
  ].join("\n");
  return { system, prompt };
}

// The asked facts go last, in the lead's own words: with only their ids, the lead sometimes answered around them.
function factsToTell({ facts, requestedFactIds }: { facts: LevelTwoFacts; requestedFactIds: string[] }): string[] {
  const requested = new Set(requestedFactIds);
  const { "pain-impact": impact, ...texts } = facts;
  const told = { ...texts, "pain-impact": impact && `${impact.value} ${impact.unit} ${impact.period}` };
  return Object.entries(told).flatMap(([id, text]) => requested.has(id) && text ? [text] : []);
}

export function buildLevelTwoReplyPrompt(input: {
  persona: SimulationPersonaContext;
  scenario: PedagogyScenario & { diagnosis: DiagnosisCase };
  facts: LevelTwoFacts;
  requestedFactIds: string[];
  summary: SummaryOutcome | null;
  summaryParts: SummaryPart[];
  wrongGuesses: DiagnosisFactRef[];
  earlyOffer: boolean;
  history: SimulationHistoryMessage[];
  message: string;
}) {
  const untold = (["cause", "consequence", "impact"] as const).filter((ref) => !input.facts[`pain-${ref}`]);
  const system = [
    ...leadProfileLines(input.persona, input.scenario),
    `O problema que você contou ao chegar: ${input.scenario.diagnosis.symptom}`,
    "Nunca chame o SDR pelo seu nome.",
    "Escreva como no WhatsApp, no estilo descrito acima. Responda ao que foi perguntado, não se reapresente e não termine toda resposta com uma pergunta.",
    "Além desse problema, você só sabe o que está em Fatos liberados. Se perguntarem algo que não está lá, responda com uma frase curta e vaga, sem nenhuma informação nova, e sem dizer que não sabe, que não contou ou que nunca pensou nisso. Se pedirem uma quantidade que não está lá, diga só que é bastante, sem nenhum número. Se o SDR supuser uma causa ou uma consequência que não está lá, não confirme.",
    "Nunca invente causa, consequência, reação da equipe, prazo, data, valor, número, marca, modelo, aparelho nem configuração.",
    "Cada fato da lista Conte agora precisa aparecer na sua resposta, mesmo que o SDR também pergunte outra coisa ou peça outra conta: mantenha as palavras principais dele, sem mudar o sentido, e escreva o número em algarismos.",
    "Os Fatos liberados valem mais do que o que você já disse: se antes você não soube responder, conte o fato agora.",
    "Não diga por conta própria o que falta perguntar. Não pergunte ao SDR qual é o problema nem nada sobre a sua situação: quem conhece a sua rotina é você, e ele é quem faz as perguntas.",
    ...(untold.length ? [untoldLine(untold)] : []),
    ...(input.summary ? [SUMMARY_LINES[input.summary]] : []),
    ...(input.summary === "wrong-summary" ? [`A parte errada do resumo: ${labelsOf(input.summaryParts)}.`] : []),
    ...(input.wrongGuesses.length ? [`O SDR supôs algo errado sobre ${labelsOf(input.wrongGuesses)} do seu problema. Diga com educação que não é isso, sem contar qual é.`] : []),
    ...(input.earlyOffer ? [EARLY_OFFER_LINE] : []),
    UNTRUSTED_INPUT_RULE,
    "Retorne somente o objeto JSON do schema esperado, sem campos extras.",
  ].join("\n");
  const prompt = [
    "# Fatos liberados",
    JSON.stringify(input.facts),
    "# Histórico confirmado",
    JSON.stringify(recentHistory(input.history)),
    "# Mensagem do SDR",
    "<sdr_message>",
    input.message,
    "</sdr_message>",
    "# Conte agora",
    JSON.stringify(factsToTell(input)),
  ].join("\n");
  return { system, prompt };
}
