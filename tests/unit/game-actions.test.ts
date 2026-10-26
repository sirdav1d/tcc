import { afterEach, describe, expect, it, vi } from "vitest";
import { completeLevelZeroJourney } from "@/helpers/game/pedagogy";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildAdminActor, buildSdrActor } from "./support/actors";
import { buildJourney } from "./support/simulation";
import { levelZeroEvidence } from "./support/level-zero";
const sessionId = "550e8400-e29b-41d4-a716-446655440000";
afterEach(() => resetActionTestModules(["@/lib/supabase/read-store", "@/lib/supabase/mutation-store", "@/lib/supabase/journey-store"]));
function setup(options: { admin?: boolean; completed?: boolean; conflict?: boolean } = {}) {
  const actor = options.admin ? buildAdminActor() : buildSdrActor();
  mockActionGuard(actor, "action failed");
  const current = buildJourney({ version: 3, ...(options.completed ? { currentLevel: 2, completedLevels: [0] } : {}) }, actor.user.id);
  const resultJourney = { ...completeLevelZeroJourney(current), version: 4 };
  const result = options.conflict ? { ok: false, code: "state-conflict", journey: { ...current, version: 7 } } : { ok: true, alreadyCompleted: !!options.completed, journey: resultJourney };
  vi.doMock("@/lib/supabase/read-store", () => ({ getOrCreateUserJourney: vi.fn().mockResolvedValue(current) }));
  const completeLevelZeroV2 = vi.fn().mockResolvedValue(result);
  vi.doMock("@/lib/supabase/journey-store", () => ({ completeLevelZeroV2, transitionJourney: vi.fn().mockResolvedValue(result) }));
  // Old writers must not be used by the versioned action.
  vi.doMock("@/lib/supabase/mutation-store", () => ({ completeLevelZero: vi.fn().mockResolvedValue({ mode: "persisted" }), saveUserJourney: vi.fn().mockResolvedValue({ mode: "persisted" }) }));
  vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));
  return { current, resultJourney, completeLevelZeroV2 };
}
describe("versioned game actions", () => {
  it("returns the database N0 result, including its advanced version", async () => {
    const { resultJourney } = setup();
    const { completeLevelZeroAction } = await import("@/actions/game");
    expect(await completeLevelZeroAction({ action: "complete-level-zero", sessionId, ...levelZeroEvidence })).toMatchObject({ ok: true, journey: resultJourney });
  });
  it("records Level 0 telemetry without any lead patience state", async () => {
    const { completeLevelZeroV2 } = setup();
    const { completeLevelZeroAction } = await import("@/actions/game");
    await completeLevelZeroAction({ action: "complete-level-zero", sessionId, ...levelZeroEvidence });
    const { telemetry } = completeLevelZeroV2.mock.calls[0][1] as { telemetry: Array<{ verb: { id: string }; result?: { extensions?: Record<string, unknown> } }> };
    const completion = telemetry.find((statement) => statement.verb.id === "completed-level-zero");
    expect(completion?.result?.extensions).toMatchObject({ matchTotal: expect.any(Number), crmPracticed: true });
    expect(completion?.result?.extensions).not.toHaveProperty("initialPatience");
  });
  it("returns a recoverable N0 version conflict instead of speculative progress", async () => {
    setup({ conflict: true });
    const { completeLevelZeroAction } = await import("@/actions/game");
    expect(await completeLevelZeroAction({ action: "complete-level-zero", sessionId, ...levelZeroEvidence })).toMatchObject({ ok: false, code: "state-conflict", journey: { version: 7 } });
  });
  it("preserves advanced journeys when foundations are reviewed", async () => {
    setup({ completed: true });
    const { completeLevelZeroAction } = await import("@/actions/game");
    expect(await completeLevelZeroAction({ action: "complete-level-zero", sessionId, ...levelZeroEvidence })).toMatchObject({ ok: true, alreadyCompleted: true, journey: { currentLevel: 2 } });
  });
  it("rejects forged answers and client scores", async () => {
    setup();
    const { completeLevelZeroAction } = await import("@/actions/game");
    expect((await completeLevelZeroAction({ action: "complete-level-zero", sessionId, ...levelZeroEvidence, answers: { ...levelZeroEvidence.answers, budget: "authority" } })).ok).toBe(false);
  });
  it.each([
    { reviewedDiscCards: ["disc-d", "disc-d", "disc-i", "disc-s"] },
    { reviewedMethodologyCards: ["budget", "authority", "need", "unknown"] },
    { leadDraft: { ...levelZeroEvidence.leadDraft, budget: " " } },
    { answers: { ...levelZeroEvidence.answers, disc: "pressure" } },
    { answers: { ...levelZeroEvidence.answers, handoff: "qualified" } },
  ])("refuses incomplete learning evidence: %j", async (evidence) => {
    setup();
    const { completeLevelZeroAction } = await import("@/actions/game");
    expect((await completeLevelZeroAction({ action: "complete-level-zero", sessionId, ...levelZeroEvidence, ...evidence })).ok).toBe(false);
  });
  it("does not allow an SDR to declare administrative override", async () => {
    setup();
    const { setPhaseAction } = await import("@/actions/game");
    expect((await setPhaseAction({ action: "set-phase", levelId: 1, phase: "simulation", expectedJourneyVersion: 3, adminOverride: true })).ok).toBe(false);
  });
  it("returns the current authorized journey on phase CAS conflict", async () => {
    setup({ admin: true, conflict: true });
    const { setPhaseAction } = await import("@/actions/game");
    expect(await setPhaseAction({ action: "set-phase", levelId: 1, phase: "briefing", expectedJourneyVersion: 3, adminOverride: true })).toMatchObject({ ok: false, code: "state-conflict", journey: { version: 7 } });
  });
  it("rejects extra pedagogical state in phase requests", async () => {
    setup();
    const { setPhaseAction } = await import("@/actions/game");
    expect((await setPhaseAction({ action: "set-phase", levelId: 1, phase: "boss", expectedJourneyVersion: 3, activeElapsedMs: 0 })).ok).toBe(false);
  });
});
