import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SellerDirectory } from "@/components/admin/seller-directory";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import type { Seller } from "@/types/sellers";

const mocks = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), remove: vi.fn(), refresh: vi.fn() }));
vi.mock("@/actions/sellers", () => ({ createSellerAction: mocks.create, updateSellerAction: mocks.update, removeSellerAction: mocks.remove }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
const range = parseAnalyticsDateRange({}, new Date("2026-10-22T12:00:00Z"));
const seller: Seller = { id: "00000000-0000-4000-8000-000000000001", name: "Ana Martins", email: "ana@example.test", currentLevel: 2, attempts: 4, averageMessages: 6, averageActiveMs: 90000, winRate: 50, lastTrainingAt: null, overall: null };

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });

it.each([0, 4])("shows the appropriate performance state for %s training attempts", async (attempts) => {
  render(<SellerDirectory sellers={[{ ...seller, attempts, winRate: 0 }]} range={range} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Ações de Ana Martins" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Ver vendedor" }));
  const dialog = within(await screen.findByRole("dialog"));
  if (attempts === 0) {
    expect(dialog.getByRole("status")).toBeTruthy();
    expect(dialog.queryByText("Treinos", { selector: "dt" })).toBeNull();
  } else {
    expect(dialog.queryByRole("status")).toBeNull();
    expect(dialog.getByText("Treinos", { selector: "dt" }).nextElementSibling?.textContent).toBe("4");
    expect(dialog.getAllByText("0%", { selector: "dd" })).toHaveLength(1);
    expect(dialog.getByText("6", { selector: "dd" })).toBeTruthy();
  }
  expect(dialog.getByRole("button", { name: "Editar vendedor" })).toBeTruthy();
});

it.each([
  ["with training in the period", 4, { score: 82, band: "consistent" as const }, "82"],
  ["without training in the period", 0, { score: 45, band: "developing" as const }, "45"],
  ["below the minimum sample", 4, null, null],
])("shows the overall of the whole history %s", async (_, attempts, overall, score) => {
  render(<SellerDirectory sellers={[{ ...seller, attempts, overall }]} range={range} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Ações de Ana Martins" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Ver vendedor" }));
  const section = within(within(await screen.findByRole("dialog")).getByRole("region", { name: "Overall" }));
  expect(section.queryByRole("meter")?.getAttribute("aria-valuenow") ?? null).toBe(score);
});

