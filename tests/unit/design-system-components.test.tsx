import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

describe("design system control contracts", () => {
  it("preserves disabled, invalid, progress and alert semantics", () => {
    render(
      <>
        <Button disabled>Salvar</Button>
        <Input aria-invalid aria-label="Email" />
        <Progress aria-label="Progresso" value={64} />
        <Alert><AlertTitle>Falha</AlertTitle></Alert>
      </>,
    );

    expect(screen.getByRole("button", { name: "Salvar" })).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("64");
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
