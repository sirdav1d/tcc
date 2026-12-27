import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useWorkspaceAuthority } from "@/hooks/use-workspace-authority";
import { loadAcademicExport } from "@/lib/supabase/academic-export-store";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { buildAdminActor } from "./support/actors";
import { buildAttempt } from "./support/attempt";
import { buildJourney, buildLevelCase } from "./support/simulation";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import type { AssessmentEvidence } from "@/types/pedagogy";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
beforeEach(() => rpc.mockReset());
const actor = buildAdminActor();

it("archives edits made after the departure flush before a confirmed phase change", () => {
  const journey = buildJourney({ currentLevel: 5, phase: "simulation", version: 1 });
  const attempt = buildAttempt();
  const draft = { sessionId: attempt.id, fields: { notes: "Editado enquanto a transição aguardava o servidor" } };
  const { result } = renderHook(() => useWorkspaceAuthority(journey, attempt));
  result.current.activeRef.current = {
    read: () => ({ journey, attempt, draft }),
    hydrate: () => true,
    prepareDeparture: async () => {},
    isBusy: () => false,
  };
  act(() => result.current.changeJourney({ ...journey, version: 2, phase: "boss" }));
  expect(result.current.attempt).toBeNull();
  expect(result.current.drafts).toEqual([draft]);
});

function exportWithFailedCleanup(invalidPage = false) {
  rpc.mockImplementation(async (name: string) => {
    if (name === "create_academic_export_snapshot") return { error: null, data: {
      exportId: "snapshot", snapshotAt: "2026-09-07T00:00:00Z", schemaVersion: "academic-v2",
      totals: { telemetry: 0, aiUsage: 0, sessions: 0, journeys: 0, rows: 0, tokens: 0 },
    } };
    if (name === "read_academic_export_page") return { error: null, data: { items: [], nextCursor: invalidPage ? 1 : null } };
    return { error: { message: "cleanup offline" }, data: null };
  });
}

it("delivers a complete verified export when staging cleanup is temporarily unavailable", async () => {
  exportWithFailedCleanup();
  await expect(loadAcademicExport(actor)).resolves.toMatchObject({ totals: { rows: 0 }, telemetry: [] });
  expect(rpc.mock.calls.at(-1)?.[0]).toBe("release_academic_export_snapshot");
});

it("keeps the pagination failure when staging cleanup fails too", async () => {
  exportWithFailedCleanup(true);
  await expect(loadAcademicExport(actor)).rejects.toThrow("Invalid academic export cursor");
});

it("cancels the uninvoked reservation when the selected model differs from admission", async () => {
  rpc.mockResolvedValue({ error: null, data: true });
  const invoke = vi.fn();
  await expect(runGuardedAiAttempt({
    actor, model: "selected-model", activity: "simulation", sessionId: "session",
    preadmitted: { turnId: "turn", attemptId: "reserved-attempt", model: "reserved-model" },
  }, invoke)).rejects.toMatchObject({ code: "ai-usage-unavailable" });
  expect(invoke).not.toHaveBeenCalled();
  expect(rpc).toHaveBeenCalledWith("cancel_uninvoked_ai_attempt", expect.objectContaining({
    p_attempt_id: "reserved-attempt", p_tenant_id: actor.tenant.id, p_user_id: actor.user.id,
  }));
});

it("ignores evidence recorded under a superseded rule version", () => {
  const input = buildLevelCase(1, "simulation");
  const current = { levelId: input.levelId, scenario: input.scenario!, sourceTurnId: "current-turn", previousEvidence: [],
    intents: { asked: [], decision: "none" as const, reason: "none" as const, respectful: true } };
  const baseline = evaluateLevelEvidence(current);
  const withSupersededEvidence = evaluateLevelEvidence({ ...current, previousEvidence: [{
    id: "old", sourceTurnId: "old-turn", criterionId: "n1.segment-confirmed", kind: "observed",
    factIds: [], ruleVersion: "superseded-version" as AssessmentEvidence["ruleVersion"],
  }] });
  expect(withSupersededEvidence).toEqual(baseline);
});
