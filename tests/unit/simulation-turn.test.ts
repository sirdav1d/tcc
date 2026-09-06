import { describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import {
  prepareSimulationTurn,
  runSimulationTurn,
  type SimulationTurnDependencies,
} from "@/lib/simulation/run-turn";
import { buildSdrActor } from "./support/actors";
import { buildJourney, buildSimulationEvaluation } from "./support/simulation";
import { AiUsageError } from "@/lib/ai/usage-error";

const sessionId = "11111111-1111-4111-8111-111111111111";
const actor = buildSdrActor();

describe("simulation turn", () => {
  it("does not commit progress or patience when AI admission is denied", async () => {
    const dependencies = createDependencies({ simulateLeadResponse: vi.fn().mockRejectedValue(new AiUsageError("ai-limit-reached")) });
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);
    if (prepared.kind !== "ready") throw new Error("Expected prepared input");
    await expect(runSimulationTurn(prepared, dependencies)).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(dependencies.commitSimulationOutcome).not.toHaveBeenCalled();
  });
  it("commits a deterministic outcome with session telemetry but no numerical AI usage", async () => {
    const dependencies = createDependencies();
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    expect(prepared.kind).toBe("ready");
    expect(dependencies.getOrCreateUserJourney).toHaveBeenCalledWith(actor);
    expect(dependencies.getTenantConfig).toHaveBeenCalledWith(actor);
    expect(dependencies.hasRecordedAiUsageForSession).toHaveBeenCalledWith(actor, sessionId);

    if (prepared.kind !== "ready") return;

    const result = await runSimulationTurn(prepared, dependencies);

    expect(result.kind).toBe("committed");
    if (result.kind !== "committed") return;
    expect(result.evaluation.modelUsed).toBe("deterministic-fallback");
    expect(result.telemetry.length).toBeGreaterThan(0);
    expect(dependencies.commitSimulationOutcome).toHaveBeenCalledTimes(1);
    expect(dependencies.commitSimulationOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId,
        journey: expect.objectContaining({ currentLevel: 1 }),
        session: expect.objectContaining({ status: "active" }),
        usage: expect.objectContaining({
          provider: "accounting-marker",
          prompt_tokens: 0,
          completion_tokens: 0,
          estimated_cost_usd: 0,
        }),
        telemetry: expect.any(Array),
      })
    );
  });

  it("returns a terminal persistence failure without producing a successful outcome", async () => {
    const dependencies = createDependencies({
      commitSimulationOutcome: vi.fn().mockResolvedValue({
        mode: "failed",
        error: "Falha no commit atômico.",
      }),
    });
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    if (prepared.kind !== "ready") throw new Error("Preparação deveria estar pronta.");

    const result = await runSimulationTurn(prepared, dependencies);

    expect(result).toEqual({ kind: "error", error: "Falha no commit atômico." });
    expect(dependencies.commitSimulationOutcome).toHaveBeenCalledTimes(1);
  });

  it("stops active generation and skips persistence when its abort signal fires", async () => {
    const controller = new AbortController();
    const abortError = new DOMException("aborted", "AbortError");
    const dependencies = createDependencies({
      simulateLeadResponse: vi.fn(async (_input, options) => {
        if (!options.abortSignal) return buildSimulationEvaluation();
        await new Promise<void>((_resolve, reject) => {
          options.abortSignal?.addEventListener("abort", () => reject(abortError), { once: true });
        });
        return buildSimulationEvaluation();
      }),
    });
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    if (prepared.kind !== "ready") throw new Error("Preparação deveria estar pronta.");

    const result = runSimulationTurn(prepared, dependencies, undefined, controller.signal);
    controller.abort();

    await expect(result).rejects.toBe(abortError);
    expect(dependencies.simulateLeadResponse).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ abortSignal: controller.signal })
    );
    expect(dependencies.commitSimulationOutcome).not.toHaveBeenCalled();
  });

  it("rejects a level above persisted progress before opening a simulation session", async () => {
    const dependencies = createDependencies({
      getOrCreateUserJourney: vi.fn().mockResolvedValue(
        buildJourney({ currentLevel: 1, phase: "simulation" }, actor.user.id)
      ),
    });

    const result = await prepareSimulationTurn(
      { actor, input: { ...turnInput(), levelId: 5 } },
      dependencies
    );

    expect(result).toMatchObject({ kind: "http-error", status: 409 });
    expect(dependencies.ensureSimulationSession).not.toHaveBeenCalled();
  });

  it("enforces idempotency before opening an already processed session", async () => {
    const dependencies = createDependencies({
      hasRecordedAiUsageForSession: vi.fn().mockResolvedValue(true),
    });

    const result = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    expect(result).toMatchObject({ kind: "http-error", status: 409 });
    expect(dependencies.ensureSimulationSession).not.toHaveBeenCalled();
  });

  it("uses initial patience and the generated seed when optional turn state is absent", async () => {
    const dependencies = createDependencies();
    const input = { ...turnInput(), currentPatience: undefined, crmState: undefined };

    const result = await prepareSimulationTurn({ actor, input }, dependencies);

    expect(result).toMatchObject({ kind: "ready", currentPatience: 70 });
    expect(dependencies.ensureSimulationSession).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        currentPatience: 70,
        crmState: undefined,
        attemptSeed: expect.stringMatching(/^L1-simulation-/),
        personaContext: expect.objectContaining({ attemptSeed: expect.any(String) }),
      })
    );
  });

  it("returns a terminal preparation error when session persistence fails", async () => {
    const dependencies = createDependencies({
      ensureSimulationSession: vi.fn().mockResolvedValue({
        mode: "failed",
        error: "session insert denied",
      }),
    });

    const result = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    expect(result).toEqual({ kind: "http-error", status: 500, error: "session insert denied" });
    expect(dependencies.simulateLeadResponse).not.toHaveBeenCalled();
  });

  it("does not start generation when the request is already aborted", async () => {
    const controller = new AbortController();
    controller.abort(new DOMException("request aborted", "AbortError"));
    const dependencies = createDependencies();
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    if (prepared.kind !== "ready") throw new Error("Preparação deveria estar pronta.");

    await expect(
      runSimulationTurn(prepared, dependencies, undefined, controller.signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(dependencies.simulateLeadResponse).not.toHaveBeenCalled();
    expect(dependencies.commitSimulationOutcome).not.toHaveBeenCalled();
  });

  it("creates an AbortError when a pre-aborted turn has no explicit reason", async () => {
    const dependencies = createDependencies();
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);
    const signal = { aborted: true, reason: undefined } as AbortSignal;

    if (prepared.kind !== "ready") throw new Error("Preparação deveria estar pronta.");

    await expect(
      runSimulationTurn(prepared, dependencies, undefined, signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(dependencies.simulateLeadResponse).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "game over with provider fallback and zeroed optional usage",
      evaluation: buildSimulationEvaluation({
        gameOver: true,
        levelCompleted: false,
        currentPatience: 0,
        patienceDelta: -35,
        modelUsed: undefined,
        promptTokens: undefined,
        completionTokens: undefined,
        estimatedCostUsd: undefined,
      }),
      primaryModel: "deterministic-fallback",
      status: "game_over",
      usage: {
        provider: "groq",
        model: "deterministic-fallback",
        prompt_tokens: 0,
        completion_tokens: 0,
        estimated_cost_usd: 0,
      },
    },
    {
      name: "completed level with an explicit provider/model and usage",
      evaluation: buildSimulationEvaluation({
        gameOver: false,
        levelCompleted: true,
        modelUsed: "openrouter/openai/gpt-oss-20b:free",
        promptTokens: 12,
        completionTokens: 4,
        estimatedCostUsd: 0,
      }),
      primaryModel: "groq/unused",
      status: "completed",
      usage: {
        provider: "openrouter",
        model: "openai/gpt-oss-20b:free",
        prompt_tokens: 12,
        completion_tokens: 4,
        estimated_cost_usd: 0,
      },
    },
  ])("commits $name", async ({ evaluation, primaryModel, status, usage }) => {
    const dependencies = createDependencies({
      simulateLeadResponse: vi.fn().mockResolvedValue(evaluation),
      getPrimaryAiModelName: vi.fn(() => primaryModel),
    });
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    if (prepared.kind !== "ready") throw new Error("Preparação deveria estar pronta.");
    const result = await runSimulationTurn(prepared, dependencies);

    expect(result.kind).toBe("committed");
    expect(dependencies.commitSimulationOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        session: expect.objectContaining({ status, completedAt: expect.any(String) }),
        usage: expect.objectContaining(usage),
      })
    );
  });
});

function turnInput() {
  return {
    message: "Qual impacto essa dor causa hoje no processo e no orçamento?",
    levelId: 1 as const,
    phase: "simulation" as const,
    sessionId,
    currentPatience: 70,
    crmState: {},
  };
}

function createDependencies(
  overrides: Partial<SimulationTurnDependencies> = {}
): SimulationTurnDependencies {
  const journey = buildJourney({ currentLevel: 1, phase: "simulation" }, actor.user.id);
  const evaluation = buildSimulationEvaluation();

  return {
    getOrCreateUserJourney: vi.fn().mockResolvedValue(journey),
    getTenantConfig: vi.fn().mockResolvedValue(demoTenantConfig),
    hasRecordedAiUsageForSession: vi.fn().mockResolvedValue(false),
    ensureSimulationSession: vi.fn().mockResolvedValue({ mode: "persisted" }),
    simulateLeadResponse: vi.fn().mockResolvedValue(evaluation),
    commitSimulationOutcome: vi.fn().mockResolvedValue({ mode: "persisted" }),
    getPrimaryAiModelName: vi.fn(() => "groq/llama"),
    now: vi.fn(() => 120),
    ...overrides,
  };
}
