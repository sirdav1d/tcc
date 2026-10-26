import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { LEVEL_ZERO_MATCHES } from "@/constants/level-zero";
import { logisticsExample } from "./support/level-zero-examples";

const { prepare, complete } = vi.hoisted(() => ({ prepare: vi.fn(), complete: vi.fn() }));
vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: prepare }));
vi.mock("@/actions/game", () => ({ completeLevelZeroAction: complete }));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

beforeEach(() => {
  prepare.mockReset().mockResolvedValue({ ok: true, example: logisticsExample });
  complete.mockReset();
});

function next() { fireEvent.click(screen.getByRole("button", { name: "Avançar" })); }

function reviewCards() {
  screen.getAllByRole("button", { pressed: false }).forEach((card) => fireEvent.click(card));
}

function navigateToCrm() {
  next(); next();
  reviewCards(); next(); reviewCards(); next(); next();
}

async function openCrm() {
  navigateToCrm();
  await screen.findByRole("textbox", { name: "Empresa" });
}

async function openPractice() {
  await openCrm(); next();
}

describe("foundations as a page for the manager", () => {
  it("teaches BANT before CRM and retains edits and card review when returning from practice", async () => {
    render(<LevelZeroWorkspace presentation="page" onComplete={vi.fn()} onExitReview={vi.fn()} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.indexOf(screen.getByRole("tab", { name: "BANT" }))).toBeLessThan(tabs.indexOf(screen.getByRole("tab", { name: "CRM" })));
    next(); next(); reviewCards(); next();
    expect(screen.getByRole("tab", { name: "BANT" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "CRM" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", true);
    reviewCards(); next(); next();
    await screen.findByRole("textbox", { name: "Empresa" });
    const briefing = screen.getByRole("region", { name: "Briefing do caso" });
    const evidenceIds = screen.getAllByRole("textbox").map((input) => {
      const evidenceId = input.getAttribute("aria-describedby")!;
      const evidence = document.getElementById(evidenceId);
      expect(evidence?.textContent?.trim()).toBeTruthy();
      expect(briefing.contains(evidence)).toBe(true);
      return evidenceId;
    });
    expect(new Set(evidenceIds).size).toBe(7);
    expect(briefing.textContent).toContain(logisticsExample.approverRole);
    expect(briefing.textContent).toContain(logisticsExample.nextMeeting);
    fireEvent.change(screen.getByRole("textbox", { name: "Empresa" }), { target: { value: "Empresa revisada" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", false);
    next(); next();
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", "Empresa revisada");
    next();
    expect(screen.getByRole("radiogroup")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", "Empresa revisada");
  });

  it("gates future tabs, retains reviewed cards and preserves CRM edits when revisiting a lesson", async () => {
    render(<LevelZeroWorkspace presentation="page" onComplete={vi.fn()} onExitReview={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("tab", { name: "CRM" })).toHaveProperty("disabled", true);
    next(); next();
    expect(document.activeElement).toBe(screen.getAllByRole("button", { pressed: false })[0]);
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", true);
    reviewCards();
    const card = screen.getAllByRole("button", { pressed: true })[0];
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", false);
    next();
    expect(screen.getByRole("tab", { name: "CRM" })).toHaveProperty("disabled", true);
    reviewCards(); next(); next();
    const company = await screen.findByRole("textbox", { name: "Empresa" });
    fireEvent.change(company, { target: { value: "Empresa revisada" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    next();
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", "Empresa revisada");
    fireEvent.change(screen.getByRole("textbox", { name: "Orçamento" }), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("tab", { name: "BANT" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("tab", { name: "Prática" })).toHaveProperty("disabled", true);
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("requires checking and correcting every answer, then exits review without mutating the journey", async () => {
    const exit = vi.fn();
    render(<LevelZeroWorkspace presentation="page" onComplete={vi.fn()} onExitReview={exit} />);
    await openPractice();
    expect(screen.getByRole("button", { name: "Conferir resposta" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("radio", { name: "A: Autoridade" }));
    fireEvent.click(screen.getByRole("button", { name: "Conferir resposta" }));
    expect(screen.getByRole("radiogroup").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("radiogroup").getAttribute("aria-describedby")).toBe(screen.getByRole("status").id);
    expect(screen.queryByRole("button", { name: "Próxima" })).toBeNull();
    for (const [index, question] of LEVEL_ZERO_MATCHES.entries()) {
      const answer = question.options.find((option) => option.value === question.answer)!;
      fireEvent.click(screen.getByRole("radio", { name: answer.label }));
      expect(screen.queryByRole("status")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Conferir resposta" }));
      expect(screen.getByRole("radiogroup").getAttribute("aria-describedby")).toBe(screen.getByRole("status").id);
      fireEvent.click(screen.getByRole("button", { name: index === LEVEL_ZERO_MATCHES.length - 1 ? "Concluir" : "Próxima" }));
    }
    expect(screen.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Revisar respostas" }));
    expect(screen.getByRole("radiogroup")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar à arena" }));
    expect(exit).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();
  });

  it("shows the loading state only when the case is needed and returns focus to the loaded lesson", async () => {
    let resolve!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    render(<LevelZeroWorkspace presentation="page" onComplete={vi.fn()} onExitReview={vi.fn()} />);
    expect(screen.queryByRole("status")).toBeNull();
    navigateToCrm();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à explicação" }));
    await act(async () => resolve({ ok: true, example: logisticsExample }));
    next();
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", logisticsExample.company);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 })));
  });

  it("retries an unavailable case without losing card review", async () => {
    prepare.mockResolvedValueOnce({ ok: false, code: "unavailable", error: "Falha temporária" });
    render(<LevelZeroWorkspace presentation="page" onComplete={vi.fn()} onExitReview={vi.fn()} />);
    navigateToCrm();
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await screen.findByRole("textbox", { name: "Empresa" });
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", false);
  });

  it.each([true, false])("offers context configuration only when authorized: %s", async (canConfigure) => {
    prepare.mockResolvedValueOnce({ ok: false, code: "missing-context", error: "Contexto incompleto", canConfigure });
    render(<LevelZeroWorkspace presentation="page" onComplete={vi.fn()} onExitReview={vi.fn()} />);
    navigateToCrm();
    await screen.findByRole("alert");
    expect(Boolean(screen.queryByRole("link", { name: "Editar contexto da empresa" }))).toBe(canConfigure);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Voltar à explicação" })).toBeTruthy();
  });
});
