import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PageHeading } from "@/components/layout/page-heading";

const motionPreference = vi.hoisted(() => ({ reduced: false }));
vi.mock("@/hooks/use-reduced-motion", () => ({ useReducedMotion: () => motionPreference.reduced }));

beforeEach(() => { vi.useFakeTimers(); motionPreference.reduced = false; });
afterEach(() => vi.useRealTimers());

it("keeps the complete heading accessible while its visible title types", () => {
  render(<PageHeading title="Minha página" />);
  const heading = screen.getByRole("heading", { level: 1, name: "Minha página" });
  const animatedText = heading.querySelector('[data-slot="page-title-text"]')!;
  expect(animatedText.textContent).toBe("");
  act(() => vi.advanceTimersByTime(20));
  expect(animatedText.textContent).toBe("M");
  expect(screen.getByRole("heading", { name: "Minha página" })).toBe(heading);
});

it("shows the full title immediately when reduced motion is requested", () => {
  motionPreference.reduced = true;
  render(<PageHeading title="Minha página" />);
  const heading = screen.getByRole("heading", { name: "Minha página" });
  expect(heading.textContent).toBe("Minha página");
  expect(heading.querySelector('[data-slot="page-title-text"]')).toBeNull();
});

it("restarts typing for the next title without changing its accessible name", () => {
  const { rerender } = render(<PageHeading title="Primeira" />);
  act(() => vi.advanceTimersByTime(20));
  rerender(<PageHeading title="Segunda" />);
  const heading = screen.getByRole("heading", { name: "Segunda" });
  expect(heading.querySelector('[data-slot="page-title-text"]')!.textContent).toBe("");
  act(() => vi.advanceTimersByTime(20));
  expect(heading.querySelector('[data-slot="page-title-text"]')!.textContent).toBe("S");
});
