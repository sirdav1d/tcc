import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BossCountdown } from "@/components/simulation/boss-countdown";
import { SimulationChat } from "@/components/simulation/simulation-chat";
import { SimulationCrm } from "@/components/simulation/simulation-crm";
import { BOSS_TIME_ANNOUNCEMENTS_MS } from "@/constants/game";
import { LEVELS } from "@/constants/levels";
import { LEVEL_ZERO_CARD_LABELS } from "@/constants/level-zero";
import { buildCrmState } from "./support/simulation";

const BOSS_DURATION_MS = 480_000;
const lead = { name: "Carolina Ribeiro", role: "Diretora financeira", disc: null };

function chatModel() {
  return { bossLocked: false, feedback: "Investigue a prioridade", input: "Qual é o impacto?", isBusy: false, isStreaming: false,
    level: LEVELS[4], phase: "simulation" as const, remainingMs: null as number | null, lead: null as typeof lead | null | { name: string; role: string | null; disc: null }, awaitingLead: false,
    messages: [{ id: "lead", role: "assistant" as const, content: "Precisamos de continuidade" }, { id: "sdr", role: "user" as const, content: "Quem aprova?" }],
    streamState: { status: "idle" as const }, onCancel: vi.fn(), onInputChange: vi.fn(), onSubmit: vi.fn(), onSynchronize: vi.fn(), onRestart: vi.fn(), onReview: vi.fn() };
}

