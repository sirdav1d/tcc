"use client";

import { ArrowRight, LogIn, UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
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
      <Input
        className="h-10"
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
        <Input
          className="h-10"
          name="email"
          placeholder="nome@empresa.com"
          required
          type="email"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Senha
        <Input
          className="h-10"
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
    <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>
  );
}

function AuthSubmitButton({ mode, pending }: Pick<AuthFieldsProps, "mode" | "pending">) {
  const isSignIn = mode === "signin";

  return (
    <Button className="h-10 justify-between" disabled={pending} type="submit">
      <span className="inline-flex items-center gap-2">
        {pending ? <Spinner className="size-4" /> : isSignIn ? <LogIn className="size-4" /> : <UserPlus className="size-4" />}
        {isSignIn ? "Entrar" : "Cadastrar"}
      </span>
      <ArrowRight className="size-4" />
    </Button>
  );
}
