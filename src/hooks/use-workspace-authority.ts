"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { canAdoptWorkspaceAuthority } from "@/helpers/simulation/workspace-authority";
import type { UserJourney } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";
import type { ArchivedCrmDraft, WorkspaceAuthority, WorkspaceAuthorityHandle } from "@/types/simulation-ui";

export function useWorkspaceAuthority(initialJourney: UserJourney, initialAttempt: AttemptView | null) {
  const [authority, setAuthority] = useState({ attempt: initialAttempt, journey: initialJourney, generation: 0 });
  const confirmed = useRef(authority);
  const mounted = useRef(true);
  const { attempt, journey, generation } = authority;
  const [drafts, setDrafts] = useState<ArchivedCrmDraft[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const activeRef = useRef<WorkspaceAuthorityHandle>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function ownsAuthority() { return mounted.current && generation === confirmed.current.generation; }
  function readAuthority() { return activeRef.current?.read() ?? confirmed.current; }
  function publish(next: WorkspaceAuthority) {
    const current = confirmed.current;
    const replaced = current.attempt?.id !== next.attempt?.id || current.journey.version !== next.journey.version;
    confirmed.current = { ...next, generation: current.generation + Number(replaced) };
    setAuthority(confirmed.current);
  }
  function archiveDraft(draft: ArchivedCrmDraft) {
    if (Object.keys(draft.fields).length) setDrafts(current => [...current.filter(item => item.sessionId !== draft.sessionId), draft]);
  }
  function preserveDraft(draft: ArchivedCrmDraft) {
    if (ownsAuthority()) archiveDraft(draft);
  }
  const receiveAuthority = useEffectEvent((nextJourney: UserJourney, nextAttempt: AttemptView | null) => {
    const active = activeRef.current;
    const current = readAuthority();
    if (!canAdoptWorkspaceAuthority(current, { journey: nextJourney, attempt: nextAttempt })) return;
    if (active && current.attempt?.id !== nextAttempt?.id) {
      const departing = active.read();
      archiveDraft(departing.draft); setMessageDraft(departing.message);
    } else if (active && nextAttempt) active.hydrate(nextJourney, nextAttempt);
    publish({ journey: nextJourney, attempt: nextAttempt });
  });
  useEffect(() => { receiveAuthority(initialJourney, initialAttempt); }, [initialJourney, initialAttempt]);
  function changeJourney(next: UserJourney) {
    if (!ownsAuthority()) return;
    const departing = activeRef.current?.read();
    const current = departing ?? confirmed.current;
    if (next.version < current.journey.version) return;
    let nextAttempt = confirmed.current.attempt;
    if (current.attempt && (current.attempt.phase !== next.phase || current.attempt.levelId !== next.currentLevel)) {
      if (departing) archiveDraft(departing.draft);
      setMessageDraft(departing?.message ?? "");
      nextAttempt = null;
    }
    publish({ journey: next, attempt: nextAttempt });
  }
  function setAttempt(next: AttemptView | null) {
    if (!ownsAuthority()) return;
    const departing = activeRef.current?.read();
    if (departing && departing.attempt?.id !== next?.id) {
      archiveDraft(departing.draft);
      setMessageDraft(departing.message);
    }
    publish({ journey: departing?.journey ?? readAuthority().journey, attempt: next });
  }
  return { activeRef, attempt, journey, drafts, messageDraft, setAttempt, changeJourney, preserveDraft };
}
