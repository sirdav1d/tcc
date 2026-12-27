import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantConfigForm } from "@/components/admin/tenant-config-form";
// Preload the next/dynamic chunk so the first reply does not keep the send transition pending.
import "@/components/ai-elements/message";
import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { tenantConfigPayload } from "./support/tenant-config";
import { demoTenantConfig } from "@/constants/demo";
import type { TenantConfigDraft } from "@/types/tenant-config";

const mocks = vi.hoisted(() => ({ turn: vi.fn(), save: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/actions/onboarding", () => ({
  clearTenantConfigAction: vi.fn(),
  continueTenantConfigAction: mocks.turn, saveTenantConfigDraftAction: mocks.save,
}));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

const { salesFramework: _framework, ...payload } = tenantConfigPayload;
void _framework;
const conditions = ["Garantia de 1 ano", "Parcelamento em 12x sem juros", "Entrega em até 5 dias úteis"];
const draft: TenantConfigDraft = { ...payload, offerConditions: conditions };
const turn = { ok: true as const, draft, deferredFields: [], reply: "Confira o resumo antes de salvar." };

beforeEach(() => {
  mocks.turn.mockReset();
  mocks.save.mockReset();
  mocks.refresh.mockReset();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  mocks.turn.mockResolvedValue(turn);
  mocks.save.mockResolvedValue({ ok: true, config: { ...demoTenantConfig, ...tenantConfigPayload }, mode: "persisted", auditId: "audit-1" });
});

function controls() {
  return {
    input: screen.getByRole("textbox", { name: "Sua resposta" }) as HTMLTextAreaElement,
    send: screen.getByRole("button", { name: "Enviar resposta" }) as HTMLButtonElement,
    save: screen.getByRole("button", { name: "Salvar contexto" }) as HTMLButtonElement,
  };
}

function renderForm(initialDraft = EMPTY_TENANT_CONFIG_DRAFT) {
  render(<TenantConfigForm initialDraft={initialDraft} />);
  fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
  return controls();
}

async function waitForComposerReady(input: HTMLTextAreaElement) {
  await waitFor(() => expect(input.disabled).toBe(false));
}

