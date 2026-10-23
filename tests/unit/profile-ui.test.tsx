import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  updateProfileNameAction,
  updateProfilePasswordAction,
  updateProfileTokenLimitAction,
} from "@/actions/profile";
import { ProfileForms } from "@/components/profile/profile-forms";
import { PersonalAiUsage } from "@/components/profile/personal-ai-usage";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

vi.mock("@/actions/profile", () => ({
  updateProfileNameAction: vi.fn(),
  updateProfilePasswordAction: vi.fn(),
  updateProfileTokenLimitAction: vi.fn(),
}));

const actions = {
  name: vi.mocked(updateProfileNameAction),
  password: vi.mocked(updateProfilePasswordAction),
  limit: vi.mocked(updateProfileTokenLimitAction),
};

const report: PersonalAiUsageReport = {
  period: { start: "2026-09-01T03:00:00Z", end: "2026-10-01T03:00:00Z", renewsAt: "2026-10-01T03:00:00Z" },
  monthlyTokenLimit: 10_000,
  totalTokens: 2_500,
  remainingTokens: 7_500,
  estimatedCostUsd: 0.25,
  hasUnknownCosts: false,
  ttfbP95Ms: 320,
  daily: [{ date: "2026-09-06", tokens: 2_500 }],
  records: [{
    id: "11111111-1111-4111-8111-111111111111",
    createdAt: "2026-09-06T12:00:00Z",
    model: "test-model",
    activity: "simulation",
    promptTokens: 1_000,
    completionTokens: 1_500,
    totalTokens: 2_500,
    estimatedCostUsd: 0.25,
    ttfbMs: 320,
  }],
  totalRecords: 21,
  page: 1,
  pageSize: 20,
  pendingAttempts: 1,
  activeAttempts: 1,
};

afterEach(() => vi.clearAllMocks());

describe("profile UI", () => {
  it("submits independent personal data and password payloads while keeping email read-only", async () => {
    actions.name.mockResolvedValue({ ok: true });
    actions.password.mockResolvedValue({ ok: true });
    render(<ProfileForms demoMode={false} email="sdr@example.com" fullName="Pessoa SDR" />);

    const email = screen.getByRole("textbox", { name: "E-mail" }) as HTMLInputElement;
    expect(email.readOnly).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Nome" }), { target: { value: "Novo nome" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Dados pessoais" })).getByRole("button"));

    await waitFor(() => expect(actions.name).toHaveBeenCalledWith({ fullName: "Novo nome" }));

    fireEvent.change(screen.getByLabelText("Senha atual"), { target: { value: "old-password" } });
    fireEvent.change(screen.getByLabelText("Nova senha"), { target: { value: "new-password" } });
    fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "new-password" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Senha" })).getByRole("button", { name: "Alterar senha" }));

    await waitFor(() => expect(actions.password).toHaveBeenCalledWith({
      currentPassword: "old-password",
      password: "new-password",
      confirmation: "new-password",
    }));
  });

  it("keeps profile forms usable when the usage report is unavailable", () => {
    render(<>
      <ProfileForms demoMode={false} email="sdr@example.com" fullName="Pessoa SDR" />
      <PersonalAiUsage demoMode={false} report={null} reportError="unavailable" />
    </>);

    expect(screen.getAllByRole("form")).toHaveLength(2);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("application")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("renders real usage, activity state and pagination without fabricating rows", () => {
    actions.limit.mockResolvedValue({ ok: true });
    render(<PersonalAiUsage demoMode={false} report={report} reportError={null} />);

    expect(screen.getByRole("application")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Próxima página" }).getAttribute("href")).toBe("/perfil?page=2");
  });

  it("treats an empty limit as unlimited and zero as an explicit block", async () => {
    actions.limit.mockResolvedValue({ ok: true });
    const { rerender } = render(<PersonalAiUsage demoMode={false} report={{ ...report, monthlyTokenLimit: null, remainingTokens: null }} reportError={null} />);
    const limitForm = screen.getByRole("form", { name: "Limite mensal" });
    fireEvent.click(within(limitForm).getByRole("button"));
    await waitFor(() => expect(actions.limit).toHaveBeenLastCalledWith({ monthlyTokenLimit: null }));

    rerender(<PersonalAiUsage demoMode={false} report={{ ...report, monthlyTokenLimit: 0, remainingTokens: 0 }} reportError={null} />);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Limite mensal de tokens" }), { target: { value: "0" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Limite mensal" })).getByRole("button"));
    await waitFor(() => expect(actions.limit).toHaveBeenLastCalledWith({ monthlyTokenLimit: 0 }));
  });

  it("labels successful demo submissions as non-persistent", async () => {
    actions.name.mockResolvedValue({ ok: true });
    render(<ProfileForms demoMode email="sdr@example.com" fullName="Pessoa SDR" />);

    fireEvent.click(within(screen.getByRole("form", { name: "Dados pessoais" })).getByRole("button"));

    await waitFor(() => expect(within(screen.getByRole("form", { name: "Dados pessoais" })).getByRole("status")).toBeTruthy());
    expect(within(screen.getByRole("form", { name: "Dados pessoais" })).getByRole("status").textContent).toMatch(/não (foi )?salv/i);
  });

  it("labels a successful demo limit submission as non-persistent", async () => {
    actions.limit.mockResolvedValue({ ok: true });
    render(<PersonalAiUsage demoMode report={report} reportError={null} />);

    fireEvent.click(within(screen.getByRole("form", { name: "Limite mensal" })).getByRole("button"));

    await waitFor(() => expect(within(screen.getByRole("form", { name: "Limite mensal" })).getByRole("status")).toBeTruthy());
    expect(within(screen.getByRole("form", { name: "Limite mensal" })).getByRole("status").textContent).toMatch(/não (foi )?salv/i);
  });
});
