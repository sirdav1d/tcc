import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SalePanel } from "@/components/simulation/sale-panel";
import { buildSaleAttempt } from "./support/attempt";
import type { AttemptView } from "@/types/simulation";

const panel = (attempt: AttemptView, ideas: string[] | null = null) => (
  <SalePanel sale={attempt.sale ?? null} leadName="Renata Lima" phase={attempt.phase} support={attempt.phase === "boss" ? "independent" : "guided"} checklist={attempt.checklist}
    questionsLeft={null} vagueFactId={null} diagnosis={attempt.diagnosis ?? null} negotiation={attempt.negotiation ?? null} ideas={ideas} />
);
const lists = () => screen.getAllByRole("list").map((list) => list.getAttribute("aria-label"));
const moments = () => within(screen.getByRole("list", { name: "Momentos da conversa" })).getAllByRole("listitem");

describe("level four sale panel", () => {
  it.each([
    ["profile", 0, ["Critérios do ICP"]],
    ["problem", 1, ["Etapas do diagnóstico"]],
    ["offer", 2, ["Condições da empresa", "Etapas da negociação"]],
  ] as const)("in the moment %s, marks it as the current step, the earlier ones as done, and shows only its content", (moment, current, content) => {
    render(panel(buildSaleAttempt(moment)));
    expect(moments().map((item) => item.getAttribute("aria-current"))).toEqual([0, 1, 2].map((index) => index === current ? "step" : null));
    expect(moments().map((item) => item.getAttribute("data-done"))).toEqual([0, 1, 2].map((index) => String(index < current)));
    expect(lists()).toEqual(["Momentos da conversa", ...content]);
  });

  it("starts at the first moment, with the pending criteria, while the lead has not opened", () => {
    render(panel(buildSaleAttempt("profile", null, { sale: null, checklist: [{ id: "segment", label: "Segmento", state: "pending" }] })));
    expect(moments()[0].getAttribute("aria-current")).toBe("step");
    expect(within(screen.getByRole("list", { name: "Critérios do ICP" })).getAllByRole("listitem")).toHaveLength(1);
  });

  it("offers one idea at a time in the simulation and none in the challenge", () => {
    const { unmount } = render(panel(buildSaleAttempt("problem"), ["Primeira?", "Segunda?"]));
    expect(screen.queryByText("Segunda?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Outra ideia" }));
    expect(screen.getByText("Segunda?")).toBeTruthy();
    unmount();
    for (const moment of ["profile", "problem", "offer"] as const) {
      const challenge = render(panel(buildSaleAttempt(moment, null, { phase: "boss" }), ["Primeira?"]));
      expect(challenge.container.textContent).not.toMatch(/\?/);
      expect(screen.queryByRole("button")).toBeNull();
      challenge.unmount();
    }
  });

  it("does not ask for a written diagnosis once the two stages are covered", () => {
    const covered = buildSaleAttempt("problem", "send-offer");
    render(panel({ ...covered, diagnosis: { ...covered.diagnosis!, moment: "ready" } }));
    const region = screen.getByRole("list", { name: "Etapas do diagnóstico" }).parentElement!;
    expect(region.querySelectorAll("p")).toHaveLength(1);
  });
});
