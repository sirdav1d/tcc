import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { submitTamAction } from "@/actions/tam";
import { TamForm } from "@/components/tam/tam-form";

vi.mock("@/actions/tam", () => ({
  submitTamAction: vi.fn(),
}));

const submitTamActionMock = vi.mocked(submitTamAction);

function selectResponses(container: HTMLElement) {
  (["perceivedUsefulness", "perceivedEaseOfUse", "behavioralIntention"] as const).forEach(
    (name, index) => {
      fireEvent.click(
        container.querySelector<HTMLInputElement>(`input[name="${name}"][value="${index + 3}"]`)!
      );
    }
  );
}

afterEach(() => {
  submitTamActionMock.mockReset();
});

describe("TamForm", () => {
  it("submits selected responses and comments as the TAM action payload", async () => {
    submitTamActionMock.mockResolvedValue({
      ok: true,
      mode: "demo",
      response: {
        id: "response-1",
        tenantId: "tenant-1",
        userId: "user-1",
        perceivedUsefulness: 3,
        perceivedEaseOfUse: 4,
        behavioralIntention: 5,
        comments: "observação funcional",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
    const { container } = render(<TamForm />);

    selectResponses(container);
    fireEvent.change(container.querySelector("textarea[name=comments]")!, {
      target: { value: "observação funcional" },
    });
    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect(submitTamActionMock).toHaveBeenCalledWith({
        perceivedUsefulness: "3",
        perceivedEaseOfUse: "4",
        behavioralIntention: "5",
        comments: "observação funcional",
      });
    });
  });

  it("keeps the submit control disabled while a failed submission is in transition", async () => {
    let resolveSubmission!: (result: Awaited<ReturnType<typeof submitTamAction>>) => void;
    submitTamActionMock.mockImplementation(
      () => new Promise((resolve) => {
        resolveSubmission = resolve;
      })
    );
    const { container } = render(<TamForm />);

    selectResponses(container);
    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    });

    resolveSubmission({ ok: false, error: "failed" });

    await waitFor(() => {
      expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);
    });
    expect(submitTamActionMock).toHaveBeenCalledTimes(1);
  });
});