it("opens creation from an empty directory and keeps the submitted data when registration fails", async () => {
  mocks.create.mockResolvedValue({ ok: false, error: "Convite não enviado.", fieldErrors: { email: "Endereço indisponível." } });
  render(<SellerDirectory sellers={[]} range={range} />);
  fireEvent.click(screen.getByRole("button", { name: "Cadastrar vendedor" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Nome completo"), { target: { value: "Mariana Souza" } });
  const email = within(dialog).getByLabelText("E-mail") as HTMLInputElement;
  fireEvent.change(email, { target: { value: "mariana@example.test" } });
  fireEvent.submit(within(dialog).getByRole("form"));
  await within(dialog).findByRole("alert");
  expect(email.value).toBe("mariana@example.test");
  expect(email.getAttribute("aria-invalid")).toBe("true");
  expect(screen.queryByRole("table")).toBeNull();
});

it("updates an empty directory after creation using the shared dialog", async () => {
  mocks.create.mockResolvedValueOnce({ ok: true, mode: "persisted", seller: { id: seller.id, name: seller.name, email: seller.email } });
  render(<SellerDirectory sellers={[]} range={range} />);
  fireEvent.click(screen.getByRole("button", { name: "Cadastrar vendedor" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Nome completo"), { target: { value: seller.name } });
  fireEvent.change(dialog.getByLabelText("E-mail"), { target: { value: seller.email } });
  fireEvent.submit(dialog.getByRole("form"));
  await screen.findByRole("button", { name: "Ações de Ana Martins" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mocks.create).toHaveBeenCalledOnce();
  expect(mocks.refresh).not.toHaveBeenCalled();
});

it("searches by name without changing the roster", () => {
  render(<SellerDirectory sellers={[seller]} range={range} />);
  const search = screen.getByRole("textbox", { name: "Buscar por nome" });
  fireEvent.change(search, { target: { value: "outro" } });
  expect(screen.queryByRole("button", { name: "Ações de Ana Martins" })).toBeNull();
  fireEvent.change(search, { target: { value: "ana" } });
  expect(screen.getByRole("button", { name: "Ações de Ana Martins" })).toBeTruthy();
});
it("blocks new invitations at five sellers and frees a slot when the roster shrinks", () => {
  const sellers = Array.from({ length: 5 }, (_, index) => ({ ...seller, id: `seller-${index}` }));
  const { rerender } = render(<SellerDirectory sellers={sellers} range={range} />);
  expect((screen.getByRole("button", { name: "Novo vendedor" }) as HTMLButtonElement).disabled).toBe(true);
  rerender(<SellerDirectory sellers={sellers.slice(0, 4)} range={range} />);
  expect((screen.getByRole("button", { name: "Novo vendedor" }) as HTMLButtonElement).disabled).toBe(false);
});
it("keeps the seller email disabled and excludes it from an update", async () => {
  mocks.update.mockResolvedValue({ ok: true, mode: "demo", seller: { id: seller.id, name: "Ana Clara" } });
  render(<SellerDirectory sellers={[seller]} range={range} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Ações de Ana Martins" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Editar vendedor" }));
  const dialog = await screen.findByRole("dialog");
  expect((within(dialog).getByLabelText("E-mail") as HTMLInputElement).disabled).toBe(true);
  fireEvent.change(within(dialog).getByLabelText("Nome completo"), { target: { value: "Ana Clara" } });
  fireEvent.submit(within(dialog).getByRole("form"));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ id: seller.id, fullName: "Ana Clara" }));
});
it.each(["persisted", "demo"] as const)("can resume an existing invitation at capacity without allowing another seller in %s mode", async (mode) => {
  const sellers = Array.from({ length: 5 }, (_, index) => ({ ...seller, id: `seller-${index}`, email: `seller${index}@example.test`, name: `Pessoa ${index}` }));
  mocks.create.mockResolvedValue({ ok: true, mode, seller: { id: mode === "demo" ? "new-demo-id" : sellers[4].id, name: sellers[4].name, email: sellers[4].email } });
  render(<SellerDirectory sellers={sellers} range={range} />);
  fireEvent.click(screen.getByRole("button", { name: "Retomar convite" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Nome completo"), { target: { value: sellers[4].name } });
  fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: "new@example.test" } });
  fireEvent.submit(within(dialog).getByRole("form"));
  expect(mocks.create).not.toHaveBeenCalled();
  fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: sellers[4].email } });
  fireEvent.submit(within(dialog).getByRole("form"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(mocks.create).toHaveBeenCalledWith({ fullName: sellers[4].name, email: sellers[4].email });
  expect(screen.getAllByRole("button", { name: /^Ações de Pessoa/ })).toHaveLength(5);
});

it("lets the server resume an invitation when its profile is already in the roster", async () => {
  mocks.create.mockResolvedValue({ ok: true, mode: "persisted", seller: { id: seller.id, name: seller.name, email: seller.email } });
  render(<SellerDirectory sellers={[seller]} range={range} />);
  fireEvent.click(screen.getByRole("button", { name: "Novo vendedor" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Nome completo"), { target: { value: seller.name } });
  fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: seller.email } });
  fireEvent.submit(within(dialog).getByRole("form"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(mocks.create).toHaveBeenCalledWith({ fullName: seller.name, email: seller.email });
  expect(screen.getAllByRole("button", { name: "Ações de Ana Martins" })).toHaveLength(1);
});

it("reflects a refreshed roster in the same date range", () => {
  const { rerender } = render(<SellerDirectory sellers={[seller]} range={range} />);
  rerender(<SellerDirectory sellers={[{ ...seller, name: "Ana Clara Martins" }]} range={range} />);
  expect(screen.getByRole("button", { name: "Ações de Ana Clara Martins" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Ações de Ana Martins" })).toBeNull();
});

it("requires explicit confirmation and retains the seller when removal fails", async () => {
  mocks.remove.mockResolvedValue({ ok: false, error: "Sem acesso." });
  render(<SellerDirectory sellers={[seller]} range={range} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Ações de Ana Martins" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir vendedor" }));
  expect(mocks.remove).not.toHaveBeenCalled();
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Excluir vendedor" }));
  await within(dialog).findByRole("alert");
  expect(mocks.remove).toHaveBeenCalledWith({ id: seller.id });
  await waitFor(() => expect((within(dialog).getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.getByRole("button", { name: "Ações de Ana Martins" })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("button", { name: "Ações de Ana Martins" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir vendedor" }));
  expect(within(await screen.findByRole("alertdialog")).queryByRole("alert")).toBeNull();
  expect(mocks.remove).toHaveBeenCalledOnce();
});
