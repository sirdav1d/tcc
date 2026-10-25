import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { isLevelZeroCrmValueValid } from "@/helpers/game/level-zero";
import { buildLevelZeroMaterial } from "@/helpers/game/level-zero-examples";
import { LEVEL_ZERO_LEAD_FIELDS } from "@/constants/level-zero";
import { logisticsExample } from "./support/level-zero-examples";
import { advanceToLevelZeroCrmForm } from "./support/level-zero-ui";

vi.mock("@/actions/onboarding", () => ({
  prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })),
}));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

async function openCrm() {
  render(<LevelZeroWorkspace onComplete={vi.fn()} />);
  await advanceToLevelZeroCrmForm();
}

describe("CRM briefing and prefilled record", () => {
  it.each([
    ["", false], ["   ", false], ["ab", false], ["abc", true],
    ["  abc  ", true], ["a".repeat(5000), true], ["a".repeat(5001), false],
  ])("validates the existing CRM length boundaries for case %#", (value, valid) => {
    expect(isLevelZeroCrmValueValid(value as string)).toBe(valid);
  });

  it("prefills every field from its linked briefing evidence and allows immediate continuation", async () => {
    await openCrm();
    const expected = buildLevelZeroMaterial(logisticsExample).crmDraft;
    expect(screen.getAllByRole("textbox")).toHaveLength(7);
    for (const { field, label } of LEVEL_ZERO_LEAD_FIELDS) {
      const input = screen.getByRole("textbox", { name: label });
      expect(input).toHaveProperty("value", expected[field]);
      const evidence = document.getElementById(input.getAttribute("aria-describedby")!);
      expect(evidence?.textContent?.trim()).toBeTruthy();
      expect(evidence?.getAttribute("data-field")).toBe(field);
    }
    const briefing = screen.getByTestId("crm-briefing");
    for (const fact of Object.values(logisticsExample)) expect(briefing.textContent).toContain(fact);
    fireEvent.click(screen.getByRole("button", { name: "Praticar BANT" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("combobox")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Conferir resposta" })).toHaveProperty("disabled", true);
  });

  it("highlights only briefing text present in the linked CRM field", () => {
    const { briefing, crmDraft } = buildLevelZeroMaterial(logisticsExample);
    for (const segment of briefing.flat()) {
      if (typeof segment === "string") continue;
      const highlights = segment.parts.flatMap((part) => typeof part === "string" ? [] : [part.highlight]);
      expect(highlights.length).toBeGreaterThan(0);
      for (const highlight of highlights) expect(crmDraft[segment.field].toLowerCase()).toContain(highlight.toLowerCase());
    }
  });

  it("preserves edits and the original briefing while navigating between explanations", async () => {
    await openCrm();
    fireEvent.change(screen.getByRole("textbox", { name: "Empresa" }), { target: { value: "Empresa corrigida" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", "Empresa corrigida");
    expect(screen.getByTestId("crm-briefing").textContent).toContain(logisticsExample.company);
    fireEvent.click(screen.getByRole("button", { name: "Praticar BANT" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", "Empresa corrigida");
  });

  it("blocks continuation when an edited field is incomplete and preserves the other values", async () => {
    await openCrm();
    const company = screen.getByRole("textbox", { name: "Empresa" });
    const next = screen.getByRole("button", { name: "Praticar BANT" });
    fireEvent.change(company, { target: { value: "" } });
    expect(next).toHaveProperty("disabled", true);
    fireEvent.click(next);
    expect(company).toBeTruthy();
    fireEvent.change(company, { target: { value: "Empresa corrigida" } });
    expect(next).toHaveProperty("disabled", false);
    expect(screen.getByRole("textbox", { name: "Próximo passo" })).toHaveProperty("value", buildLevelZeroMaterial(logisticsExample).crmDraft.nextStep);
  });
});
