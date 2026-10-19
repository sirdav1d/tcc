import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";

const { from, insert } = vi.hoisted(() => ({ from: vi.fn(), insert: vi.fn() }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ from }) }));
beforeEach(() => { vi.clearAllMocks(); from.mockReturnValue({ insert }); insert.mockResolvedValue({ error: null }); });

describe("standalone learning AI usage", () => {
  it("records configuration usage without labelling it as student level-zero practice", async () => {
    const { recordTenantConfigUsage } = await import("@/lib/supabase/ai-usage");
    await recordTenantConfigUsage(buildAdminActor(), [{ attemptId: "attempt-one", model: "openrouter/test", promptTokens: 20, completionTokens: 30, durationMs: 100, estimatedCostUsd: 0 }]);
    const statement = insert.mock.calls[0][0][0].xapi_statement;
    expect(statement.context.extensions.levelId).toBeUndefined();
    expect(statement.context.extensions.phase).toBeUndefined();
    expect(statement.result.extensions.activityType).toBe("tenant-configuration");
    expect(from.mock.calls).toEqual([["telemetry_xapi"]]);
  });
  it("records ownership, tokens and latency without linking or changing an arena session", async () => {
    const { recordLevelZeroExampleUsage } = await import("@/lib/supabase/ai-usage");
    const actor = buildAdminActor();
    await recordLevelZeroExampleUsage(actor, [{ attemptId: "attempt-two", model: "groq/test", promptTokens: 120, completionTokens: 80, durationMs: 1500, estimatedCostUsd: 0.02 }]);
    expect(from.mock.calls).toEqual([["telemetry_xapi"]]);
    expect(insert.mock.calls[0][0]).toEqual([expect.objectContaining({
      tenant_id: actor.tenant.id, user_id: actor.user.id, session_id: null,
    })]);
    expect(insert.mock.calls[0][0][0].xapi_statement.result.extensions).toMatchObject({ modelLatencyMs: 1500, totalTokens: 200, activityType: "level-zero-examples" });
    expect(insert.mock.calls[0][0][0].xapi_statement.context.extensions.sessionId).toBeUndefined();
  });

  it("does not write anything without a provider attempt", async () => {
    const { recordLevelZeroExampleUsage } = await import("@/lib/supabase/ai-usage");
    await recordLevelZeroExampleUsage(buildAdminActor(), []);
    expect(from).not.toHaveBeenCalled();
  });

  it("surfaces failed usage persistence", async () => {
    insert.mockResolvedValueOnce({ error: { message: "denied" } });
    const { recordLevelZeroExampleUsage } = await import("@/lib/supabase/ai-usage");
    await expect(recordLevelZeroExampleUsage(buildAdminActor(), [{ attemptId: "attempt-three", model: "groq/test", promptTokens: 1, completionTokens: 2, durationMs: 3, estimatedCostUsd: 0 }])).rejects.toThrow();
  });
});
