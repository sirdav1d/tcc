"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { joinWaitlistAction } from "@/actions/waitlist";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { WaitlistActionState } from "@/types/waitlist";

const initialState: WaitlistActionState = { status: "idle" };

export function WaitlistForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [state, action, pending] = useActionState(joinWaitlistAction, initialState);

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
    }
    if (state.status === "invalid") emailRef.current?.focus();
  }, [state]);

  const invalid = state.status === "invalid";
  const feedbackId = state.status === "idle" ? undefined : "waitlist-feedback";

  return (
    <form
      action={action}
      aria-busy={pending}
      className="grid gap-3"
      noValidate
      ref={formRef}
      onReset={() => {
        if (state.status === "success") setEmail("");
      }}
    >
      <input
        autoComplete="off"
        hidden
        name="companyWebsite"
        tabIndex={-1}
        type="text"
      />
      <label className="grid gap-2 text-sm font-medium" htmlFor="waitlist-email">
        E-mail profissional
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-describedby={feedbackId}
          aria-invalid={invalid}
          className="h-10"
          id="waitlist-email"
          name="email"
          placeholder="nome@empresa.com"
          ref={emailRef}
          required
          type="email"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
        />
        <Button
          aria-busy={pending}
          className="h-10"
          disabled={pending}
          type="submit"
        >
          {pending ? <Spinner aria-hidden="true" className="size-4" /> : null}
          {pending ? "Enviando…" : "Entrar na lista de espera"}
        </Button>
      </div>
      <WaitlistFeedback state={state} />
    </form>
  );
}

function WaitlistFeedback({ state }: { state: WaitlistActionState }) {
  if (state.status === "idle") return null;
  const message = {
    invalid: "Informe um e-mail válido.",
    success: "Cadastro recebido. Avisaremos sobre os próximos acessos.",
    error: "Não foi possível registrar agora. Tente novamente.",
  }[state.status];

  return (
    <Alert
      data-status={state.status}
      id="waitlist-feedback"
      role={state.status === "success" ? "status" : "alert"}
      variant={
        state.status === "error" || state.status === "invalid"
          ? "destructive"
          : "default"
      }
    >
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
