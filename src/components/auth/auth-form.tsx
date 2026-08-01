"use client";

import { useActionState, useState } from "react";
import { ArrowRight, LogIn, UserPlus } from "lucide-react";
import { signInAction, signUpAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";

export function AuthForm({ nextPath }: { nextPath: string }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [signInState, signInFormAction, signInPending] = useActionState(
    signInAction,
    {},
  );
  const [signUpState, signUpFormAction, signUpPending] = useActionState(
    signUpAction,
    {},
  );
  const pending = signInPending || signUpPending;
  const state = mode === "signin" ? signInState : signUpState;

  return (
    <section className="rounded-lg border bg-card p-6 shadow-sm">
      <div className="mb-6 inline-flex rounded-md border bg-muted p-1">
        <button
          className={`rounded px-3 py-1.5 text-sm ${
            mode === "signin"
              ? "bg-background shadow-sm"
              : "text-muted-foreground"
          }`}
          onClick={() => setMode("signin")}
          type="button"
        >
          Entrar
        </button>
        <button
          className={`rounded px-3 py-1.5 text-sm ${
            mode === "signup"
              ? "bg-background shadow-sm"
              : "text-muted-foreground"
          }`}
          onClick={() => setMode("signup")}
          type="button"
        >
          Criar conta
        </button>
      </div>

      <form
        action={mode === "signin" ? signInFormAction : signUpFormAction}
        className="grid gap-4"
      >
        <input name="next" type="hidden" value={nextPath} />

        {mode === "signup" ? (
          <label className="grid gap-2 text-sm font-medium">
            Nome completo
            <input
              className="h-10 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
              name="fullName"
              placeholder="David Diniz"
              required
            />
          </label>
        ) : null}

        <label className="grid gap-2 text-sm font-medium">
          Email
          <input
            className="h-10 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
            name="email"
            placeholder="nome@empresa.com"
            required
            type="email"
          />
        </label>

        <label className="grid gap-2 text-sm font-medium">
          Senha
          <input
            className="h-10 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
            minLength={6}
            name="password"
            required
            type="password"
          />
        </label>

        {state.error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {state.error}
          </p>
        ) : null}

        <Button
          className="h-10 justify-between"
          disabled={pending}
          type="submit"
        >
          <span className="inline-flex items-center gap-2">
            {mode === "signin" ? (
              <LogIn className="size-4" />
            ) : (
              <UserPlus className="size-4" />
            )}
            {mode === "signin" ? "Entrar" : "Cadastrar"}
          </span>
          <ArrowRight className="size-4" />
        </Button>
      </form>
    </section>
  );
}
