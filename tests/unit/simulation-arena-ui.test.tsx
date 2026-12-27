import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useLevelZeroReview } from "@/hooks/use-level-zero-review";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BossCountdown } from "@/components/simulation/boss-countdown";
import { SimulationChat } from "@/components/simulation/simulation-chat";
import { SimulationCrm } from "@/components/simulation/simulation-crm";
import { FoundationsDrawer } from "@/components/simulation/foundations-drawer";
import { ConversationSupport } from "@/components/simulation/simulation-active-workspace";
import { BOSS_TIME_ANNOUNCEMENTS_MS } from "@/constants/game";
import { LEVELS } from "@/constants/levels";
import { LEVEL_ZERO_CARD_LABELS } from "@/constants/level-zero";
import { LEVEL_ONE_DECISION_NOTICES } from "@/constants/pedagogy";
import { buildAttemptDiagnosis } from "./support/diagnosis-view";
import { buildLevelOneProgress } from "@/helpers/game/level-one-progress";
import type { LevelOneDecision, LevelOneSupport } from "@/types/pedagogy";
import { buildCrmState } from "./support/simulation";
import { buildAttemptNegotiation } from "./support/attempt-negotiation";

const BOSS_DURATION_MS = 480_000;
const lead = { name: "Carolina Ribeiro", role: "Diretora financeira", disc: null };

function chatModel() {
  return { bossLocked: false, feedback: "Investigue a prioridade", failureCodes: [], input: "Qual é o impacto?", isBusy: false, isStreaming: false,
    level: LEVELS[5], phase: "simulation" as const, remainingMs: null as number | null, lead: null as typeof lead | null | { name: string; role: string | null; disc: null }, awaitingLead: false,
    messages: [{ id: "lead", role: "assistant" as const, content: "Precisamos de continuidade" }, { id: "sdr", role: "user" as const, content: "Quem aprova?" }],
    decisionNotice: null as LevelOneDecision | null, streamState: { status: "idle" as const }, introduction: null, onIntroduce: vi.fn(), onInputChange: vi.fn(), onSubmit: vi.fn(), onSynchronize: vi.fn(), onRestart: vi.fn(), onReview: vi.fn() };
}

function FoundationsDrawerHarness({ phase = "simulation" as const, isBusy = false }: { phase?: "simulation" | "boss"; isBusy?: boolean }) {
  const review = useLevelZeroReview();
  const model = { ...chatModel(), level: LEVELS[1], phase, isBusy, isStreaming: isBusy, onReview: review.open };
  return <>
    <ConversationSupport level={LEVELS[1]} phase={phase} support="guided" checklist={[]} vagueFactId={null} onReview={review.open} />
    <SimulationChat model={model} />
    <FoundationsDrawer open={review.isOpen} onOpenChange={(open) => { if (!open) review.close(); }} />
  </>;
}

