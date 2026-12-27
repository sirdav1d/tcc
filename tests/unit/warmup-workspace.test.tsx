import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { WarmupWorkspace } from "@/components/simulation/warmup-workspace";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { WARMUPS } from "@/constants/warmups";
import { buildLevelTwoMaterialView } from "@/helpers/game/level-two-material";
import type { UserJourney } from "@/types/domain";
import { buildJourney } from "./support/simulation";
import { companyMaterial } from "./support/level-two-material";

const submit = vi.hoisted(() => vi.fn());
vi.mock("@/actions/game", () => ({ submitWarmupAction: submit }));
vi.mock("@/actions/level-two-material", () => ({ loadLevelTwoMaterialAction: vi.fn(() => new Promise(() => {})) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => vi.resetAllMocks());

const RIGHT: Record<string, string> = { "n1-fit": "investigate", "n1-flag": "exclude", "n1-decision": "disqualify" };
const journey = buildJourney({ currentLevel: 1, phase: "warmup", version: 3 });
const completed: UserJourney = { ...journey, version: 4, warmupCompletedLevels: [1] };

// Grades like the server: every situation without the right answer stays in incorrectIds.
function gradeAnswers() {
  submit.mockImplementation(async ({ answers }: { answers: Record<string, string> }) => {
    const incorrectIds = WARMUPS[1].map(({ id }) => id).filter((id) => answers[id] !== RIGHT[id]);
    return { ok: true, grade: { complete: incorrectIds.length === 0, incorrectIds }, explanations: { "n1-fit": "Explicação 1", "n1-flag": "Explicação 2", "n1-decision": "Explicação 3" }, journey: incorrectIds.length ? journey : completed };
  });
}
const option = (index: number, id: string) => screen.getByRole("radio", { name: WARMUPS[1][index].options.find((item) => item.id === id)!.label });
const button = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement | null;
async function answer(index: number, id: string) {
  fireEvent.click(option(index, id));
  fireEvent.click(button("Conferir resposta")!);
  await screen.findByRole("status");
  await waitFor(() => expect(button("Conferindo…")).toBeNull());
}
async function answerAll() {
  await answer(0, "investigate");
  fireEvent.click(button("Próxima situação")!);
  await answer(1, "exclude");
  fireEvent.click(button("Próxima situação")!);
  await answer(2, "disqualify");
}

it("shows one situation at a time and asks for a choice before checking it", () => {
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} />);
  expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
  expect(screen.getByRole("radiogroup", { name: WARMUPS[1][0].prompt })).toBeTruthy();
  expect(button("Conferir resposta")!.disabled).toBe(true);
  fireEvent.click(option(0, "pitch"));
  expect(button("Conferir resposta")!.disabled).toBe(false);
});

it("explains a wrong answer and only lets the seller go on with the right one", async () => {
  gradeAnswers();
  render(<WarmupWorkspace journey={journey} onJourneyChanged={vi.fn()} onAdvance={vi.fn()} />);
  await answer(0, "pitch");
  expect(screen.getByRole("status").textContent).toContain("Explicação 1");
  expect(screen.getByRole("radiogroup").getAttribute("aria-invalid")).toBe("true");
  expect(button("Próxima situação")).toBeNull();
  expect(button("Conferir resposta")!.disabled).toBe(true);
  fireEvent.click(option(0, "investigate"));
  expect(screen.queryByRole("status")).toBeNull();
  await answer(0, "investigate");
  expect(screen.getByRole("radiogroup").getAttribute("aria-invalid")).toBe("false");
  fireEvent.click(button("Próxima situação")!);
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: WARMUPS[1][1].prompt }));
  expect(within(screen.getByRole("list", { name: "Progresso das situações" })).getAllByRole("listitem")[1].getAttribute("aria-current")).toBe("step");
});

it("completes the warmup with the last right answer and only then lets the seller advance", async () => {
  gradeAnswers();
  const changed = vi.fn(), advance = vi.fn();
  const { rerender } = render(<WarmupWorkspace journey={journey} onJourneyChanged={changed} onAdvance={advance} />);
  await answer(0, "investigate");
  expect(changed).not.toHaveBeenCalled();
  expect(button("Avançar")).toBeNull();
  fireEvent.click(button("Próxima situação")!);
  await answer(1, "exclude");
  fireEvent.click(button("Próxima situação")!);
  await answer(2, "disqualify");
  expect(submit).toHaveBeenLastCalledWith({ levelId: 1, version: "warmup-v1", expectedJourneyVersion: 3, answers: RIGHT });
  expect(changed).toHaveBeenCalledExactlyOnceWith(completed);
  rerender(<WarmupWorkspace journey={completed} onJourneyChanged={changed} onAdvance={advance} />);
  expect(screen.getByRole("status").textContent).toContain("Explicação 3");
  fireEvent.click(button("Avançar")!);
  expect(advance).toHaveBeenCalledOnce();
});

it.each([
  ["a connection failure", () => submit.mockRejectedValue(new Error("offline")), 0],
  ["a journey that changed elsewhere", () => submit.mockResolvedValue({ ok: false, error: "A jornada mudou.", journey: completed }), 1],
])("keeps the choice after %s", async (_, fail, updates) => {
  fail();
  const changed = vi.fn();
  render(<WarmupWorkspace journey={journey} onJourneyChanged={changed} />);
  fireEvent.click(option(0, "investigate"));
  fireEvent.click(button("Conferir resposta")!);
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  expect(option(0, "investigate").getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByRole("status")).toBeNull();
  expect(changed).toHaveBeenCalledTimes(updates);
});

it("shows sellers the finished warmup and lets managers answer it again", async () => {
  gradeAnswers();
  const { unmount } = render(<WarmupWorkspace journey={completed} onJourneyChanged={vi.fn()} onAdvance={vi.fn()} />);
  expect(screen.queryByRole("radio")).toBeNull();
  expect(within(screen.getByRole("list", { name: "Situações concluídas" })).getAllByRole("listitem")).toHaveLength(3);
  expect(button("Avançar")).toBeTruthy();
  unmount();
  render(<WarmupWorkspace journey={completed} onJourneyChanged={vi.fn()} onAdvance={vi.fn()} allowPractice />);
  expect(button("Avançar")).toBeNull();
  await answerAll();
  expect(button("Avançar")).toBeTruthy();
});

it("waits for the company situations of level two before the seller answers them", async () => {
  const view = buildLevelTwoMaterialView(companyMaterial);
  vi.mocked(loadLevelTwoMaterialAction).mockResolvedValue(view);
  const levelTwo = buildJourney({ currentLevel: 2, phase: "warmup", version: 3 });
  render(<WarmupWorkspace journey={levelTwo} onJourneyChanged={vi.fn()} />);
  expect(screen.queryByRole("radiogroup")).toBeNull();
  expect(await screen.findByRole("radio", { name: companyMaterial.situations.request.options.accept })).toBeTruthy();
});
