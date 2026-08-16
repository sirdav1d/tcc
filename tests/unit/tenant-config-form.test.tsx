import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractTenantConfigAction } from "@/actions/onboarding";
import { saveTenantConfigAction } from "@/actions/tenant-config";
import { TenantConfigForm } from "@/components/admin/tenant-config-form";
import type { TenantConfig } from "@/types/domain";

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

vi.mock("@/actions/onboarding", () => ({
  extractTenantConfigAction: vi.fn(),
}));

vi.mock("@/actions/tenant-config", () => ({
  saveTenantConfigAction: vi.fn(),
}));

vi.mock("@/components/admin/tenant-config-editor", () => ({
  TenantConfigEditor: ({ config, isPending, onChange, onSave }: {
    config: TenantConfig;
    isPending: boolean;
    onChange: (config: TenantConfig) => void;
    onSave: () => void;
  }) => (
    <section>
      <output data-config={JSON.stringify(config)} />
      <button
        disabled={isPending}
        onClick={() => onChange({ ...config, market: "edited-market" })}
        type="button"
      />
      <button disabled={isPending} onClick={onSave} type="button" />
    </section>
  ),
}));

const extractTenantConfigActionMock = vi.mocked(extractTenantConfigAction);
const saveTenantConfigActionMock = vi.mocked(saveTenantConfigAction);

const initialConfig: TenantConfig = {
  id: "config-1",
  tenantId: "tenant-1",
  salesFramework: "SPIN Selling",
  idealCustomerProfile: "Empresas B2B com SDRs",
  productPainPoints: ["Rampagem lenta"],
  commonObjections: ["Sem orçamento"],
  averageTicket: 50000,
  market: "SaaS",
  decisionCriteria: ["ROI"],
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function renderedConfig() {
  return JSON.parse(screen.getByRole("status").getAttribute("data-config") ?? "{}") as TenantConfig;
}

function controls() {
  const [extract, edit, save] = screen.getAllByRole("button");
  return {
    extract: extract as HTMLButtonElement,
    edit: edit as HTMLButtonElement,
    save: save as HTMLButtonElement,
  };
}

afterEach(() => {
  extractTenantConfigActionMock.mockReset();
  saveTenantConfigActionMock.mockReset();
  refreshMock.mockReset();
});

describe("TenantConfigForm", () => {
  it("enables extraction only after a brief reaches the minimum meaningful length", () => {
    render(<TenantConfigForm initialConfig={initialConfig} />);
    const brief = screen.getByRole("textbox");
    const { extract } = controls();

    fireEvent.change(brief, { target: { value: "a".repeat(19) } });
    expect(extract.disabled).toBe(true);

    fireEvent.change(brief, { target: { value: "a".repeat(20) } });
    expect(extract.disabled).toBe(false);
  });

  it("merges an extracted configuration and refreshes the route once", async () => {
    const extractedConfig = {
      salesFramework: "MEDDICC",
      market: "Enterprise SaaS",
    } satisfies Partial<TenantConfig>;
    extractTenantConfigActionMock.mockResolvedValue({
      ok: true,
      config: extractedConfig as TenantConfig,
      persistence: { config: initialConfig, mode: "persisted", auditId: "audit-1" },
    });
    render(<TenantConfigForm initialConfig={initialConfig} />);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "a".repeat(20) } });
    fireEvent.click(controls().extract);

    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
    expect(renderedConfig()).toEqual({ ...initialConfig, ...extractedConfig });
  });

  it("preserves configuration and avoids a refresh when extraction fails", async () => {
    extractTenantConfigActionMock.mockResolvedValue({ ok: false, error: "failed" });
    render(<TenantConfigForm initialConfig={initialConfig} />);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "a".repeat(20) } });
    fireEvent.click(controls().extract);

    await waitFor(() => {
      expect(extractTenantConfigActionMock).toHaveBeenCalledTimes(1);
    });
    expect(renderedConfig()).toEqual(initialConfig);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("saves the edited configuration and refreshes only after a successful save", async () => {
    saveTenantConfigActionMock.mockResolvedValue({
      ok: true,
      config: initialConfig,
      mode: "persisted",
      auditId: "audit-1",
    });
    render(<TenantConfigForm initialConfig={initialConfig} />);

    fireEvent.click(controls().edit);
    fireEvent.click(controls().save);

    await waitFor(() => {
      expect(saveTenantConfigActionMock).toHaveBeenCalledWith({
        ...initialConfig,
        market: "edited-market",
      });
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    saveTenantConfigActionMock.mockResolvedValue({ ok: false, error: "failed" });
    fireEvent.click(controls().save);

    await waitFor(() => {
      expect(saveTenantConfigActionMock).toHaveBeenCalledTimes(2);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
