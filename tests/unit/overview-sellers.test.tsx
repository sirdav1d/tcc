import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OverviewSellers } from "@/components/admin/overview-sellers";
import { selectOption } from "./support/select";

const sellers = Array.from({ length: 8 }, (_, index) => ({
  id: `seller-${index}`, name: `Vendedor ${index}`, currentLevel: 2,
  attempts: index, averageMessages: index ? 6 : null, averageActiveMs: index ? 90000 : null, winRate: index ? 50 : null,
  lastTrainingAt: index ? `2026-06-${String(index + 1).padStart(2, "0")}T13:00:00Z` : null,
}));

beforeEach(() => { HTMLElement.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("overview seller interactions", () => {
  it("paginates the real roster without duplicating or dropping sellers", () => {
    render(<OverviewSellers sellers={sellers} />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    expect(within(table).queryByText("Vendedor 0")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("Vendedor 0")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Próxima" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(within(table).getByText("Vendedor 7")).toBeTruthy();
  });

  it("shows each seller's average messages as a numeric cell and in the details", () => {
    render(<OverviewSellers sellers={sellers} />);
    const row = within(screen.getByRole("table")).getByText("Vendedor 7").closest("tr")!;
    expect(within(row).getByRole("cell", { name: "6" })).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: "Ver desempenho de Vendedor 7" }));
    expect(within(screen.getByRole("dialog")).getByText("6", { selector: "dd" })).toBeTruthy();
  });

  it("resets pagination when sorting and opens the selected seller's details", async () => {
    render(<OverviewSellers sellers={sellers} />);
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    await selectOption(screen.getByRole("combobox"), "Nome");
    expect(screen.getByRole("button", { name: "Anterior" })).toHaveProperty("disabled", true);
    const names = within(screen.getByRole("table")).getAllByRole("row").slice(1).map((row) => row.textContent);
    expect(names[0]).toContain("Vendedor 0");
    fireEvent.click(screen.getByRole("button", { name: "Ver desempenho de Vendedor 0" }));
    expect(screen.getByRole("dialog", { name: "Vendedor 0" })).toBeTruthy();
    expect(within(screen.getByRole("dialog")).getByRole("status")).toBeTruthy();
    expect(within(screen.getByRole("dialog")).queryByText("Treinos avaliados", { selector: "dt" })).toBeNull();
  });
});
