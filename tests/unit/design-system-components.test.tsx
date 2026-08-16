import { existsSync, readFileSync } from "node:fs";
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

const readSource = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8") : "";

describe("Living Brand System primitives", () => {
  it("provides the approved control and feedback primitives", () => {
    for (const path of [
      "src/components/ui/input.tsx",
      "src/components/ui/textarea.tsx",
      "src/components/ui/select.tsx",
      "src/components/ui/radio-group.tsx",
      "src/components/ui/tabs.tsx",
      "src/components/ui/card.tsx",
      "src/components/ui/badge.tsx",
      "src/components/ui/separator.tsx",
      "src/components/ui/progress.tsx",
      "src/components/ui/alert.tsx",
      "src/components/ui/skeleton.tsx",
      "src/components/ui/spinner.tsx",
      "src/components/ui/empty.tsx",
      "src/components/ui/chart.tsx",
      "src/components/ui/sonner.tsx",
      "src/components/ui/sheet.tsx",
    ]) {
      expect(existsSync(path), path).toBe(true);
    }
  });

  it("uses the canonical interaction durations and overlays", () => {
    expect(readSource("src/components/ui/button.tsx")).toContain("duration-200");
    expect(readSource("src/components/ui/dialog.tsx")).toContain(
      "brand-overlay-motion",
    );
    expect(readSource("src/components/ui/tooltip.tsx")).toContain(
      "brand-float-motion",
    );
    expect(readSource("src/components/ui/progress.tsx")).toContain("duration-300");
  });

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
