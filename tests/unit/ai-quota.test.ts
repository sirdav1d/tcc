import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { minutesAgo, openAttemptQuery } from "./support/abandoned-attempt";
import { NoObjectGeneratedError, type LanguageModelUsage } from "ai";

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc, from }) }));
const actor = buildAdminActor();
const options = { actor, model: "groq/unknown", activity: "tenant-configuration" as const };
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: { admitted: true }, error: null });
});

describe("monthly AI admission", () => {
  it("accounts real usage attached to rejected structured output before propagating the schema error", async () => {
    const error = new NoObjectGeneratedError({ response: { id: "provider-response", timestamp: new Date(), modelId: "test" },
      usage: { inputTokens: 30, outputTokens: 20, totalTokens: 50 } as LanguageModelUsage, finishReason: "stop" });
    await expect(runGuardedAiAttempt(options, async () => { throw error; })).rejects.toBe(error);
    expect(rpc.mock.calls[1]).toEqual(["settle_ai_attempt", expect.objectContaining({ p_prompt_tokens: 30, p_completion_tokens: 20 })]);
  });
  it("does not invoke the provider when admission is denied", async () => {
    rpc.mockResolvedValueOnce({ data: { admitted: false, code: "ai-limit-reached", limit: 0, used: 200, renewsAt: "2026-10-01T03:00:00Z" }, error: null });
    const invoke = vi.fn();
    await expect(runGuardedAiAttempt(options, invoke)).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(invoke).not.toHaveBeenCalled();
  });
  it.each([[5, true], [0, false]] as const)("with a call open since its deadline %i minutes ago, releases it and goes on: %s", async (minutes, released) => {
    const pending = { data: { admitted: false, code: "ai-usage-pending", limit: null, used: 0, renewsAt: "2026-10-01T03:00:00Z" }, error: null };
    from.mockReturnValue(openAttemptQuery({ id: "dead-attempt", related_session_id: null, expires_at: minutesAgo(minutes) }));
    rpc.mockResolvedValueOnce(pending);
    const invoke = vi.fn(async () => ({ value: "answer", usage: { inputTokens: 1, outputTokens: 2 } }));
    const run = runGuardedAiAttempt(options, invoke);
    if (!released) {
      await expect(run).rejects.toMatchObject({ code: "ai-usage-pending" });
      expect(invoke).not.toHaveBeenCalled();
      return;
    }
    expect((await run).value).toBe("answer");
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "cancel_uninvoked_ai_attempt", "admit_ai_attempt", "settle_ai_attempt"]);
    expect(rpc.mock.calls[1][1].p_attempt_id).toBe("dead-attempt");
  });
  it("fails closed when admission cannot be read", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "offline" }, data: null });
    const invoke = vi.fn();
    await expect(runGuardedAiAttempt(options, invoke)).rejects.toMatchObject({ code: "ai-usage-unavailable" });
    expect(invoke).not.toHaveBeenCalled();
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "cancel_uninvoked_ai_attempt"]);
    expect(rpc.mock.calls[1][1].p_attempt_id).toBe(rpc.mock.calls[0][1].p_attempt_id);
  });
  it("cancels the exact reservation when admission commits but its response is lost", async () => {
    rpc.mockRejectedValueOnce(new Error("response lost"))
      .mockResolvedValueOnce({ data: null, error: null });
    const invoke = vi.fn();

    await expect(runGuardedAiAttempt(options, invoke)).rejects.toMatchObject({ code: "ai-usage-unavailable" });

    expect(invoke).not.toHaveBeenCalled();
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "cancel_uninvoked_ai_attempt"]);
    expect(rpc.mock.calls[1][1].p_attempt_id).toBe(rpc.mock.calls[0][1].p_attempt_id);
    expect(rpc.mock.calls.some(([name]) => name === "settle_ai_attempt")).toBe(false);
  });
  it("returns a controlled pending-usage failure when admission cleanup cannot be confirmed", async () => {
    rpc.mockRejectedValueOnce(new Error("response lost"))
      .mockRejectedValueOnce(new Error("cleanup response lost"));
    const invoke = vi.fn();

    await expect(runGuardedAiAttempt(options, invoke)).rejects.toMatchObject({ code: "ai-usage-pending" });

    expect(invoke).not.toHaveBeenCalled();
  });
  it("does not attempt cleanup when actor validation rejects admission before any RPC", async () => {
    const invoke = vi.fn();

    await expect(runGuardedAiAttempt({ ...options, actor: { ...actor, demoMode: true } }, invoke))
      .rejects.toMatchObject({ code: "ai-usage-unavailable" });

    expect(rpc).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
  it("settles actual tokens before returning generated content and preserves unknown cost", async () => {
    const result = await runGuardedAiAttempt(options, async () => ({ value: "answer", usage: { inputTokens: 120, outputTokens: 80 } }));
    expect(result.value).toBe("answer");
    expect(rpc.mock.calls[1]).toEqual(["settle_ai_attempt", expect.objectContaining({ p_prompt_tokens: 120, p_completion_tokens: 80, p_estimated_cost_usd: null })]);
  });
  it("retries settlement with the same identifier without repeating provider work", async () => {
    rpc.mockResolvedValueOnce({ data: { admitted: true }, error: null })
      .mockResolvedValueOnce({ error: { message: "network" } }).mockResolvedValueOnce({ data: true, error: null });
    const invoke = vi.fn(async () => ({ value: "answer", usage: { inputTokens: 1, outputTokens: 2 } }));
    await runGuardedAiAttempt(options, invoke);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[1][1].p_attempt_id).toBe(rpc.mock.calls[2][1].p_attempt_id);
  });
  it("leaves unavailable usage pending instead of settling invented zeros", async () => {
    await expect(runGuardedAiAttempt(options, async () => ({ value: "answer", usage: undefined }))).rejects.toMatchObject({ code: "ai-usage-pending" });
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "mark_ai_attempt_uncertain"]);
  });
  it("settles a provider failure that reported no usage as zero tokens and propagates it for fallback", async () => {
    const error = new Error("Service temporarily overloaded");
    await expect(runGuardedAiAttempt(options, async () => { throw error; })).rejects.toBe(error);
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "settle_ai_attempt"]);
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_prompt_tokens: 0, p_completion_tokens: 0 });
  });
  it("does not return content or allow fallback when settlement failed", async () => {
    rpc.mockImplementation(async (name: string) => name === "settle_ai_attempt" ? { error: { message: "offline" } } : { data: { admitted: true }, error: null });
    await expect(runGuardedAiAttempt(options, async () => ({ value: "answer", usage: { inputTokens: 1, outputTokens: 2 } }))).rejects.toMatchObject({ code: "ai-usage-pending" });
    expect(rpc.mock.calls.filter(([name]) => name === "settle_ai_attempt")).toHaveLength(2);
  });
  it("cancels admission without a usage row when aborted before provider invocation", async () => {
    const controller = new AbortController();
    rpc.mockImplementationOnce(async () => { controller.abort(); return { data: { admitted: true }, error: null }; });
    const invoke = vi.fn();
    await expect(runGuardedAiAttempt({ ...options, abortSignal: controller.signal }, invoke)).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "cancel_uninvoked_ai_attempt"]);
  });
  it("bounds an aborted provider and settles a late actual result with the original ID", async () => {
    const controller = new AbortController();
    let complete!: (result: { value: string; usage: { inputTokens: number; outputTokens: number } }) => void;
    let entered!: () => void;
    const invoked = new Promise<void>((resolve) => { entered = resolve; });
    const running = runGuardedAiAttempt({ ...options, abortSignal: controller.signal }, () => {
      entered();
      return new Promise<{ value: string; usage: { inputTokens: number; outputTokens: number } }>((resolve) => { complete = resolve; });
    });
    await invoked;
    controller.abort();
    await expect(running).rejects.toMatchObject({ code: "ai-usage-pending" });
    complete({ value: "late", usage: { inputTokens: 11, outputTokens: 7 } });
    await vi.waitFor(() => expect(rpc.mock.calls.some(([name]) => name === "settle_ai_attempt")).toBe(true));
    const admittedId = rpc.mock.calls[0][1].p_attempt_id;
    const settled = rpc.mock.calls.find(([name]) => name === "settle_ai_attempt")!;
    expect(settled[1]).toMatchObject({ p_attempt_id: admittedId, p_prompt_tokens: 11, p_completion_tokens: 7 });
  });
  it.each([{ admitted: "true" }, { admitted: false }, null])("does not treat malformed admission as permission", async (data) => {
    rpc.mockResolvedValueOnce({ data, error: null });
    const invoke = vi.fn();
    await expect(runGuardedAiAttempt(options, invoke)).rejects.toMatchObject({ code: "ai-usage-unavailable" });
    expect(invoke).not.toHaveBeenCalled();
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["admit_ai_attempt", "cancel_uninvoked_ai_attempt"]);
  });
});

it("uses the preadmitted arena attempt exactly once without a second quota admission", async () => {
  const preadmitted={attemptId:crypto.randomUUID(),turnId:crypto.randomUUID(),model:options.model};
  const result=await runGuardedAiAttempt({...options,preadmitted},async()=>({value:"reply",usage:{inputTokens:11,outputTokens:3},ttfbMs:9}));
  expect(result.usage.attemptId).toBe(preadmitted.attemptId);
  expect(rpc.mock.calls.map(([name])=>name)).toEqual(["settle_ai_attempt"]);
  expect(rpc.mock.calls[0][1]).toMatchObject({p_attempt_id:preadmitted.attemptId,p_ttfb_ms:9});
});
