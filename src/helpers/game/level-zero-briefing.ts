import type { LevelZeroBriefing, LevelZeroExample } from "@/types/level-zero";

export function buildLevelZeroBriefing(example: LevelZeroExample): LevelZeroBriefing {
  return [
    [
      { field: "pain", parts: [mark(`${example.pain} ${example.impact}`)] },
      " Esse é o cenário que você encontra ao conversar com ",
      { field: "contactName", parts: [mark(example.contactName)] },
      ", da empresa ",
      { field: "company", parts: [mark(example.company)] },
      ".",
    ],
    [
      { field: "authority", parts: [`${example.contactName}, `, mark(example.contactRole), ", recomenda a solução. Quem atua como ", mark(example.approverRole), " é responsável por aprovar a compra."] },
      " ",
      { field: "budget", parts: ["O valor disponível para esse investimento ainda está ", mark("a confirmar"), "."] },
    ],
    [
      { field: "timing", parts: ["“", mark(example.purchaseTrigger.replace(/[.!?]+$/, "")), "”"] },
      `, explica ${example.contactName} ao falar do prazo. `,
      { field: "nextStep", parts: ["Vocês combinam que ", mark(example.contactName), " convidará a pessoa responsável pela aprovação para avaliar o investimento, ", mark(example.nextMeeting), "."] },
    ],
  ];
}

function mark(highlight: string) {
  return { highlight };
}

export function normalizeLevelZeroRole(value: string) {
  return value.trim()
    .replace(/^(?:IT|TI)\s+Manager$/i, "gerente de TI")
    .replace(/^(?:IT|TI)\s+Director$/i, "diretor de TI");
}
