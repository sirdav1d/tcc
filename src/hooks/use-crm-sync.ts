"use client";

import { useRef, useState } from "react";
import { recordCrmFieldAction } from "@/actions/crm";
import { conflictingCrmFields, getCrmPatch, isCrmClosed, mergeCrmDraft } from "@/helpers/game/crm-events";
import type { CrmState } from "@/types/domain";
import type { AttemptView, CrmPatchRequest } from "@/types/simulation";
import type { CrmSaveResult } from "@/types/simulation-ui";

type Save = (input: CrmPatchRequest) => Promise<CrmSaveResult>;
type Queue = { confirmed: AttemptView; draft: CrmState; request: CrmPatchRequest | null;
  baseline: CrmState; conflicts: Array<keyof CrmState>; error: string | null };
function initialize(attempt: AttemptView): Queue {
  return { confirmed: attempt, draft: attempt.crm, baseline: attempt.crm, request: null, conflicts: [], error: null };
}

export function useCrmSync(initial: AttemptView, save: Save = recordCrmFieldAction) {
  const queue = useRef(initialize(initial));
  const active = useRef<Promise<void> | null>(null);
  const [view, setView] = useState(() => initialize(initial));
  const [saving, setSaving] = useState(false);
  function publish() { setView({ ...queue.current }); }
  function updateField(field: keyof CrmState, value: string) {
    queue.current.draft = { ...queue.current.draft, [field]: value }; publish();
  }
  function hydrate(attempt: AttemptView) {
    const state = queue.current;
    if (attempt.id !== state.confirmed.id) { queue.current = initialize(attempt); publish(); return; }
    if (attempt.crmVersion < state.confirmed.crmVersion || attempt.stateVersion < state.confirmed.stateVersion) return;
    const baseline = hydrationBaseline(state, attempt);
    const conflicts = conflictingCrmFields(baseline, attempt.crm, getCrmPatch(baseline, state.draft));
    state.conflicts = [...new Set([...state.conflicts, ...conflicts])];
    if (conflicts.length) state.error = "Este campo mudou em outra aba. Escolha qual valor manter.";
    state.draft = mergeCrmDraft(baseline, state.draft, attempt.crm);
    state.confirmed = attempt; publish();
  }
  function nextRequest(state: Queue): CrmPatchRequest | null {
    if (state.request) return state.request;
    const patch = getCrmPatch(state.confirmed.crm, state.draft);
    if (!Object.keys(patch).length) return null;
    state.baseline = state.confirmed.crm;
    return { sessionId: state.confirmed.id, requestId: crypto.randomUUID(), expectedCrmVersion: state.confirmed.crmVersion, patch };
  }
  function accept(state: Queue, attempt: AttemptView) {
    const sent = { ...state.baseline, ...state.request!.patch };
    attempt = latestProjection(state, attempt);
    const conflictedDraft = Object.fromEntries(state.conflicts.map((field) => [field, state.draft[field]]));
    state.draft = { ...mergeCrmDraft(sent, state.draft, attempt.crm), ...conflictedDraft };
    state.confirmed = attempt; state.request = null; state.error = null;
  }
  function reject(state: Queue, result: Exclude<CrmSaveResult, { ok: true }>) {
    if (result.code !== "state-conflict" || !result.attempt) throw new Error(result.error ?? "Não foi possível salvar o CRM.");
    const incoming = latestProjection(state, result.attempt);
    state.conflicts = [...new Set([...state.conflicts, ...conflictingCrmFields(state.baseline, incoming.crm, state.request!.patch)])];
    state.draft = mergeCrmDraft(state.baseline, state.draft, incoming.crm);
    state.confirmed = incoming; state.request = null;
    if (state.conflicts.length) throw new Error("Este campo mudou em outra aba. Escolha qual valor manter.");
    if (isCrmClosed(incoming)) throw new Error("O CRM foi fechado antes desta edição. Seu rascunho foi preservado.");
  }
  async function drain() {
    const state = queue.current;
    if (state.conflicts.length) throw new Error("Resolva os campos em conflito antes de salvar.");
    try {
      state.error = null;
      while (true) {
        if (state.conflicts.length) throw new Error("Resolva os campos em conflito antes de salvar.");
        state.request = nextRequest(state);
        if (!state.request) break;
        if (isCrmClosed(state.confirmed)) throw new Error("O CRM foi fechado antes desta edição. Seu rascunho foi preservado.");
        publish();
        const result = await save(state.request);
        if (result.ok) accept(state, result.attempt); else reject(state, result);
        publish();
      }
    } catch (error) {
      state.error = error instanceof Error ? error.message : "Falha ao salvar CRM.";
      throw error;
    } finally { publish(); }
  }
  function flush(): Promise<void> {
    if (!active.current) {
      setSaving(true);
      active.current = drain().finally(() => { active.current = null; setSaving(false); });
    }
    return active.current;
  }
  function resolveConflict(field: keyof CrmState, choice: "local" | "server") {
    if (active.current) return;
    const state = queue.current;
    if (choice === "server") state.draft = { ...state.draft, [field]: state.confirmed.crm[field] };
    state.conflicts = state.conflicts.filter((item) => item !== field); state.error = null; publish();
  }
  function getDraft() { return { sessionId: queue.current.confirmed.id, fields: getCrmPatch(queue.current.confirmed.crm, queue.current.draft) }; }
  return { getDraft, crm: view.draft, pending: Boolean(view.request) || Object.keys(getCrmPatch(view.confirmed.crm, view.draft)).length > 0,
    saving, error: view.error, conflicts: view.conflicts, updateField, flush, hydrate, resolveConflict };
}

function hydrationBaseline(state: Queue, incoming: AttemptView): CrmState {
  const baseline = { ...state.confirmed.crm };
  if (!state.request) return baseline;
  for (const field of Object.keys(state.request.patch) as Array<keyof CrmState>) {
    if (incoming.crm[field] === state.request.patch[field]) baseline[field] = incoming.crm[field];
  }
  return baseline;
}

function latestProjection(state: Queue, incoming: AttemptView): AttemptView {
  if (incoming.id !== state.confirmed.id) throw new Error("Resposta de outra tentativa.");
  return incoming.crmVersion < state.confirmed.crmVersion || incoming.stateVersion < state.confirmed.stateVersion
    ? state.confirmed : incoming;
}
