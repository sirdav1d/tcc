import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";

describe("design system control contracts", () => {

  it("preserves the public control, progress and alert APIs", () => {
    render(
      <>
        <Button disabled>Salvar</Button>
        <Input aria-invalid aria-label="Email" />
        <Progress aria-label="Progresso" value={64} />
        <Alert>
          <AlertTitle>Falha</AlertTitle>
        </Alert>
      </>,
    );

    expect(screen.getByRole("button", { name: "Salvar" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("64");
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("forwards native input props and focuses a grouped input from its addon", () => {
    render(
      <InputGroup controlSize="lg">
        <InputGroupAddon>@</InputGroupAddon>
        <InputGroupInput aria-label="Contato" aria-invalid type="email" name="email" size={30} defaultValue="user@example.com" />
      </InputGroup>,
    );

    const input = screen.getByRole("textbox", { name: "Contato" }) as HTMLInputElement;
    expect(input.name).toBe("email");
    expect(input.size).toBe(30);
    expect(input.value).toBe("user@example.com");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(input, { target: { value: "next@example.com" } });
    expect(input.value).toBe("next@example.com");
    fireEvent.click(screen.getByText("@"));
    expect(document.activeElement).toBe(input);
  });
});
