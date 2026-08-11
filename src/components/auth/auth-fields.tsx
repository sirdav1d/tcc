"use client";

import { ArrowRight, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuthMode } from "@/components/auth/auth-mode-tabs";

type AuthFieldsProps = {
  action: (payload: FormData) => void;
  error?: string;
  mode: AuthMode;
  nextPath: string;
  pending: boolean;
};

export function AuthFields({ action, error, mode, nextPath, pending }: AuthFieldsProps) {
  const isSignIn = mode === "signin";

  return (
    <form action={action} className="grid gap-4">
      <input name="next" type="hidden" value={nextPath} />

      {isSignIn ? null : <FullNameField />}
      <CredentialsFields />
      {error ? <AuthError message={error} /> : null}
      <AuthSubmitButton mode={mode} pending={pending} />
    </form>
  );
}

function FullNameField() {
  return (
    <label className="grid gap-2 text-sm font-medium">
      Nome completo
      <input
        className="h-10 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
        name="fullName"
        placeholder="David Diniz"
        required
      />
    </label>
  );
}

function CredentialsFields() {
  return (
    <>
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
    </>
  );
}

function AuthError({ message }: { message: string }) {
  return (
    <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
      {message}
    </p>
  );
}

function AuthSubmitButton({ mode, pending }: Pick<AuthFieldsProps, "mode" | "pending">) {
  const isSignIn = mode === "signin";

  return (
    <Button className="h-10 justify-between" disabled={pending} type="submit">
      <span className="inline-flex items-center gap-2">
        {isSignIn ? <LogIn className="size-4" /> : <UserPlus className="size-4" />}
        {isSignIn ? "Entrar" : "Cadastrar"}
      </span>
      <ArrowRight className="size-4" />
    </Button>
  );
}