describe("conversational configuration", () => {
  it("shows the saved context as a briefing until a message is sent, and applies edits only after saving", async () => {
    const { input, send, save } = renderForm(draft);
    const briefing = screen.getByRole("region", { name: "Briefing da empresa" });
    const summary = screen.getByRole("region", { name: "Resumo" });
    expect(briefing.closest('[role="log"]')).toBeNull();
    expect(briefing.textContent).toContain(draft.market);
    expect(briefing.textContent).toContain(draft.idealCustomerProfile);
    expect(mocks.turn).not.toHaveBeenCalled();
    expect(save.disabled).toBe(true);

    const updatedDraft = { ...draft, averageTicket: 12000 };
    mocks.turn.mockResolvedValue({ ...turn, draft: updatedDraft });
    await sendComposerMessage(input, send, "O valor médio agora é 12000 reais.");
    expect(screen.queryByRole("region", { name: "Briefing da empresa" })).toBeNull();
    expect(summary.textContent).toContain("12.000,00");
    expect(screen.getByText("O valor médio agora é 12000 reais.")).toBeTruthy();
    expect(mocks.turn).toHaveBeenCalledWith(expect.objectContaining({ confirmedDraft: draft }));
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.click(save);
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(updatedDraft));
    expect(mocks.turn).toHaveBeenCalledTimes(1);
  });

  it("swaps the briefing for the message as soon as it is sent, without repeating it in the field", async () => {
    let answer!: () => void;
    mocks.turn.mockImplementation(() => new Promise((resolve) => { answer = () => resolve({ ...turn, draft }); }));
    const { input, send } = renderForm(draft);
    fireEvent.change(input, { target: { value: "Garantia de 90 dias." } });
    fireEvent.click(send);
    await waitFor(() => expect(screen.queryByRole("region", { name: "Briefing da empresa" })).toBeNull());
    expect(within(screen.getByRole("log")).getAllByText("Garantia de 90 dias.")).toHaveLength(1);
    expect(input.value).toBe("");
    await act(async () => answer());
    await waitForComposerReady(input);
    expect(within(screen.getByRole("log")).getAllByText("Garantia de 90 dias.")).toHaveLength(1);
  });

  it("marks the ICP criteria summary item pending when null and complete when filled", () => {
    const { unmount } = render(<TenantConfigForm initialDraft={{ ...draft, icpCriteria: null }} />);
    fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
    let summary = screen.getByRole("region", { name: "Resumo" });
    expect(within(summary).getByRole("img", { name: "Pendente: Critérios do ICP" })).toBeTruthy();
    unmount();
    render(<TenantConfigForm initialDraft={draft} />);
    fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
    summary = screen.getByRole("region", { name: "Resumo" });
    expect(within(summary).getByRole("img", { name: "Preenchido: Critérios do ICP" })).toBeTruthy();
  });

  it.each([
    { offerConditions: null, missing: "3" },
    { offerConditions: ["Garantia de 1 ano"], missing: "2" },
    { offerConditions: conditions, missing: null },
  ])("shows the conditions still missing for the negotiation: $missing", ({ offerConditions, missing }) => {
    const { unmount } = render(<TenantConfigForm initialDraft={{ ...draft, offerConditions }} />);
    fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
    const summary = screen.getByRole("region", { name: "Resumo" });
    const note = within(summary).queryByText(/Cadastre/);
    if (missing === null) expect(note).toBeNull();
    else expect(note?.textContent).toContain(missing);
    unmount();
  });

  it("keeps the saved briefing and the correction available when sending fails", async () => {
    mocks.turn.mockResolvedValue({ ok: false, error: "Falha temporária." });
    const { input, send } = renderForm(draft);
    const originalNarrative = screen.getByRole("region", { name: "Briefing da empresa" }).textContent;
    fireEvent.change(input, { target: { value: "O valor médio agora é 12000 reais." } });
    fireEvent.click(send);
    await screen.findByRole("alert");
    await waitForComposerReady(input);
    expect(screen.getByRole("region", { name: "Briefing da empresa" }).textContent).toBe(originalNarrative);
    expect(input.value).toBe("O valor médio agora é 12000 reais.");
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("replaces the introduction with conversation history and updates read-only field completion", async () => {
    const { input, send } = renderForm();
    expect(screen.getByRole("heading", { level: 3 })).toBeTruthy();
    const summary = screen.getByRole("region", { name: "Resumo" });
    expect(within(summary).queryByRole("textbox")).toBeNull();
    expect(within(summary).getAllByRole("img", { name: /^Pendente:/ })).toHaveLength(8);
    await sendComposerMessage(input, send, "Software de logística.");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    expect(within(summary).queryAllByRole("img", { name: /^Pendente:/ })).toHaveLength(0);
    expect(within(summary).getAllByRole("img", { name: /^Preenchido:/ })).toHaveLength(8);
    expect(screen.getByText("Software de logística.")).toBeTruthy();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("celebrates only confirmed persistence, offers the training route and restores focus when dismissed", async () => {
    let finish!: () => void;
    mocks.save.mockImplementation(() => new Promise((resolve) => {
      finish = () => resolve({ ok: true, mode: "persisted", config: demoTenantConfig, auditId: "audit-1" });
    }));
    const { input, send, save } = renderForm();
    await sendComposerMessage(input, send, "Software de logística.");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(save);
    expect(save.disabled).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => finish());
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("link").getAttribute("href")).toBe("/simulador");
    expect(mocks.save).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(save.disabled).toBe(true);
  });

  it.each(["demo", "error"])("does not celebrate a %s save result", async (mode) => {
    mocks.save.mockResolvedValue(mode === "demo"
      ? { ok: true, mode: "demo", config: demoTenantConfig }
      : { ok: false, error: "Não foi possível salvar." });
    const { input, send, save } = renderForm();
    await sendComposerMessage(input, send, "Software de logística.");
    fireEvent.click(save);
    await screen.findByRole(mode === "demo" ? "status" : "alert");
    await waitFor(() => expect(save.disabled).toBe(false));
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["success", "error", "rejection"])("restores composer focus after a send ends with %s", async (outcome) => {
    let finish!: () => void;
    mocks.turn.mockImplementation(() => new Promise((resolve, reject) => {
      finish = () => {
        if (outcome === "rejection") reject(new Error("offline"));
        else resolve(outcome === "success" ? turn : { ok: false, error: "Falha temporária." });
      };
    }));
    const { input, send } = renderForm();
    expect(document.activeElement).not.toBe(input);
    fireEvent.change(input, { target: { value: "Software de logística." } });
    send.focus();
    fireEvent.click(send);
    expect(input.disabled).toBe(true);
    await act(async () => finish());
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.disabled).toBe(false);
    expect(input.value).toBe(outcome === "success" ? "" : "Software de logística.");
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("submits Enter only after composition finishes and leaves Shift+Enter available for a newline", async () => {
    const { input } = renderForm();
    fireEvent.change(input, { target: { value: "Software de logística." } });
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(mocks.turn).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(mocks.turn).not.toHaveBeenCalled();
    expect(input.value).toBe("Software de logística.");
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input.value).toBe(""));
    expect(mocks.turn).toHaveBeenCalledTimes(1);
  });

  it("preserves the answer and summary when generation is denied", async () => {
    mocks.turn.mockResolvedValue({
      ok: false,
      error: "Cota bloqueada",
      aiUsage: {
        href: "/perfil",
        code: "ai-limit-reached",
        error: "Cota bloqueada",
        limit: 0,
        used: 321,
        renewsAt: "2026-10-01T03:00:00Z",
      },
    });
    const { input, send } = renderForm(draft);
    fireEvent.change(input, { target: { value: "Corrigir o valor médio." } });
    fireEvent.click(send);
    expect((await screen.findByRole("alert")).textContent).toContain("Cota bloqueada");
    await waitForComposerReady(input);
    expect(input.value).toBe("Corrigir o valor médio.");
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("updates the summary without saving and persists only the approved displayed draft", async () => {
    const { input, send, save } = renderForm();
    expect(save.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "Vendemos software para transportadoras." } });
    fireEvent.click(send);
    await waitFor(() => expect(save.disabled).toBe(false));
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.turn).toHaveBeenCalledWith({
      confirmedDraft: EMPTY_TENANT_CONFIG_DRAFT,
      confirmedDeferredFields: [],
      messages: [{ role: "user", content: "Vendemos software para transportadoras." }],
    });
    expect(screen.getByRole("region", { name: "Resumo" }).textContent).toContain(draft.idealCustomerProfile);
    fireEvent.click(save);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
    expect(mocks.save).toHaveBeenCalledWith(draft);
    expect(mocks.turn).toHaveBeenCalledTimes(1);
    expect(save.disabled).toBe(true);
  });

  it("prevents saving missing data, unchanged context and unsent corrections", async () => {
    const { input, send, save } = renderForm(draft);
    expect(save.disabled).toBe(true);
    mocks.turn.mockResolvedValue({ ...turn, draft: { ...draft, averageTicket: null } });
    fireEvent.change(input, { target: { value: "Ainda não sei o valor médio." } });
    fireEvent.click(send);
    await waitFor(() => expect(input.value).toBe(""));
    await waitForComposerReady(input);
    expect(save.disabled).toBe(true);
    mocks.turn.mockResolvedValue({ ...turn, draft: { ...draft, averageTicket: 12000 } });
    fireEvent.change(input, { target: { value: "O valor médio é 12000 reais." } });
    fireEvent.click(send);
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "Na verdade, preciso corrigir." } });
    expect(save.disabled).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("keeps failed answers for retry without duplicating successful conversation messages", async () => {
    const updatedDraft = { ...draft, averageTicket: 18000 };
    mocks.turn
      .mockResolvedValueOnce({ ...turn, draft: updatedDraft })
      .mockResolvedValueOnce({ ok: false, error: "Falha temporária." })
      .mockResolvedValueOnce({ ...turn, draft: updatedDraft });
    const { input, send } = renderForm();
    fireEvent.change(input, { target: { value: "Software de logística." } });
    fireEvent.click(send);
    await waitFor(() => expect(input.value).toBe(""));
    await waitForComposerReady(input);
    fireEvent.change(input, { target: { value: "Uma correção importante." } });
    fireEvent.click(send);
    await screen.findByRole("alert");
    await waitForComposerReady(input);
    expect(input.value).toBe("Uma correção importante.");
    expect(screen.getByRole("region", { name: "Resumo" }).textContent).toContain("18.000");
    await waitForComposerReady(input);
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(input.value).toBe(""));
    await waitForComposerReady(input);
    expect(mocks.turn.mock.calls[1][0]).toEqual(mocks.turn.mock.calls[2][0]);
    expect(screen.getAllByText("Uma correção importante.")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("locks send and save while generation is pending", async () => {
    let finish!: (value: typeof turn) => void;
    mocks.turn.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const { input, send, save } = renderForm();
    fireEvent.change(input, { target: { value: "Software de logística." } });
    fireEvent.click(send);
    expect(send.disabled).toBe(true);
    expect(input.disabled).toBe(true);
    expect(save.disabled).toBe(true);
    fireEvent.click(send);
    expect(mocks.turn).toHaveBeenCalledTimes(1);
    await act(async () => finish(turn));
  });

  it("does not send Enter while text composition is active, then submits the completed answer once", async () => {
    const { input } = renderForm();
    fireEvent.change(input, { target: { value: "Móveis para apartamentos." } });
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: false });
    expect(mocks.turn).not.toHaveBeenCalled();
    expect(input.value).toBe("Móveis para apartamentos.");
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input.value).toBe(""));
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(mocks.turn).toHaveBeenCalledExactlyOnceWith({
      confirmedDraft: EMPTY_TENANT_CONFIG_DRAFT,
      confirmedDeferredFields: [],
      messages: [{ role: "user", content: "Móveis para apartamentos." }],
    });
  });

  it("leaves Shift+Enter available for a new line and ignores empty answers", () => {
    const { input, send } = renderForm();
    fireEvent.change(input, { target: { value: "Primeira linha" } });
    expect(fireEvent.keyDown(input, { key: "Enter", shiftKey: true })).toBe(true);
    expect(input.value).toBe("Primeira linha");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(send.disabled).toBe(true);
    expect(mocks.turn).not.toHaveBeenCalled();
  });

  it("focuses the answer when the empty area beside the send button is clicked", () => {
    const { input, send } = renderForm();
    fireEvent.click(send.parentElement!);
    expect(document.activeElement).toBe(input);
    expect(mocks.turn).not.toHaveBeenCalled();
  });

  it("retains a generated summary on save failure and retries without regenerating", async () => {
    mocks.save.mockRejectedValueOnce(new Error("offline"));
    const { input, send, save } = renderForm();
    fireEvent.change(input, { target: { value: "Software de logística." } });
    fireEvent.click(send);
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.click(save);
    await screen.findByRole("alert");
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.click(save);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
    expect(mocks.turn).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls).toEqual([[draft], [draft]]);
  });

  it("continues beyond the request limit with compact context while keeping the full visible history", async () => {
    const incompleteDraft = { ...draft, commonObjections: null };
    mocks.turn.mockResolvedValue({ ...turn, draft: incompleteDraft, deferredFields: ["commonObjections"] });
    const { input, send, save } = renderForm();
    for (let index = 0; index < 21; index += 1) {
      await sendComposerMessage(input, send, `Informação ${index}`);
    }
    fireEvent.change(input, { target: { value: "Agora o valor é 5000 reais." } });
    expect(send.disabled).toBe(false);
    expect(save.disabled).toBe(true);
    fireEvent.click(send);
    await waitFor(() => expect(input.value).toBe(""));
    await waitForComposerReady(input);
    expect(screen.getByText("Informação 0")).toBeTruthy();
    expect(mocks.turn).toHaveBeenLastCalledWith({
      confirmedDraft: incompleteDraft,
      confirmedDeferredFields: ["commonObjections"],
      messages: expect.arrayContaining([{ role: "user", content: "Agora o valor é 5000 reais." }]),
    });
    const sentMessages = mocks.turn.mock.calls.at(-1)?.[0].messages;
    expect(sentMessages).toHaveLength(41);
    expect(sentMessages[0].role).toBe("user");
    expect(sentMessages.at(-1).role).toBe("user");
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("also compacts automatically when the total text budget is reached", async () => {
    const { input, send } = renderForm();
    for (let index = 0; index < 5; index += 1) {
      await sendComposerMessage(input, send, "a".repeat(4000));
    }
    fireEvent.change(input, { target: { value: "b".repeat(4000) } });
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(input.value).toBe(""));
    await waitForComposerReady(input);
    const sentMessages = mocks.turn.mock.calls.at(-1)?.[0].messages;
    expect(sentMessages.reduce((length: number, message: { content: string }) => length + message.content.length, 0)).toBeLessThanOrEqual(24000);
    expect(sentMessages.at(-1)).toEqual({ role: "user", content: "b".repeat(4000) });
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

async function sendComposerMessage(input: HTMLTextAreaElement, send: HTMLButtonElement, value: string) {
  fireEvent.change(input, { target: { value } });
  fireEvent.click(send);
  await waitFor(() => expect(input.value).toBe(""));
  await waitForComposerReady(input);
}
