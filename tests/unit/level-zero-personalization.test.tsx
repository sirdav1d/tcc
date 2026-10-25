import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { logisticsExample } from "./support/level-zero-examples";

const { prepare } = vi.hoisted(() => ({ prepare: vi.fn() }));
vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: prepare }));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

beforeEach(() => {
  prepare.mockReset();
  prepare.mockResolvedValue({ ok: true, example: logisticsExample });
});

function navigateToCrm() {
  fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));
  for (const card of screen.getAllByTestId("disc-flip-card")) fireEvent.click(card);
  fireEvent.click(screen.getByRole("button", { name: "Aprender sobre BANT" }));
  for (const card of screen.getAllByTestId("methodology-flip-card")) fireEvent.click(card);
  fireEvent.click(screen.getByRole("button", { name: /CRM/ }));
  fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
}

describe("background level zero personalization", () => {
  it("starts once on entry even in Strict Mode and only waits when the CRM needs the case", async () => {
    let finish!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<StrictMode><LevelZeroWorkspace onComplete={vi.fn()} /></StrictMode>);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Avançar" })).toHaveProperty("disabled", false);
    expect(screen.queryByRole("status")).toBeNull();
    navigateToCrm();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Praticar BANT" })).toBeNull();
    await act(async () => finish({ ok: true, example: logisticsExample }));
    expect(await screen.findByRole("textbox", { name: "Empresa" })).toHaveProperty("value", logisticsExample.company);
    expect(screen.getByRole("button", { name: "Praticar BANT" })).toHaveProperty("disabled", false);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("does not change the current explanation when background generation finishes", async () => {
    let finish!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));
    fireEvent.click(screen.getAllByTestId("disc-flip-card")[0]);
    await act(async () => finish({ ok: true, example: logisticsExample }));
    expect(screen.getAllByTestId("disc-flip-card")).toHaveLength(4);
    expect(screen.getAllByTestId("disc-flip-card")[0].getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("allows leaving the CRM wait and reuses the case when returning", async () => {
    let finish!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    navigateToCrm();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await act(async () => finish({ ok: true, example: logisticsExample }));
    expect(screen.getByRole("button", { name: "Ver formulário de lead" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", logisticsExample.company);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("keeps SDR and DiSC accessible after generation denial and offers a retry at the CRM", async () => {
    prepare.mockResolvedValue({ ok: false, error: "Limite mensal", aiUsage: {
      href: "/perfil", code: "ai-limit-reached", error: "Limite mensal", limit: 1000, used: 1000, renewsAt: "2026-10-01T03:00:00Z",
    } });
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    await act(async () => {});
    expect(screen.queryByRole("alert")).toBeNull();
    navigateToCrm();
    expect((await screen.findByRole("alert")).textContent).toContain("Limite mensal");
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toHaveProperty("disabled", false);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it.each(["provider", "transport"])("keeps the case unavailable after a %s error and supports one retry at a time", async (kind) => {
    if (kind === "provider") prepare.mockResolvedValueOnce({ ok: false, error: "Serviço indisponível", code: "unavailable" });
    else prepare.mockRejectedValueOnce(new Error("network"));
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    navigateToCrm();
    await screen.findByRole("alert");
    expect(screen.queryByRole("textbox")).toBeNull();
    let finish!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const retry = screen.getByRole("button", { name: "Tentar novamente" });
    await waitFor(() => expect(retry).toHaveProperty("disabled", false));
    fireEvent.click(retry);
    fireEvent.click(retry);
    expect(prepare).toHaveBeenCalledTimes(2);
    await act(async () => finish({ ok: true, example: logisticsExample }));
    expect(await screen.findByRole("textbox", { name: "Empresa" })).toHaveProperty("value", logisticsExample.company);
  });

  it("offers context editing at the CRM when the server authorizes the admin", async () => {
    prepare.mockResolvedValue({ ok: false, code: "missing-context", error: "Contexto incompleto", canConfigure: true });
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    navigateToCrm();
    expect(await screen.findByRole("link", { name: "Editar contexto da empresa" })).toHaveProperty("href", "http://localhost:3000/contexto-da-empresa");
  });
});