describe("simulator conversation surfaces", () => {
  it("exposes a named transcript and keeps assessment feedback separate from the lead messages", () => {
    const model = chatModel();
    render(<SimulationChat model={model} />);
    const transcript = screen.getByRole("log", { name: "Conversa com o lead" });
    expect(transcript.textContent).toContain("Precisamos de continuidade");
    expect(transcript.textContent).toContain("Quem aprova?");
    expect(transcript.textContent).not.toContain(model.feedback);
    fireEvent.keyDown(screen.getByLabelText("Mensagem ao lead"), { key: "Enter", ctrlKey: true });
    expect(model.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("shows a countdown timer only during the boss phase", () => {
    const simulation = render(<SimulationChat model={chatModel()} />);
    expect(screen.queryByRole("timer")).toBeNull();
    simulation.unmount();
    render(<SimulationChat model={{ ...chatModel(), phase: "boss", remainingMs: BOSS_DURATION_MS }} />);
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("announces remaining time only at the configured thresholds", () => {
    const [firstThreshold] = BOSS_TIME_ANNOUNCEMENTS_MS;
    const { rerender } = render(<BossCountdown remainingMs={firstThreshold + 5_000} />);
    const region = screen.getByRole("status");
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("");
    expect(region.contains(screen.getByRole("timer"))).toBe(false);
    let previous = "";
    for (const threshold of BOSS_TIME_ANNOUNCEMENTS_MS) {
      rerender(<BossCountdown remainingMs={threshold} />);
      const announced = region.textContent;
      expect(announced).not.toBe("");
      expect(announced).not.toBe(previous);
      rerender(<BossCountdown remainingMs={threshold - 1_000} />);
      expect(region.textContent).toBe(announced);
      previous = announced;
    }
  });

  it.each(["simulation", "boss"] as const)("shows the lead name and role after the introduction (%s)", (phase) => {
    const model = { ...chatModel(), phase, remainingMs: phase === "boss" ? BOSS_DURATION_MS : null };
    const { rerender } = render(<SimulationChat model={model} />);
    const conversation = screen.getByLabelText("Conversa simulada");
    expect(conversation.textContent).not.toContain(lead.name);
    rerender(<SimulationChat model={{ ...model, lead }} />);
    expect(conversation.textContent).toContain(lead.name);
    expect(conversation.textContent).toContain(lead.role);
  });

  it("keeps the lead DiSC profile out of the conversation", () => {
    render(<SimulationChat model={{ ...chatModel(), lead: { ...lead, disc: "D" } }} />);
    expect(screen.getByLabelText("Conversa simulada").textContent).not.toContain(LEVEL_ZERO_CARD_LABELS["disc-d"].title);
  });

  it("offers cancellation while streaming without disabling the message draft", () => {
    const model = { ...chatModel(), isBusy: true, isStreaming: true, streamState: { status: "streaming" as const, message: "Respondendo" } };
    render(<SimulationChat model={model} />);
    const input = screen.getByLabelText("Mensagem ao lead");
    expect(input).toHaveProperty("disabled", false);
    fireEvent.change(input, { target: { value: "Próxima pergunta" } });
    expect(model.onInputChange).toHaveBeenCalledWith("Próxima pergunta");
    fireEvent.click(screen.getByRole("button", { name: "Interromper resposta" }));
    expect(model.onCancel).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(model.onSubmit).not.toHaveBeenCalled();
  });

  it("preserves an interrupted draft and offers synchronization before retrying", () => {
    const base = chatModel();
    const model = { ...base, messages: [...base.messages, { id: "streaming", role: "assistant" as const, content: "" }], streamState: { status: "interrupted" as const, message: "Envio não confirmado" } };
    render(<SimulationChat model={model} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", model.input);
    expect(screen.queryByLabelText("Lead respondendo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sincronizar tentativa" }));
    expect(model.onSynchronize).toHaveBeenCalledTimes(1);
  });

  it("links a conflicting CRM field to its resolution without disabling other fields during a reply", () => {
    const model = { crm: buildCrmState(), level: LEVELS[4], levelId: 4 as const, phase: "simulation" as const,
      pending: true, saving: false, error: "Outra versão", conflicts: ["authority" as const], disabled: false, restartDisabled: true,
      onResolveConflict: vi.fn(), onRetry: vi.fn(), onFieldBlur: vi.fn(), onFieldChange: vi.fn(), onRestart: vi.fn() };
    render(<SimulationCrm model={model} />);
    const authority = screen.getByLabelText("Autoridade");
    expect(authority.getAttribute("aria-invalid")).toBe("true");
    expect(authority.getAttribute("aria-describedby")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Manter meu valor de Autoridade" }));
    expect(model.onResolveConflict).toHaveBeenCalledWith("authority", "local");
    const pain = screen.getByLabelText("Dor");
    expect(pain).toHaveProperty("disabled", false);
    fireEvent.change(pain, { target: { value: "Impacto confirmado" } });
    fireEvent.blur(pain);
    expect(model.onFieldChange).toHaveBeenCalledWith("pain", "Impacto confirmado");
  });
});

describe("level 1 inbound conversation", () => {
  const levelOne = () => ({ ...chatModel(), level: LEVELS[1], awaitingLead: false, lead });

  it.each(["simulation", "boss"] as const)("names the lead without revealing the role (%s)", (phase) => {
    render(<SimulationChat model={{ ...levelOne(), phase, remainingMs: phase === "boss" ? BOSS_DURATION_MS : null, lead: { ...lead, role: null } }} />);
    const conversation = screen.getByLabelText("Conversa simulada");
    expect(conversation.textContent).toContain(lead.name);
    expect(conversation.textContent).not.toContain(lead.role);
  });

  it("keeps the composer disabled until the lead's opening arrives", () => {
    const model = { ...levelOne(), awaitingLead: true, messages: [{ id: "streaming", role: "assistant" as const, content: "" }], isBusy: true, isStreaming: true, streamState: { status: "streaming" as const, message: "" } };
    const { rerender } = render(<SimulationChat model={model} />);
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Lead respondendo")).toBeTruthy();
    rerender(<SimulationChat model={{ ...levelOne(), messages: [{ id: "o", role: "assistant", content: "Oi" }] }} />);
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("disabled", false);
  });

  it("labels the lead's messages with the lead's name", () => {
    render(<SimulationChat model={levelOne()} />);
    expect(screen.getByRole("log", { name: "Conversa com o lead" }).textContent).toContain(lead.name);
  });
});
