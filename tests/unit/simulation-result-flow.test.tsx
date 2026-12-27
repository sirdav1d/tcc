import type { CompanyContextSummary } from "@/types/domain";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { buildAttempt, buildTurnResult } from "./support/attempt";
import { buildJourney } from "./support/simulation";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [] };

const { start, restart } = vi.hoisted(() => ({ start: vi.fn(), restart: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/actions/simulation", () => ({ startSimulationAttemptAction: start, restartSimulationAttemptAction: restart, syncSimulationClockAction: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: vi.fn() }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => vi.unstubAllGlobals());

describe("continuation after terminal results", () => {
  it("returns to the simulation after a boss defeat, without the message meant for the previous lead", async () => {
    let finish!: (response: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    vi.stubGlobal("fetch", fetch);
    const journey = buildJourney({ currentLevel: 5, phase: "boss" });
    const attempt = buildAttempt({ levelId: 5, phase: "boss" });
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={attempt} />);
    fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Qual é o impedimento?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Pergunta ainda em elaboração" } });
    const request = JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    const result = buildTurnResult(request.requestId, { ...attempt, status: "game_over", stateVersion: 1 });
    result.journey = { ...journey, phase: "simulation", version: 1, recoveryWinsNeeded: 2 };
    await act(async () => finish(new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`)));
    fireEvent.click(await screen.findByRole("button", { name: "Avançar para o resultado" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar à simulação" }));
    const nextAttempt = buildAttempt({ id: "33333333-3333-4333-8333-333333333333", levelId: 5 });
    start.mockResolvedValue({ ok: true, attempt: nextAttempt });
    fireEvent.click(await screen.findByRole("button", { name: "Iniciar simulação" }));
    expect(await screen.findByLabelText("Mensagem ao lead")).toHaveProperty("value", "");
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ phase: "simulation", expectedJourneyVersion: 1 }));
    expect(restart).not.toHaveBeenCalled();
  });

  it("requires acknowledging a completed boss before navigating the next level preparation", async () => {
    const journey = buildJourney({ currentLevel: 3, phase: "briefing", completedLevels: [0, 1, 2], version: 2 });
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={buildAttempt({ levelId: 2, phase: "boss", status: "completed" })} canTestAllLevels />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Diagnóstico" }));
    expect(screen.getByRole("tab", { name: /Aquecimento/ })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Ir para o Nível 3" }));
    expect(await screen.findByRole("region", { name: "Briefing do nível" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Aquecimento/ })).toHaveProperty("disabled", false);
  });
});
