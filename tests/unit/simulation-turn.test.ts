import { describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import {
  prepareSimulationTurn,
  runSimulationTurn,
  type SimulationTurnDependencies,
} from "@/lib/simulation/run-turn";
import { buildSdrActor } from "./support/actors";
import { buildJourney, buildSimulationEvaluation } from "./support/simulation";

const sessionId = "11111111-1111-4111-8111-111111111111";
const actor = buildSdrActor();

describe("simulation turn", () => {
  it("prepares independent reads together and commits every outcome in one RPC", async () => {
    const dependencies = createDependencies();
    const prepared = await prepareSimulationTurn({ actor, input: turnInput() }, dependencies);

    expect(prepared.kind).toBe("ready");
    expect(dependencies.getOrCreateUserJourney).toHaveBeenCalledWith(actor);
    expect(dependencies.getTenantConfig).toHaveBeenCalledWith(actor);
    expect(dependencies.hasRecordedAiUsageForSession).toHaveBeenCalledWith(actor, sessionId);

    if (prepared.kind !== "ready") return;

    const result = await runSimulationTurn(prepared, dependencies);

    expect(result.kind).toBe("committed");
    expect(dependencies.commitSimulationOutcome).toHaveBeenCalledTimes(1);
    expect(dependencies.commitSimulationOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId,
        journey: expect.objectContaining({ currentLevel: 1 }),
        session: expect.objectContaining({ status: "active" }),
        usage: expect.objectContaining({ model: "deterministic-fallback" }),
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
