import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

describe("Living Brand System primitives", () => {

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
    expect(screen.getByLabelText("Email").dataset.slot).toBe("input");
    expect(screen.getByRole("progressbar").dataset.slot).toBe("progress");
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("opens and closes the public Sheet primitive", async () => {
    render(
      <Sheet>
        <SheetTrigger asChild>
          <Button>Abrir menu</Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Navegação</SheetTitle>
            <SheetDescription>Acesse as seções da página.</SheetDescription>
          </SheetHeader>
          <SheetClose asChild>
            <Button>Fechar menu</Button>
          </SheetClose>
        </SheetContent>
      </Sheet>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar menu" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
