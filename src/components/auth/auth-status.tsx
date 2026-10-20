"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AuthStatusKind } from "@/types/auth";

const content = {
  "confirmation-required": { title: "Confira seu e-mail.", description: undefined },
  "recovery-requested": { title: "Confira seu e-mail.", description: undefined },
  "password-updated": { title: "Senha atualizada.", description: undefined },
  expired: { title: "Link expirado.", description: "Solicite um novo link para redefinir sua senha." },
};

export function AuthStatus({ status, error, actions, preview }: { status: AuthStatusKind; error?: string; actions: ReactNode; preview?: true }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [status]);
  const state = content[status];
  return (
    <section className="auth-status auth-form-enter" aria-labelledby="auth-status-heading">
      <div className="auth-status-message" role={preview ? "status" : undefined}>
        <h1 ref={heading} tabIndex={-1} id="auth-status-heading" className="auth-title">{state.title}</h1>
        {state.description && <p className="auth-status-description">{state.description}</p>}
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="auth-status-actions">{actions}</div>
    </section>
  );
}
