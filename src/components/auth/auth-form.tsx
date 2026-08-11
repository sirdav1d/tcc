"use client";

import { useActionState, useState } from "react";
import { signInAction, signUpAction } from "@/actions/auth";
import { AuthFields } from "@/components/auth/auth-fields";
import { AuthModeTabs, type AuthMode } from "@/components/auth/auth-mode-tabs";

export function AuthForm({ nextPath }: { nextPath: string }) {
  const [mode, setMode] = useState<AuthMode>("signin");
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
      <AuthModeTabs mode={mode} onModeChange={setMode} />
      <AuthFields
        action={mode === "signin" ? signInFormAction : signUpFormAction}
        error={state.error}
        mode={mode}
        nextPath={nextPath}
        pending={pending}
      />
    </section>
  );
}
