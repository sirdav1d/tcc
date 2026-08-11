import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthModeTabs } from "@/components/auth/auth-mode-tabs";

describe("AuthModeTabs", () => {
  it("reports the selected authentication mode", () => {
    const selectedModes: string[] = [];

    render(
      <AuthModeTabs
        mode="signin"
        onModeChange={(mode) => selectedModes.push(mode)}
      />
    );

    expect(screen.getByRole("tab", { name: "Entrar" }).getAttribute("aria-selected")).toBe(
      "true",
    );

    fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));

    expect(selectedModes).toEqual(["signup"]);
  });
});

describe("AuthForm", () => {
  it("keeps the validated destination when the user changes to sign-up", () => {
    render(<AuthForm nextPath="/sdr" />);

    expect(screen.getByDisplayValue("/sdr")).toBeTruthy();
    expect(screen.queryByLabelText("Nome completo")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));

    expect(screen.getByLabelText("Nome completo")).toBeTruthy();
    expect(screen.getByDisplayValue("/sdr")).toBeTruthy();
    expect(screen.getByLabelText("Email").dataset.slot).toBe("input");
  });
});
