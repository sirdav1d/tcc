import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DiagnosisPanel } from "@/components/simulation/diagnosis-panel";
import { buildAttemptDiagnosis } from "./support/diagnosis-view";

const hints = [
  { topic: "frequência de uso", question: "Usa todo dia?" },
  { topic: "jogos", question: "Quais jogos engasgam?" },
];

describe("level two diagnosis panel", () => {
  it("shows which stages the lead has already covered, without counting the questions", () => {
    render(<DiagnosisPanel leadName="Bianca Souza" phase="simulation" diagnosis={buildAttemptDiagnosis({ questions: 3, stages: [{ id: "today", done: true }, { id: "obstacle", done: false }, { id: "goal", done: false }] })} />);
    expect(screen.queryByText(/pergunta/i)).toBeNull();
    const stages = within(screen.getByRole("list", { name: "Etapas do diagnóstico" })).getAllByRole("listitem");
    expect(stages.map((stage) => stage.getAttribute("data-done"))).toEqual(["true", "false", "false"]);
  });

  it("offers one idea at a time and moves to the next one on request", () => {
    render(<DiagnosisPanel leadName="Bianca" phase="simulation" diagnosis={buildAttemptDiagnosis({ hints })} />);
    expect(screen.getByText("Usa todo dia?", { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Outra ideia" }));
    expect(screen.getByText("Quais jogos engasgam?", { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Outra ideia" }));
    expect(screen.getByText("Usa todo dia?", { exact: false })).toBeTruthy();
  });

  it("never shows ideas in the challenge", () => {
    render(<DiagnosisPanel leadName="Bianca" phase="boss" diagnosis={buildAttemptDiagnosis({ hints })} />);
    expect(screen.queryByRole("button", { name: "Outra ideia" })).toBeNull();
    expect(screen.queryByText("Usa todo dia?", { exact: false })).toBeNull();
  });

  it("drops the ideas once the three stages are complete", () => {
    const stages = [{ id: "today" as const, done: true }, { id: "obstacle" as const, done: true }, { id: "goal" as const, done: true }];
    render(<DiagnosisPanel leadName="Bianca" phase="simulation" diagnosis={buildAttemptDiagnosis({ hints, stages, moment: "ready" })} />);
    expect(screen.queryByRole("button", { name: "Outra ideia" })).toBeNull();
  });

  it("starts over with the ideas of each new answer", () => {
    const panel = (questions: number, ideas: string[]) => <DiagnosisPanel leadName="Bianca" phase="simulation" diagnosis={buildAttemptDiagnosis({ questions })} ideas={ideas} />;
    const { rerender } = render(panel(1, ["Primeira?", "Segunda?"]));
    fireEvent.click(screen.getByRole("button", { name: "Outra ideia" }));
    expect(screen.getByText("Segunda?")).toBeTruthy();
    rerender(panel(2, ["Terceira?", "Quarta?"]));
    expect(screen.getByText("Terceira?")).toBeTruthy();
  });

  it("offers another idea only when there is another one", () => {
    render(<DiagnosisPanel leadName="Bianca" phase="simulation" diagnosis={buildAttemptDiagnosis()} ideas={["Única?"]} />);
    expect(screen.getByText("Única?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Outra ideia" })).toBeNull();
  });
});
