import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

describe("App Router boundaries", () => {
  it("renders a retry action in the private error boundary", async () => {
    const reset = vi.fn();
    const { default: PrivateError } = await import("@/app/(private)/error");

    render(<PrivateError error={new Error("falha interna")} reset={reset} />);

    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(screen.getByText("Não foi possível carregar esta área.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tentar novamente" }).dataset.slot).toBe(
      "button",
    );
    expect(reset).toHaveBeenCalledOnce();
  });

  it("renders a safe recovery action in the global error boundary", async () => {
    const reset = vi.fn();
    const { default: GlobalError } = await import("@/app/global-error");

    render(<GlobalError error={new Error("falha interna")} reset={reset} />);

    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(screen.getByText("Ocorreu um erro inesperado.")).toBeTruthy();
    expect(reset).toHaveBeenCalledOnce();
  });

  it("offers a link back to a valid route on not found", async () => {
    const { default: NotFound } = await import("@/app/not-found");

    render(<NotFound />);

    expect(screen.getByRole("link", { name: "Voltar para o início" }).getAttribute("href")).toBe(
      "/"
    );
  });

  it("renders an accessible private loading fallback", async () => {
    const { default: PrivateLoading } = await import("@/app/(private)/loading");

    render(<PrivateLoading />);

    expect(screen.getByRole("status").textContent).toContain("Carregando sua área");
    expect(
      screen.getByRole("status").querySelectorAll('[data-slot="skeleton"]'),
    ).not.toHaveLength(0);
  });
});
