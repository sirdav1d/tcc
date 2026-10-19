"use client";

import { useActionState, useState } from "react";
import { signInAction, signUpAction } from "@/actions/auth";
import { AuthFields } from "@/components/auth/auth-fields";
import { AuthModeTabs, type AuthMode } from "@/components/auth/auth-mode-tabs";
import { Card, CardContent } from "@/components/ui/card";

export function AuthForm({ nextPath, initialMode = "signin" }: { nextPath: string; initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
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
    <Card className="order-first lg:order-none">
      <CardContent className="p-2 md:p-4">
        <AuthModeTabs mode={mode} onModeChange={setMode} />
        <AuthFields
          action={mode === "signin" ? signInFormAction : signUpFormAction}
          error={state.error}
          mode={mode}
          nextPath={nextPath}
          pending={pending}
        />
      </CardContent>
    </Card>
  );
}
