import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import type { UserJourney } from "@/types/domain";

vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: vi.fn() }));

const journey: UserJourney = {
  id: "journey-1",
  userId: "user-1",
  currentLevel: 1,
  phase: "simulation",
  bossFightsUnlocked: { 0: false, 1: true, 2: false, 3: false, 4: false, 5: false },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 0,
  completedLevels: [0],
};

const levelFourJourney: UserJourney = {
  ...journey,
  currentLevel: 4,
  completedLevels: [0, 1, 2, 3],
};

function journeyAt(levelId: 1 | 2 | 3 | 4 | 5): UserJourney {
  return { ...journey, currentLevel: levelId };
}

function chatInput(container: HTMLElement) {
  return container.querySelector<HTMLTextAreaElement>("textarea")!;
}

function finalResponse(currentPatience: number, nextJourney: UserJourney) {
  const encoder = new TextEncoder();
  const payload = {
    evaluation: {
      currentPatience,
      feedback: "feedback",
      leadReplyText: "reply",
    },
    journey: nextJourney,
  };

  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`event: final\ndata: ${JSON.stringify(payload)}\n\n`));
        controller.close();
      },
    })
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SimulationWorkspace", () => {
  it("blocks an empty chat submission", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={journey} />);

    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("interrupts an active request and restores the chat control", async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={journey} />);

    fireEvent.change(chatInput(container), { target: { value: "pergunta" } });
    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(true);
    });

    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
      expect(chatInput(container).disabled).toBe(false);
    });
  });

  it("permits a retry after a failed stream and applies the next SSE result", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(finalResponse(52, levelFourJourney));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={levelFourJourney} />);

    fireEvent.change(chatInput(container), { target: { value: "primeira" } });
    fireEvent.click(screen.getAllByRole("button")[0]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(false);
    });

    fireEvent.change(chatInput(container), { target: { value: "segunda" } });
    fireEvent.click(screen.getAllByRole("button")[0]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("52");
    });
  });

  it("shows CRM inputs only for levels that require CRM execution", () => {
    const first = render(<SimulationWorkspace initialJourney={journeyAt(3)} />);
    expect(first.container.querySelectorAll("input")).toHaveLength(0);
    first.unmount();

    const second = render(<SimulationWorkspace initialJourney={journeyAt(4)} />);
    expect(second.container.querySelectorAll("input").length).toBeGreaterThan(0);
  });

  it("clears the current CRM and chat attempt when restarted", () => {
    const { container } = render(<SimulationWorkspace initialJourney={levelFourJourney} />);
    const crmInput = container.querySelectorAll<HTMLInputElement>("input")[2];

    fireEvent.change(crmInput, { target: { value: "valor" } });
    fireEvent.change(chatInput(container), { target: { value: "rascunho" } });
    fireEvent.click(screen.getAllByRole("button")[1]);

    expect(crmInput.value).toBe("");
    expect(chatInput(container).value).toBe("");
  });
});
