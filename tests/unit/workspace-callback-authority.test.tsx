import { useEffect, useImperativeHandle, type Ref } from "react";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useWorkspaceAuthority } from "@/hooks/use-workspace-authority";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { useJourneyTransition } from "@/hooks/use-journey-transition";
import type { WorkspaceAuthority, WorkspaceAuthorityHandle } from "@/types/simulation-ui";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";

const mocks = vi.hoisted(() => ({ sync: vi.fn(), phase: vi.fn() }));
vi.mock("@/actions/simulation", () => ({ syncSimulationClockAction: mocks.sync, restartSimulationAttemptAction: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: mocks.phase }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: vi.fn() }));
let workspace: ReturnType<typeof useWorkspaceAuthority>;
let active: ReturnType<typeof useSimulationController>;
let transition: ReturnType<typeof useJourneyTransition>;
const initialJourney = buildJourney({ currentLevel: 4, phase: "simulation", version: 1, bossFightsUnlocked: { ...buildJourney().bossFightsUnlocked, 4: true } });
const attemptA = buildAttempt();
const attemptB = buildAttempt({ id: "33333333-3333-4333-8333-333333333333" });
beforeEach(() => vi.clearAllMocks());

function Arena({ ref, owner }: { ref: Ref<WorkspaceAuthorityHandle>; owner: ReturnType<typeof useWorkspaceAuthority> }) {
  const controller = useSimulationController(owner.journey, owner.attempt!, owner.preserveDraft, owner.changeJourney);
  const phaseTransition = useJourneyTransition(controller.session.journey, owner.changeJourney);
  useEffect(() => { active = controller; transition = phaseTransition; });
  useImperativeHandle(ref, () => ({
    read: () => ({ journey: controller.session.journey, attempt: controller.session.attempt, draft: controller.crm.getDraft(), message: controller.session.input }),
    hydrate: controller.receiveAuthority,
    prepareDeparture: controller.prepareDeparture,
    isBusy: () => controller.pending,
  }));
  return null;
}
function Harness({ journey, attempt }: WorkspaceAuthority) {
  const authority = useWorkspaceAuthority(journey, attempt);
  const { attempt: ownedAttempt, activeRef } = authority;
  useEffect(() => { workspace = authority; });
  return ownedAttempt ? <Arena key={ownedAttempt.id} ref={activeRef} owner={authority} /> : null;
}

it.each(["sync-old", "sync-new", "transition"])("ignores %s from replaced arena while preserving B authority and drafts", async (mode) => {
  let finish!: (value: unknown) => void;
  const action = mode === "transition" ? mocks.phase : mocks.sync;
  action.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<Harness journey={initialJourney} attempt={attemptA} />);
  const obsolete = active;
  act(() => obsolete.crm.updateField("notes", "Arquivo original de A"));
  let pending: Promise<void> | undefined;
  await act(async () => {
    if (mode === "transition") transition.change("boss");
    else pending = obsolete.synchronize();
  });
  await waitFor(() => expect(action).toHaveBeenCalledOnce());
  view.rerender(<Harness journey={{ ...initialJourney, version: 2 }} attempt={attemptB} />);
  act(() => {
    active.crm.updateField("notes", "CRM válido de B");
    active.session.setInput("Mensagem válida de B");
    obsolete.crm.updateField("notes", "Resposta obsoleta de A");
  });
  const archives = workspace.drafts;
  await act(async () => {
    finish({ ok: true, journey: { ...initialJourney, version: mode === "sync-old" ? 1 : 3, phase: "boss" }, attempt: buildAttempt({ status: "completed" }) });
    await pending;
  });
  expect(workspace.journey.version).toBe(2);
  expect(workspace.attempt?.id).toBe(attemptB.id);
  expect(active.session.input).toBe("Mensagem válida de B");
  expect(active.crm.crm.notes).toBe("CRM válido de B");
  expect(workspace.drafts).toEqual(archives);
});

it("rejects callbacks from a replaced start screen even if they carry a higher journey version", () => {
  const { result, rerender } = renderHook(({ journey, attempt }: WorkspaceAuthority) => useWorkspaceAuthority(journey, attempt),
    { initialProps: { journey: initialJourney, attempt: null } as WorkspaceAuthority });
  const old = result.current;
  rerender({ journey: { ...initialJourney, version: 2 }, attempt: attemptB });
  act(() => {
    old.setAttempt(attemptA);
    old.changeJourney({ ...initialJourney, version: 3 });
    old.preserveDraft({ sessionId: attemptA.id, fields: { notes: "Tardio" } });
  });
  expect(result.current.attempt?.id).toBe(attemptB.id);
  expect(result.current.journey.version).toBe(2);
  expect(result.current.drafts).toEqual([]);
});

it("allows the current owner to advance while rejecting an older journey and retaining drafts", () => {
  const currentJourney = { ...initialJourney, version: 2 };
  const { result } = renderHook(() => useWorkspaceAuthority(currentJourney, attemptB));
  act(() => result.current.preserveDraft({ sessionId: attemptB.id, fields: { notes: "Confirmado por B" } }));
  act(() => result.current.changeJourney(initialJourney));
  expect(result.current.journey.version).toBe(2);
  act(() => result.current.changeJourney({ ...initialJourney, version: 3, phase: "boss" }));
  expect(result.current.journey.version).toBe(3);
  expect(result.current.attempt).toBeNull();
  expect(result.current.drafts).toEqual([{ sessionId: attemptB.id, fields: { notes: "Confirmado por B" } }]);
});
