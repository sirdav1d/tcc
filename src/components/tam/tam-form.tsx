"use client";

import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import { Send } from "lucide-react";
import { submitTamAction } from "@/actions/tam";
import { Button } from "@/components/ui/button";

const questions = [
  [
    "perceivedUsefulness",
    "A plataforma melhora minha capacidade de treinar\u00a0vendas.",
  ],
  ["perceivedEaseOfUse", "A plataforma é fácil de usar durante as\u00a0simulações."],
  [
    "behavioralIntention",
    "Eu usaria a plataforma como parte recorrente do\u00a0treinamento.",
  ],
] as const;

export function TamForm() {
  const [status, setStatus] = useState("Escala Likert de 1 a 5");
  const [isPending, startTransition] = useTransition();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setStatus("Enviando resposta...");

    startTransition(async () => {
      const result = await submitTamAction(Object.fromEntries(formData));
      setStatus(
        result.ok
          ? "Resposta registrada para validação do TCC."
          : result.error,
      );
    });
  }

  return (
    <form className="rounded-lg border bg-card p-6" onSubmit={submit}>
      <div className="grid gap-5">
        {questions.map(([name, label]) => (
          <fieldset className="grid gap-3" key={name}>
            <legend className="font-medium">{label}</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <label
                  className="flex h-10 min-w-10 items-center justify-center rounded-md border bg-background px-3 text-sm"
                  key={value}
                >
                  <input
                    className="sr-only"
                    name={name}
                    required
                    type="radio"
                    value={value}
                  />
                  {value}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label className="grid gap-2 text-sm font-medium">
          Comentários
          <textarea
            className="min-h-28 rounded-md border bg-background p-3 text-sm"
            name="comments"
          />
        </label>
        <Button className="justify-between" disabled={isPending} type="submit">
          Enviar resposta TAM
          <Send className="size-4" />
        </Button>
        <p className="text-sm text-muted-foreground">{status}</p>
      </div>
    </form>
  );
}
