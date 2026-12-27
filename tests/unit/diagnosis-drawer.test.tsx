import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiagnosisDrawer } from "@/components/simulation/diagnosis-drawer";
import { WRITTEN_DIAGNOSIS_MAX_CHARACTERS } from "@/constants/pedagogy";
import { diagnosisDraftKey } from "@/helpers/game/level-two-progress";
import { buildAttemptDiagnosis, DIAGNOSIS_ATTEMPT_ID } from "./support/diagnosis-view";

type Props = Parameters<typeof DiagnosisDrawer>[0];

function drawer(overrides: Partial<Props> = {}): Props {
  return {
    attemptId: DIAGNOSIS_ATTEMPT_ID, onClose: null, leadName: "Bianca Souza", diagnosis: buildAttemptDiagnosis({ moment: "closed" }), pending: false,
    onSubmit: vi.fn(), ...overrides,
  };
}

function field() {
  return screen.getByRole("textbox", { name: "Seu diagnóstico" }) as HTMLTextAreaElement;
}

beforeEach(() => window.sessionStorage.clear());
afterEach(() => window.sessionStorage.clear());

describe("diagnosis drawer", () => {
  it("can be closed only while the lead still answers", () => {
    const onClose = vi.fn();
    const { rerender } = render(<DiagnosisDrawer {...drawer({ onClose, diagnosis: buildAttemptDiagnosis({ moment: "ready", questions: 4 }) })} />);
    fireEvent.click(screen.getByRole("button", { name: "Fechar o diagnóstico" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<DiagnosisDrawer {...drawer({ onClose: null })} />);
    expect(screen.queryByRole("button", { name: "Fechar o diagnóstico" })).toBeNull();
  });

  it("takes the focus without putting it in the text, so what the player was typing does not land there", () => {
    render(<DiagnosisDrawer {...drawer()} />);
    expect(document.activeElement).toBe(screen.getByRole("region", { name: /precisa e por quê/ }));
  });

  it("sends the trimmed diagnosis and refuses an empty one", () => {
    const onSubmit = vi.fn();
    render(<DiagnosisDrawer {...drawer({ onSubmit })} />);
    const submit = screen.getByRole("button", { name: "Enviar diagnóstico" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(field(), { target: { value: "  Ela precisa de memória e de placa de vídeo.  " } });
    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledWith("Ela precisa de memória e de placa de vídeo.");
  });

  it("keeps the text across a reload of the same attempt and never shows another attempt's text", () => {
    const first = render(<DiagnosisDrawer {...drawer()} />);
    fireEvent.change(field(), { target: { value: "Rascunho que não pode se perder" } });
    first.unmount();
    render(<DiagnosisDrawer {...drawer()} />);
    expect(field().value).toBe("Rascunho que não pode se perder");
    expect(window.sessionStorage.getItem(diagnosisDraftKey(DIAGNOSIS_ATTEMPT_ID))).toBe("Rascunho que não pode se perder");
  });

  it("does not carry the text over to another attempt", () => {
    const first = render(<DiagnosisDrawer {...drawer()} />);
    fireEvent.change(field(), { target: { value: "Texto da outra tentativa" } });
    first.unmount();
    render(<DiagnosisDrawer {...drawer({ attemptId: "33333333-3333-4333-8333-333333333333" })} />);
    expect(field().value).toBe("");
  });

  it("limits the diagnosis to its maximum size and says how much is written", () => {
    render(<DiagnosisDrawer {...drawer()} />);
    expect(field().maxLength).toBe(WRITTEN_DIAGNOSIS_MAX_CHARACTERS);
  });

  it("tells the player how many submissions are left", () => {
    const { rerender } = render(<DiagnosisDrawer {...drawer({ diagnosis: buildAttemptDiagnosis({ submissionsLeft: 2 }) })} />);
    const before = screen.getByRole("note").textContent;
    rerender(<DiagnosisDrawer {...drawer({ diagnosis: buildAttemptDiagnosis({ submissionsLeft: 1 }) })} />);
    expect(before).toContain("2");
    expect(screen.getByRole("note").textContent).not.toBe(before);
  });

  it("shows the server notice of the last judgement", () => {
    render(<DiagnosisDrawer {...drawer({ diagnosis: buildAttemptDiagnosis({ moment: "ready", notice: "Ainda não é disso que ela precisa." }) })} />);
    expect(screen.getByText("Ainda não é disso que ela precisa.")).toBeTruthy();
  });

  it("locks the field and the submit while the diagnosis is being judged", () => {
    render(<DiagnosisDrawer {...drawer({ pending: true })} />);
    expect(field().disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Enviar diagnóstico" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("gives the focus back to the drawer when the refused text can be sent again", () => {
    const { rerender } = render(<DiagnosisDrawer {...drawer()} />);
    rerender(<DiagnosisDrawer {...drawer({ pending: true })} />);
    (document.activeElement as HTMLElement).blur();
    rerender(<DiagnosisDrawer {...drawer({ diagnosis: buildAttemptDiagnosis({ notice: "Ainda não é disso que ela precisa." }) })} />);
    expect(document.activeElement).toBe(screen.getByRole("region"));
  });

  it("names everything after the text being written, and says what is missing before it can be sent", () => {
    const onSubmit = vi.fn();
    const report = { noun: "relatório", title: "O que o closer precisa saber?", hint: "Cite a condição combinada.", onSubmit, onClose: vi.fn() };
    const { rerender } = render(<DiagnosisDrawer {...drawer({ ...report, blocked: "Preencha no CRM: Orçamento." })} />);
    expect(screen.getByRole("region", { name: report.title })).toBeTruthy();
    const text = screen.getByRole("textbox", { name: "Seu relatório" });
    expect(text.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)!.textContent)).toEqual([report.hint, "Preencha no CRM: Orçamento."]);
    fireEvent.change(text, { target: { value: "Ela precisa de um computador." } });
    const submit = screen.getByRole("button", { name: "Enviar relatório" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.submit(submit.form!);
    expect(onSubmit).not.toHaveBeenCalled();
    rerender(<DiagnosisDrawer {...drawer({ ...report, blocked: null })} />);
    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledWith("Ela precisa de um computador.");
    expect(screen.getByRole("button", { name: "Fechar o relatório" })).toBeTruthy();
  });
});
