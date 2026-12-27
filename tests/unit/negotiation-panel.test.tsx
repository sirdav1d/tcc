import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NegotiationPanel } from "@/components/simulation/negotiation-panel";
import { buildNegotiationPanel } from "@/helpers/game/level-three-progress";
import { buildAttemptNegotiation } from "./support/attempt-negotiation";

const stagesWith = (...done: Array<"acknowledge" | "reason" | "answer">) => ["acknowledge", "reason", "answer"].map((id) => ({ id: id as "acknowledge" | "reason" | "answer", done: done.includes(id as "acknowledge") }));

describe("level three negotiation panel", () => {
  it("mostra condições e etapas, com a pronta marcada, e deixa a proposta para a conversa", () => {
    const negotiation = buildAttemptNegotiation({ stages: stagesWith("acknowledge") });
    render(<NegotiationPanel leadName="Bianca Souza" phase="simulation" negotiation={negotiation} />);
    expect(screen.queryByText(/notebook para edição/i)).toBeNull();
    const conditions = within(screen.getByRole("list", { name: "Condições da empresa" })).getAllByRole("listitem");
    expect(conditions.map((item) => item.textContent)).toEqual(negotiation.conditions.map((condition) => condition.text));
    const stages = within(screen.getByRole("list", { name: "Etapas da negociação" })).getAllByRole("listitem");
    expect(stages.map((stage) => stage.getAttribute("data-done"))).toEqual(["true", "false", "false"]);
  });

  it("oferece a ideia do caso antes do motivo e, depois dele, deixa a resposta sem ideia", () => {
    const { unmount } = render(<NegotiationPanel leadName="Bianca" phase="simulation" negotiation={buildAttemptNegotiation()} />);
    expect(screen.getByText("Entendo, é um valor que pesa mesmo.")).toBeTruthy();
    unmount();
    const answering = buildAttemptNegotiation({ stages: stagesWith("acknowledge", "reason") });
    render(<NegotiationPanel leadName="Bianca" phase="simulation" negotiation={answering} />);
    expect(screen.queryByRole("button", { name: "Outra ideia" })).toBeNull();
    expect(screen.queryByText("Entendo, é um valor que pesa mesmo.")).toBeNull();
    expect(buildNegotiationPanel(answering, "simulation").answering).toBe(true);
  });

  it("alterna as ideias da conversa e não mostra ideia no desafio", () => {
    const { unmount } = render(<NegotiationPanel leadName="Bianca" phase="simulation" negotiation={buildAttemptNegotiation()} ideas={["Primeira?", "Segunda?"]} />);
    expect(screen.getByText("Primeira?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Outra ideia" }));
    expect(screen.getByText("Segunda?")).toBeTruthy();
    unmount();
    render(<NegotiationPanel leadName="Bianca" phase="boss" negotiation={buildAttemptNegotiation()} ideas={["Primeira?"]} />);
    expect(screen.queryByText("Primeira?")).toBeNull();
    expect(screen.queryByText("Entendo, é um valor que pesa mesmo.")).toBeNull();
  });

  it("mostra só as três etapas pendentes quando não há caso", () => {
    render(<NegotiationPanel leadName="Bianca" phase="simulation" negotiation={null} />);
    expect(screen.queryByRole("list", { name: "Condições da empresa" })).toBeNull();
    const stages = within(screen.getByRole("list", { name: "Etapas da negociação" })).getAllByRole("listitem");
    expect(stages.map((stage) => stage.getAttribute("data-done"))).toEqual(["false", "false", "false"]);
  });
});
