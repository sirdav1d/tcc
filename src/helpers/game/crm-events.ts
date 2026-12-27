import type { CrmState } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";

/** The client compares drafts only; accepted event classification belongs to the SQL transaction. */
export function getCrmPatch(confirmed: CrmState, draft: CrmState): Partial<CrmState> {
  return Object.fromEntries((Object.keys(draft) as Array<keyof CrmState>)
    .filter((field) => draft[field].trim() !== confirmed[field])
    .map((field) => [field, draft[field].trim()]));
}
export function mergeCrmDraft(previous: CrmState, draft: CrmState, incoming: CrmState): CrmState {
  return { ...incoming, ...getCrmPatch(previous, draft) };
}
export function conflictingCrmFields(baseline: CrmState, incoming: CrmState, patch: Partial<CrmState>) {
  return (Object.keys(patch) as Array<keyof CrmState>).filter((field) =>
    incoming[field] !== baseline[field] && incoming[field] !== patch[field]);
}

// The server takes no more edits once the attempt has ended or the report was approved.
export function isCrmClosed({ status, sale }: Pick<AttemptView, "status" | "sale">): boolean {
  return status !== "active" || sale?.gate === "schedule";
}
