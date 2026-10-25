import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantConfigForm } from "@/components/admin/tenant-config-form";
import { demoTenantConfig } from "@/constants/demo";
import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { createTenantConfigDraft } from "@/helpers/tenant-config/brief";
import { tenantConfigPayload } from "./support/tenant-config";

const mocks = vi.hoisted(() => ({ clear: vi.fn(), turn: vi.fn(), save: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/actions/onboarding", () => ({
  clearTenantConfigAction: mocks.clear, continueTenantConfigAction: mocks.turn, saveTenantConfigDraftAction: mocks.save,
}));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

const draft = createTenantConfigDraft({ ...demoTenantConfig, ...tenantConfigPayload });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  mocks.clear.mockReset().mockResolvedValue({ ok: true, mode: "persisted", auditId: "clear-audit" });
  mocks.turn.mockReset().mockResolvedValue({ ok: true, draft, deferredFields: [], reply: "Resumo atualizado." });
});

function renderForm(initialDraft = draft) {
  render(<TenantConfigForm initialDraft={initialDraft} />);
  fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
  return {
    input: screen.getByRole("textbox", { name: "Sua resposta" }) as HTMLTextAreaElement,
    remove: screen.getByRole("button", { name: "Excluir tudo" }) as HTMLButtonElement,
    save: screen.getByRole("button", { name: "Salvar contexto" }) as HTMLButtonElement,
  };
}

describe("company context deletion", () => {
  it.each(["cancel", "escape"])("requires confirmation and preserves all data on %s", async (dismiss) => {
    const { input, remove } = renderForm();
    const briefing = screen.getByRole("region", { name: "Briefing da empresa" }).textContent;
    fireEvent.change(input, { target: { value: "Uma correção ainda não enviada." } });
    remove.focus();
    fireEvent.click(remove);
    const dialog = screen.getByRole("alertdialog");
    const cancel = within(dialog).getByRole("button", { name: "Cancelar" });
    await waitFor(() => expect(document.activeElement).toBe(cancel));
    expect(mocks.clear).not.toHaveBeenCalled();
    if (dismiss === "escape") fireEvent.keyDown(dialog, { key: "Escape" });
    else fireEvent.click(cancel);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("region", { name: "Briefing da empresa" }).textContent).toBe(briefing);
    expect(input.value).toBe("Uma correção ainda não enviada.");
    await waitFor(() => expect(document.activeElement).toBe(remove));
    expect(mocks.clear).not.toHaveBeenCalled();
  });

  it("clears the saved briefing, draft and conversation only after confirmed persistence", async () => {
    let finish!: () => void;
    mocks.clear.mockImplementation(() => new Promise((resolve) => {
      finish = () => resolve({ ok: true, mode: "persisted", auditId: "clear-audit" });
    }));
    const { input, remove, save } = renderForm();
    const originalBriefing = screen.getByRole("region", { name: "Briefing da empresa" });
    fireEvent.change(input, { target: { value: "Uma informação para a conversa anterior." } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar resposta" }));
    await waitFor(() => expect(input.disabled).toBe(false));
    expect(screen.getByText("Uma informação para a conversa anterior.")).toBeTruthy();
    fireEvent.change(input, { target: { value: "Uma correção não enviada." } });
    fireEvent.click(remove);
    const dialog = screen.getByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Excluir tudo" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(mocks.clear).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveProperty("disabled", true);
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toHaveProperty("disabled", true);
    expect(input.disabled).toBe(true);
    expect(save.disabled).toBe(true);
    expect(originalBriefing.isConnected).toBe(true);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    await act(async () => finish());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.queryByRole("region", { name: "Briefing da empresa" })).toBeNull();
    expect(screen.queryByText("Uma informação para a conversa anterior.")).toBeNull();
    expect(input.value).toBe("");
    expect(remove.disabled).toBe(true);
    expect(within(screen.getByRole("region", { name: "Resumo" })).getAllByRole("img", { name: /^Pendente:/ })).toHaveLength(6);
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: "Uma nova empresa para configurar." } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar resposta" }));
    await waitFor(() => expect(mocks.turn).toHaveBeenCalledTimes(2));
    expect(mocks.turn).toHaveBeenLastCalledWith({
      confirmedDraft: EMPTY_TENANT_CONFIG_DRAFT,
      confirmedDeferredFields: [],
      messages: [{ role: "user", content: "Uma nova empresa para configurar." }],
    });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each(["error", "rejection"])("retains all state after a deletion %s and permits retry", async (failure) => {
    if (failure === "error") mocks.clear.mockResolvedValueOnce({ ok: false, error: "Serviço indisponível." });
    else mocks.clear.mockRejectedValueOnce(new Error("offline"));
    const { input, remove } = renderForm();
    const briefing = screen.getByRole("region", { name: "Briefing da empresa" });
    const originalNarrative = briefing.textContent;
    fireEvent.change(input, { target: { value: "Uma correção ainda não enviada." } });
    fireEvent.click(remove);
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir tudo" }));
    await within(dialog).findByRole("alert");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Excluir tudo" })).toHaveProperty("disabled", false));
    expect(briefing.textContent).toBe(originalNarrative);
    expect(input.value).toBe("Uma correção ainda não enviada.");
    expect(mocks.refresh).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir tudo" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.clear).toHaveBeenCalledTimes(2);
  });

  it("disables deletion while the context and conversation are empty", () => {
    const { remove } = renderForm(EMPTY_TENANT_CONFIG_DRAFT);
    expect(remove.disabled).toBe(true);
    fireEvent.click(remove);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mocks.clear).not.toHaveBeenCalled();
  });
});
