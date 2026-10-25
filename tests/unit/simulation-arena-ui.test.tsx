import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationChat } from "@/components/simulation/simulation-chat";
import { SimulationCrm } from "@/components/simulation/simulation-crm";
import { LEVELS } from "@/constants/levels";
import { buildCrmState } from "./support/simulation";

function chatModel() {
  return { bossLocked: false, feedback: "Investigue a prioridade", input: "Qual é o impacto?", isBusy: false, isStreaming: false,
    level: LEVELS[4], phase: "simulation" as const, patience: 70,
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
    expect(screen.getByRole("progressbar", { name: "Paciência do lead" }).getAttribute("aria-valuenow")).toBe("70");
    fireEvent.keyDown(screen.getByLabelText("Mensagem ao lead"), { key: "Enter", ctrlKey: true });
    expect(model.onSubmit).toHaveBeenCalledTimes(1);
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
