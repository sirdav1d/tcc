import { getCrmFieldLabel } from "@/helpers/game/crm";
import { HANDOFF_FIELDS } from "@/helpers/game/handoff";
import { leadFirstName } from "@/helpers/game/level-two-progress";
import type { CrmState } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";

const listFormat = new Intl.ListFormat("pt-BR", { type: "conjunction" });

// Why the report cannot be sent yet, by the names the CRM shows. null once the six fields are filled in.
export function reportBlock(crm: CrmState): string | null {
  const missing = HANDOFF_FIELDS.filter((field) => !crm[field].trim()).map((field) => getCrmFieldLabel(field, 5));
  return missing.length > 0 ? `Para enviar o relatório, preencha no CRM: ${listFormat.format(missing)}.` : null;
}

// The server finds the time by its label, so the label goes in as it came.
export function buildMeetingMessage({ leadName, label }: { leadName: string | null | undefined; label: string }): string {
  const name = leadFirstName(leadName);
  return `${name ? `${name}, marquei` : "Marquei"} com o nosso especialista: ${label}. Pode ser?`;
}

// Why the match ended, when the last report ended it. Only a refused report loses the handoff before the time runs out.
export function reportRefusal({ status, terminationReason, sale }: Pick<AttemptView, "status" | "terminationReason" | "sale">): string | null {
  if (status !== "game_over" || terminationReason || sale?.moment !== "handoff") return null;
  return ["A partida acabou porque seu relatório foi recusado.", sale.handoff?.notice].filter(Boolean).join(" ");
}
