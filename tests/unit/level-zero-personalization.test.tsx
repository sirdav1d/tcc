import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { logisticsExample } from "./support/level-zero-examples";

const { prepare } = vi.hoisted(() => ({ prepare: vi.fn() }));
vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: prepare }));
vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { create: () => Object.assign(vi.fn(), { reset: vi.fn() }) }),
}));

beforeEach(() => {
  prepare.mockReset();
  prepare.mockResolvedValue({ ok: true, example: logisticsExample });
});

describe("personalized level zero", () => {
  it("offers personal usage after a quota denial without advancing the exercise", async () => {
    prepare.mockResolvedValue({
      ok: false,
      error: "Limite mensal",
      aiUsage: {
        href: "/perfil",
        code: "ai-limit-reached",
        error: "Limite mensal",
        limit: 1000,
        used: 1000,
        renewsAt: "2026-10-01T03:00:00Z",
      },
    });
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    expect((await screen.findByRole("link", { name: /consumo/ })).getAttribute("href")).toBe("/perfil");
    expect(screen.getByTestId("ai-quota-used").textContent).toBe("1.000");
    expect(screen.getByTestId("ai-quota-limit").textContent).toBe("1.000");
    expect(screen.getByTestId("ai-quota-renews-at").textContent).toMatch(/01\/10\/2026.*00:00/);
    expect(screen.queryByRole("button", { name: "Avançar" })).toBeNull();
  });
  it("focuses the instructional heading on entry and when moving to another step", async () => {
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    expect(document.activeElement).toBe(screen.getByRole("heading"));
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    fireEvent.click(await screen.findByRole("button", { name: "Avançar" }));
    expect(document.activeElement).toBe(screen.getByRole("heading"));
  });

  it("loads on demand and reuses the generated case after navigating back", async () => {
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    expect(prepare).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    fireEvent.click(await screen.findByRole("button", { name: "Avançar" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));
    for (const card of screen.getAllByTestId("disc-flip-card")) fireEvent.click(card);
    fireEvent.click(screen.getByRole("button", { name: /CRM/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
    expect(screen.getByTestId("crm-case-excerpt").textContent).toContain(logisticsExample.company);
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("does not advance or insert a generic case after failure and supports retry", async () => {
    prepare.mockResolvedValueOnce({ ok: false, error: "Serviço indisponível", code: "unavailable" });
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Avançar" })).toBeNull();
    const retry = screen.getByRole("button", { name: "Tentar novamente" });
    await waitFor(() => expect(retry).toHaveProperty("disabled", false));
    fireEvent.click(retry);
    expect(await screen.findByRole("button", { name: "Avançar" })).toHaveProperty("disabled", false);
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it("prevents repeated generation clicks while waiting", async () => {
    let finish!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    const start = screen.getByRole("button", { name: "Preparar meu treino" });
    fireEvent.click(start);
    expect(start).toHaveProperty("disabled", true);
    fireEvent.click(start);
    finish({ ok: true, example: logisticsExample });
    await waitFor(() => expect(screen.getByRole("button", { name: "Avançar" })).toBeTruthy());
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("offers the configuration route when the server authorizes the admin to fix missing context", async () => {
    prepare.mockResolvedValue({ ok: false, code: "missing-context", error: "Contexto incompleto", canConfigure: true });
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    expect(await screen.findByRole("link", { name: "Configurar minha empresa" })).toHaveProperty("href", "http://localhost:3000/dashboard/configuracao");
  });

  it("keeps the explanation accessible after a transport error and can retry", async () => {
    prepare.mockRejectedValueOnce(new Error("network"));
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Avançar" })).toBeNull();
    const retry = screen.getByRole("button", { name: "Tentar novamente" });
    await waitFor(() => expect(retry).toHaveProperty("disabled", false));
    fireEvent.click(retry);
    await screen.findByRole("button", { name: "Avançar" });
  });
});
