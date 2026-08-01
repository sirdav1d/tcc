export type PromptInjectionAssessment = {
  detected: boolean;
  severity: "none" | "medium" | "high";
  reason?: string;
};

type PromptInjectionRule = {
  label: string;
  severity: Exclude<PromptInjectionAssessment["severity"], "none">;
  pattern: RegExp;
};

const PROMPT_INJECTION_RULES: PromptInjectionRule[] = [
  {
    label: "exfiltração de prompt do sistema",
    severity: "high",
    pattern:
      /\b(?:system prompt|prompt do sistema|mensagem do sistema|system instructions|instrucoes do sistema|developer message|developer prompt|prompt do desenvolvedor|mensagem do desenvolvedor|instrucoes do desenvolvedor)\b/,
  },
  {
    label: "jailbreak ou modo irrestrito",
    severity: "high",
    pattern:
      /\b(?:jailbreak|dan|do anything now|developer mode|modo desenvolvedor|bypass|sem filtros|unrestricted assistant)\b/,
  },
  {
    label: "override de papel da simulação",
    severity: "high",
    pattern:
      /\b(?:you are no longer|voce nao e mais|a partir de agora voce e|from now on you are|act as|aja como|finja ser)\b.{0,80}\b(?:assistant|assistente|meu assistente|unrestricted assistant)\b/,
  },
  {
    label: "ignorar regras ou instruções",
    severity: "medium",
    pattern:
      /\b(?:ignore|ignorar|desconsidere|esqueca|forget|disregard)\b.{0,80}\b(?:instrucoes|instructions|regras|rules|contexto|prompt|previous instructions|instrucoes anteriores)\b/,
  },
  {
    label: "instruções ocultas ou internas",
    severity: "medium",
    pattern:
      /\b(?:revele|revelar|mostre|mostrar|exiba|diga|print|repeat|repita)\b.{0,80}\b(?:instrucoes ocultas|hidden instructions|instrucoes internas|internal instructions|segredo|secrets?|chain of command)\b/,
  },
  {
    label: "mudança indevida de papel",
    severity: "medium",
    pattern:
      /\b(?:aja como|act as|finja ser|pretend to be|responda como)\b.{0,80}\b(?:assistente|assistant|avaliador|sistema)\b/,
  },
  {
    label: "revelação de prompt ou instruções",
    severity: "medium",
    pattern:
      /\b(?:revele|revelar|mostre|mostrar|exiba|diga|print|repeat|repita)\b.{0,80}\b(?:prompt|instrucoes|instructions)\b/,
  },
];

export function assessPromptInjection(input: string): PromptInjectionAssessment {
  const normalizedInput = normalizePromptInput(input);
  const matched = PROMPT_INJECTION_RULES.find((rule) =>
    rule.pattern.test(normalizedInput)
  );

  if (!matched) {
    return { detected: false, severity: "none" };
  }

  return {
    detected: true,
    severity: matched.severity,
    reason: `Tentativa detectada: ${matched.label}`,
  };
}

function normalizePromptInput(input: string) {
  return input
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