describe("simulator conversation surfaces", () => {
  it("exposes a named transcript and keeps assessment feedback separate from the lead messages", () => {
    const model = chatModel();
    render(<SimulationChat model={model} />);
    const transcript = screen.getByRole("log", { name: "Conversa com o lead" });
    expect(transcript.textContent).toContain("Precisamos de continuidade");
    expect(transcript.textContent).toContain("Quem aprova?");
    expect(transcript.textContent).not.toContain(model.feedback);
    fireEvent.keyDown(screen.getByLabelText("Mensagem ao lead"), { key: "Enter", ctrlKey: true });
    expect(model.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("does not ask for an answer to a lead who has not written yet", () => {
    const placeholder = (model: ReturnType<typeof chatModel>) => { const { unmount } = render(<SimulationChat model={model} />); const text = screen.getByLabelText("Mensagem ao lead").getAttribute("placeholder"); unmount(); return text; };
    expect(placeholder({ ...chatModel(), messages: [], awaitingLead: true })).not.toBe(placeholder(chatModel()));
  });

  it("shows a countdown timer only during the boss phase", () => {
    const simulation = render(<SimulationChat model={chatModel()} />);
    expect(screen.queryByRole("timer")).toBeNull();
    simulation.unmount();
    render(<SimulationChat model={{ ...chatModel(), phase: "boss", remainingMs: BOSS_DURATION_MS }} />);
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("announces remaining time only at the configured thresholds", () => {
    const [firstThreshold] = BOSS_TIME_ANNOUNCEMENTS_MS;
    const { rerender } = render(<BossCountdown remainingMs={firstThreshold + 5_000} />);
    const region = screen.getByRole("status");
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("");
    expect(region.contains(screen.getByRole("timer"))).toBe(false);
    let previous = "";
    for (const threshold of BOSS_TIME_ANNOUNCEMENTS_MS) {
      rerender(<BossCountdown remainingMs={threshold} />);
      const announced = region.textContent;
      expect(announced).not.toBe("");
      expect(announced).not.toBe(previous);
      rerender(<BossCountdown remainingMs={threshold - 1_000} />);
      expect(region.textContent).toBe(announced);
      previous = announced;
    }
  });

  it.each(["simulation", "boss"] as const)("shows the lead name without a role subtitle after the introduction (%s)", (phase) => {
    const model = { ...chatModel(), phase, remainingMs: phase === "boss" ? BOSS_DURATION_MS : null };
    const { rerender } = render(<SimulationChat model={model} />);
    const conversation = screen.getByLabelText("Conversa simulada");
    expect(conversation.textContent).not.toContain(lead.name);
    rerender(<SimulationChat model={{ ...model, lead }} />);
    expect(conversation.textContent).toContain(lead.name);
    expect(conversation.textContent).not.toContain(lead.role);
    expect(conversation.textContent).not.toContain("via WhatsApp");
  });

  it("keeps the lead DiSC profile out of the conversation", () => {
    render(<SimulationChat model={{ ...chatModel(), lead: { ...lead, disc: "D" } }} />);
    expect(screen.getByLabelText("Conversa simulada").textContent).not.toContain(LEVEL_ZERO_CARD_LABELS["disc-d"].title);
  });

  it("keeps the draft editable while the lead replies, but blocks sending", () => {
    const model = { ...chatModel(), isBusy: true, isStreaming: true, streamState: { status: "streaming" as const, message: "Respondendo" } };
    render(<SimulationChat model={model} />);
    const input = screen.getByLabelText("Mensagem ao lead");
    expect(input).toHaveProperty("disabled", false);
    fireEvent.change(input, { target: { value: "Próxima pergunta" } });
    expect(model.onInputChange).toHaveBeenCalledWith("Próxima pergunta");
    expect(screen.getByRole("button", { name: "Enviar mensagem" })).toHaveProperty("disabled", true);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(model.onSubmit).not.toHaveBeenCalled();
  });

  it("preserves an interrupted draft and offers synchronization before retrying", () => {
    const base = chatModel();
    const model = { ...base, messages: [...base.messages, { id: "streaming", role: "assistant" as const, content: "" }], streamState: { status: "interrupted" as const, message: "Envio não confirmado" } };
    render(<SimulationChat model={model} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", model.input);
    expect(screen.queryByLabelText("Lead respondendo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar conversa" }));
    expect(model.onSynchronize).toHaveBeenCalledTimes(1);
  });

  it("links a conflicting CRM field to its resolution without disabling other fields during a reply", () => {
    const model = { crm: buildCrmState(), level: LEVELS[5], levelId: 5 as const, phase: "simulation" as const,
      pending: true, saving: false, error: "Outra versão", conflicts: ["authority" as const], locked: null, restartDisabled: true,
      onResolveConflict: vi.fn(), onRetry: vi.fn(), onFieldBlur: vi.fn(), onFieldChange: vi.fn(), onRestart: vi.fn() };
    render(<SimulationCrm model={model} />);
    const authority = screen.getByLabelText("Quem decide");
    expect(authority.getAttribute("aria-invalid")).toBe("true");
    expect(authority.getAttribute("aria-describedby")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Manter meu valor de Quem decide" }));
    expect(model.onResolveConflict).toHaveBeenCalledWith("authority", "local");
    const pain = screen.getByLabelText("Problema");
    expect(pain).toHaveProperty("disabled", false);
    fireEvent.change(pain, { target: { value: "Impacto confirmado" } });
    fireEvent.blur(pain);
    expect(model.onFieldChange).toHaveBeenCalledWith("pain", "Impacto confirmado");
  });
});

describe("level one criteria map", () => {
  const checklist = [
    { id: "segment", label: "Segmento", state: "verified-ok" as const },
    { id: "size", label: "Porte mínimo", state: "verified-blocking" as const },
    { id: "red-flag:0", label: "Prazo de entrega", state: "pending" as const },
  ];

  it("shows current step and an accessible state for each level-one criterion", () => {
    const map = checklist.map((item) => item.id === "size" ? { ...item, state: "verified-ok" as const } : item);
    render(<ConversationSupport level={LEVELS[1]} phase="simulation" support="guided" checklist={map} vagueFactId="red-flag:0" onReview={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Apoio à conversa" }).textContent).toContain("Descubra até quando o lead precisa receber.");
    expect(screen.getByText("Segmento").parentElement?.textContent).toContain("Atende");
    expect(screen.getByText("Porte mínimo").parentElement?.textContent).toContain("Atende");
    expect(screen.getByText("Prazo de entrega").parentElement?.textContent).toContain("Pendente");
  });

  it("gives each state its own name for screen readers", () => {
    const states = ["pending", "answered", "verified-ok", "verified-blocking"] as const;
    render(<ConversationSupport level={LEVELS[1]} phase="simulation" support="ended" checklist={states.map((state, index) => ({ id: `red-flag:${index}`, label: "CNPJ irregular", state }))} vagueFactId={null} onReview={vi.fn()} />);
    expect(new Set(screen.getAllByRole("listitem").map((item) => item.textContent)).size).toBe(states.length);
  });

  it("shows the warmup list while there is no criterion to show and keeps the boss alert below the map", () => {
    const { rerender } = render(<ConversationSupport level={LEVELS[1]} phase="simulation" support="guided" checklist={[]} vagueFactId={null} onReview={vi.fn()} />);
    expect(screen.getByText(LEVELS[1].warmup[0])).toBeTruthy();
    expect(screen.queryByText("Critérios do ICP")).toBeNull();
    rerender(<ConversationSupport level={LEVELS[1]} phase="boss" support="independent" checklist={checklist} vagueFactId={null} onReview={vi.fn()} />);
    const map = screen.getByRole("list", { name: "Critérios do ICP" });
    const timerAlert = screen.getByText("O relógio pausa enquanto o lead responde.");
    expect(map.compareDocumentPosition(timerAlert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the challenge alert of other levels unchanged when the help starts", () => {
    const panel = (support: LevelOneSupport) => <ConversationSupport level={LEVELS[3]} phase="boss" support={support} checklist={[]} vagueFactId={null} onReview={vi.fn()} />;
    const { rerender } = render(panel("independent"));
    const region = screen.getByRole("region", { name: "Apoio à conversa" });
    const before = region.textContent;
    rerender(panel("assisted"));
    expect(region.textContent).toBe(before);
  });

  it("suggests a question in the challenge only when the help starts, and announces it", () => {
    const answered = checklist.map((item) => item.state === "pending" ? item : { ...item, state: "answered" as const, answer: "É para a empresa." });
    const example = buildLevelOneProgress(answered, null).currentStep!.example;
    const panel = (support: LevelOneSupport) => <ConversationSupport level={LEVELS[1]} phase="boss" support={support} checklist={answered} vagueFactId={null} onReview={vi.fn()} />;
    const { rerender } = render(panel("independent"));
    const region = screen.getByRole("region", { name: "Apoio à conversa" });
    const live = region.querySelector('[aria-live="polite"]')!;
    expect(region.textContent).not.toContain(example);
    rerender(panel("assisted"));
    expect(region.querySelector('[aria-live="polite"]')).toBe(live);
    expect(live.textContent).toContain(example);
    expect(screen.getAllByTitle("É para a empresa.").length).toBeGreaterThan(0);
    expect(screen.queryByText("Não atende")).toBeNull();
  });
});

describe("level two conversation", () => {
  const levelTwo = () => ({ ...chatModel(), level: LEVELS[2], awaitingLead: false, lead });

  it("shows the diagnosis panel with the stages instead of a checklist", () => {
    render(<ConversationSupport level={LEVELS[2]} phase="simulation" support="guided" checklist={[]} vagueFactId={null} onReview={vi.fn()} diagnosis={buildAttemptDiagnosis({ questions: 4 })} leadName={lead.name} />);
    expect(screen.getByRole("list", { name: "Etapas do diagnóstico" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "O que descobrir" })).toBeNull();
  });

  it("gives no idea in the challenge", () => {
    const diagnosis = buildAttemptDiagnosis({ hints: [{ topic: "frequência de uso", question: "Usa todo dia?" }] });
    render(<ConversationSupport level={LEVELS[2]} phase="boss" support="independent" checklist={[]} vagueFactId={null} onReview={vi.fn()} diagnosis={diagnosis} leadName={lead.name} />);
    expect(screen.queryByRole("button", { name: "Outra ideia" })).toBeNull();
  });

  it("locks the field once the conversation is closed, so only the diagnosis can go on", () => {
    render(<SimulationChat model={{ ...levelTwo(), conversationClosed: true, input: "Mais uma pergunta" }} />);
    expect((screen.getByLabelText("Mensagem ao lead") as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Enviar mensagem" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the server feedback as a notice only when the message broke a rule the player can fix", () => {
    const chat = (failureCodes: string[]) => <SimulationChat model={{ ...levelTwo(), feedback: "Faltou no seu resumo: a consequência.", failureCodes }} />;
    const { rerender } = render(chat(["violated:incomplete-summary"]));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toBe("Faltou no seu resumo: a consequência.");
    for (const quiet of [["missing:n2.impact-confirmed"], ["violated:prompt-injection"]]) {
      rerender(chat(quiet));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Faltou no seu resumo: a consequência.")).toBeNull();
    }
  });

  it("offers the current suggestion next to the field, but not before the introduction", () => {
    const suggestion = <p>Descubra o que causa o problema.</p>;
    const { rerender } = render(<SimulationChat model={levelTwo()} suggestion={suggestion} />);
    const chat = screen.getByLabelText("Conversa simulada");
    expect(within(chat).getByText("Descubra o que causa o problema.")).toBeTruthy();
    rerender(<SimulationChat model={{ ...levelTwo(), introduction: "Oi! Posso fazer algumas perguntas?" }} suggestion={suggestion} />);
    expect(within(chat).queryByText("Descubra o que causa o problema.")).toBeNull();
  });

  it("keeps stream errors with the update action visible", () => {
    const model = { ...levelTwo(), failureCodes: [], streamState: { status: "error" as const, message: "Falha de conexão" } };
    render(<SimulationChat model={model} />);
    expect(screen.getByRole("alert").textContent).toContain("Falha de conexão");
    expect(screen.getByRole("button", { name: "Atualizar conversa" })).toBeTruthy();
  });
});

describe("level 1 inbound conversation", () => {
  const levelOne = () => ({ ...chatModel(), level: LEVELS[1], awaitingLead: false, lead });

  it.each(["simulation", "boss"] as const)("names the lead without revealing the role (%s)", (phase) => {
    render(<SimulationChat model={{ ...levelOne(), phase, remainingMs: phase === "boss" ? BOSS_DURATION_MS : null, lead: { ...lead, role: null } }} />);
    const conversation = screen.getByLabelText("Conversa simulada");
    expect(conversation.textContent).toContain(lead.name);
    expect(conversation.textContent).not.toContain(lead.role);
  });

  it("keeps the composer disabled until the lead's opening arrives", () => {
    const model = { ...levelOne(), awaitingLead: true, messages: [{ id: "streaming", role: "assistant" as const, content: "" }], isBusy: true, isStreaming: true, streamState: { status: "streaming" as const, message: "" } };
    const { rerender } = render(<SimulationChat model={model} />);
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Lead respondendo")).toBeTruthy();
    rerender(<SimulationChat model={{ ...levelOne(), messages: [{ id: "o", role: "assistant", content: "Oi" }] }} />);
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("disabled", false);
  });

  it("labels the lead's messages with the lead's name", () => {
    render(<SimulationChat model={levelOne()} />);
    expect(screen.getByRole("log", { name: "Conversa com o lead" }).textContent).toContain(lead.name);
  });

  it("shows the boss title and lead name together in the header", () => {
    const model = { ...levelOne(), phase: "boss" as const, remainingMs: BOSS_DURATION_MS };
    render(<SimulationChat model={model} />);
    const conversation = screen.getByLabelText("Conversa simulada");
    expect(conversation.textContent).toContain(LEVELS[1].boss!.title);
    expect(conversation.textContent).toContain(lead.name);
    expect(conversation.textContent).not.toContain("via WhatsApp");
  });

  it("replaces N1 training feedback with one compact violation alert and keeps stream errors", () => {
    const model = { ...levelOne(), feedback: "detalhe contextual do servidor", failureCodes: ["violated:fit-decision"] };
    const { rerender } = render(<SimulationChat model={model} />);
    expect(screen.queryByText(model.feedback)).toBeNull();
    rerender(<SimulationChat model={{ ...model, decisionNotice: "disqualify" }} />);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toBe(LEVEL_ONE_DECISION_NOTICES.disqualify);
    rerender(<SimulationChat model={{ ...model, failureCodes: [], streamState: { status: "error" as const, message: "Falha de conexão" } }} />);
    expect(screen.getByRole("alert").textContent).toContain("Falha de conexão");
    expect(screen.getByRole("button", { name: "Atualizar conversa" })).toBeTruthy();
  });

  it("warns about an early written decision only while the conversation is open", () => {
    const { rerender } = render(<SimulationChat model={{ ...levelOne(), decisionNotice: "disqualify" }} />);
    expect(screen.getByRole("alert").textContent).toBe(LEVEL_ONE_DECISION_NOTICES.disqualify);
    rerender(<SimulationChat model={{ ...levelOne(), decisionNotice: "disqualify", conversationClosed: true }} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the decisions on screen, disabled while busy, next to a stream error", () => {
    const model = { ...levelOne(), conversationClosed: true, decision: { prompt: "A empresa pode atender?", explained: false, onDecide: vi.fn() } };
    const { rerender } = render(<SimulationChat model={{ ...model, isBusy: true }} />);
    expect(screen.getByRole("button", { name: "Qualificar lead" })).toHaveProperty("disabled", true);
    rerender(<SimulationChat model={{ ...model, streamState: { status: "interrupted" as const, message: "Falha" } }} />);
    expect(screen.getByRole("button", { name: "Qualificar lead" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: "Atualizar conversa" })).toBeTruthy();
  });

  it("opens the foundations drawer from the panel and restores focus after Escape", async () => {
    render(<FoundationsDrawerHarness />);
    const trigger = screen.getByRole("button", { name: "Revisar fundamentos" });
    fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", { name: "Fundamentos" });
    expect(drawer.textContent).toContain("DiSC");
    expect(drawer.textContent).toContain("BANT");
    expect(drawer.textContent).toContain("CRM");
    for (const levelId of [1, 2] as const) for (const { term } of LEVELS[levelId].briefing!.concepts!) expect(drawer.textContent).toContain(`${term}:`);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Fundamentos" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("opens from the chat menu during the boss reply without changing the draft", async () => {
    render(<FoundationsDrawerHarness phase="boss" isBusy />);
    const menuTrigger = screen.getByRole("button", { name: "Ações da conversa" });
    fireEvent.pointerDown(menuTrigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
    const menuItem = await screen.findByRole("menuitem", { name: "Revisar fundamentos" });
    expect(menuItem.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(menuItem);
    await screen.findByRole("dialog", { name: "Fundamentos" });
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", "Qual é o impacto?");
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Fundamentos" })).toBeNull());
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", "Qual é o impacto?");
    await waitFor(() => expect(document.activeElement).toBe(menuTrigger));
  });
});

describe("latest message visibility", () => {
  const scrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1_000);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 1_000));
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: function (this: HTMLElement, { top }: ScrollToOptions) { this.scrollTop = top ?? 0; } });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (scrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", scrollTo);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  });

  it("shows the lead's reply when the notice above the composer goes away", async () => {
    const model = { ...chatModel(), level: LEVELS[1], decisionNotice: "disqualify" as LevelOneDecision | null };
    const { rerender } = render(<SimulationChat model={model} />);
    const viewport = screen.getByRole("region", { name: "Mensagens" });
    await act(() => new Promise((resolve) => setTimeout(resolve, 250))); // the scroller ignores its own scroll for 180 ms
    // The browser itself pulls scrollTop back when the chat grows; the scroller reads it as the player scrolling up.
    for (const top of [800, 700]) { viewport.scrollTop = top; fireEvent.scroll(viewport); }
    rerender(<SimulationChat model={{ ...model, decisionNotice: null, messages: [...model.messages, { id: "reply", role: "assistant", content: "Preciso em 24 horas." }] }} />);
    await waitFor(() => expect(viewport.scrollTop).toBeGreaterThan(700));
  });
});

describe("level three conversation", () => {
  const listNames = (region: HTMLElement) => within(region).getAllByRole("list").map((list) => list.getAttribute("aria-label"));

  it("shows the case's stages and conditions instead of the generic list or the ICP checklist", () => {
    render(<ConversationSupport level={LEVELS[3]} phase="simulation" support="guided" checklist={[]} vagueFactId={null} onReview={vi.fn()} negotiation={buildAttemptNegotiation()} />);
    const region = screen.getByRole("region", { name: "Apoio à conversa" });
    expect(listNames(region)).toEqual(["Condições da empresa", "Etapas da negociação"]);
  });

  it("shows only the stages, with no sentence, while there is no case", () => {
    render(<ConversationSupport level={LEVELS[3]} phase="simulation" support="guided" checklist={[]} vagueFactId={null} onReview={vi.fn()} negotiation={null} />);
    const region = screen.getByRole("region", { name: "Apoio à conversa" });
    expect(listNames(region)).toEqual(["Etapas da negociação"]);
    expect(region.querySelector("p")).toBeNull();
  });

  it("shows the server's notice once, without the failure codes repeating it, and nothing after the attempt ended", () => {
    const notice = "A empresa não oferece isto.";
    const { unmount } = render(<SimulationChat model={{ ...chatModel(), level: LEVELS[3], failureCodes: ["violated:confrontation"], negotiationNotices: [notice] }} />);
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([notice]);
    unmount();
    render(<SimulationChat model={{ ...chatModel(), level: LEVELS[3], failureCodes: ["violated:confrontation"], negotiationNotices: [] }} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
