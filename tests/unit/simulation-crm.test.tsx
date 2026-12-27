import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationCrm } from "@/components/simulation/simulation-crm";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { HANDOFF_FIELDS } from "@/helpers/game/handoff";
import { buildCrmState } from "./support/simulation";

type Model = Parameters<typeof SimulationCrm>[0]["model"];
const model = (overrides: Partial<Model> = {}): Model => ({
  crm: buildCrmState({ company: "Empresa antiga", nextStep: "Ligar", scheduledAt: "2026-12-30T10:00" }), pending: false, saving: false, error: null, conflicts: [], locked: null,
  onRetry: vi.fn(), onResolveConflict: vi.fn(), onFieldBlur: vi.fn(), onFieldChange: vi.fn(), ...overrides,
});
const fields = () => screen.getAllByRole("textbox") as HTMLInputElement[];

describe("the CRM of level five", () => {
  it("asks for the six fields of the handoff, in order, each one with its label, and for nothing else", () => {
    render(<SimulationCrm model={model()} />);
    expect(fields().map(({ name }) => name)).toEqual(HANDOFF_FIELDS);
    for (const field of HANDOFF_FIELDS) expect(screen.getByLabelText(getCrmFieldLabel(field, 5))).toBeTruthy();
    expect(screen.queryByDisplayValue("Empresa antiga")).toBeNull();
    expect(document.querySelector("input[type=datetime-local]")).toBeNull();
  });

  it("tells each edit and the end of the edit by its field", () => {
    const current = model();
    render(<SimulationCrm model={current} />);
    const budget = screen.getByLabelText(getCrmFieldLabel("budget", 5));
    fireEvent.change(budget, { target: { value: "R$ 1.500" } });
    fireEvent.blur(budget);
    expect(current.onFieldChange).toHaveBeenCalledWith("budget", "R$ 1.500");
    expect(current.onFieldBlur).toHaveBeenCalled();
  });

  it("locks every field and says why", () => {
    render(<SimulationCrm model={model({ pending: true, locked: "O relatório está sendo conferido." })} />);
    expect(fields().every(({ disabled }) => disabled)).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("O relatório está sendo conferido.");
  });
});
