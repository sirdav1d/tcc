import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LearningCards } from "@/components/simulation/level-zero/learning-cards";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_METHODOLOGY_CARDS } from "@/constants/level-zero";
import { useLearningCardReview } from "@/hooks/use-learning-card-review";
import type { LearningCard } from "@/types/level-zero";

function Review({ cards }: { cards: LearningCard[] }) {
  const review = useLearningCardReview(cards);
  return <>
    <LearningCards cards={cards} flipped={review.flipped} onFlip={review.toggle} />
    <button disabled={!review.allReviewed}>Continuar</button>
  </>;
}

describe.each([["DiSC", LEVEL_ZERO_FLASHCARDS], ["BANT", LEVEL_ZERO_METHODOLOGY_CARDS]] as const)("animated %s cards", (_name, cards) => {
  const first = cards[0];

  it("reveals only the active face and retains review when flipped back", () => {
    render(<Review cards={cards} />);
    const card = screen.getByRole("button", { name: first.title });
    const frontId = card.getAttribute("aria-describedby")!;
    expect(document.getElementById(frontId)?.textContent).toBe(first.prompt.replace(/^[^:]+:\s*/, ""));
    expect(within(card).getByText(first.answer).closest("[aria-hidden]")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "Continuar" })).toHaveProperty("disabled", true);
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(document.getElementById(card.getAttribute("aria-describedby")!)?.textContent).toBe(first.answer);
    expect(document.getElementById(frontId)?.closest("[aria-hidden]")?.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("false");
    cards.slice(1).forEach((item) => fireEvent.click(screen.getByRole("button", { name: item.title })));
    expect(screen.getByRole("button", { name: "Continuar" })).toHaveProperty("disabled", false);
  });

  it("supports Enter and Space while preserving the controlled face", () => {
    render(<Review cards={cards} />);
    const card = screen.getByRole("button", { name: first.title });
    card.focus();
    fireEvent.keyDown(card, { key: "Enter" });
    expect(card.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(card, { key: " ", repeat: true });
    expect(card.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(card, { key: " " });
    expect(card.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(card);
  });

  it("flips once when a pointer release is followed by its click event", () => {
    render(<Review cards={cards} />);
    const card = screen.getByRole("button", { name: first.title });
    fireEvent(card, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    fireEvent(card, new MouseEvent("pointerup", { bubbles: true, button: 0 }));
    fireEvent.click(card, { detail: 1 });
    expect(card.getAttribute("aria-pressed")).toBe("true");
  });
});
