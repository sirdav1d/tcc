"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { previewPasswordResetAction } from "@/actions/password-recovery";
import { PasswordField } from "@/components/auth/password-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { AUTH_ROUTES, PASSWORD_MIN_LENGTH } from "@/constants/auth";
import { useAuthSubmission } from "@/hooks/use-auth-submission";
import type { AuthActionState } from "@/types/auth";

export function PasswordResetForm({ submitAction = previewPasswordResetAction }: { submitAction?: (state: AuthActionState, formData: FormData) => Promise<AuthActionState> }) {
  const [state, action, pending] = useActionState<AuthActionState, FormData>(submitAction, {});
  const { formRef, onSubmit } = useAuthSubmission(state, pending);
  return <section className="auth-experience auth-form-enter">
    <h1 className="auth-title">Crie sua nova senha.</h1>
    <form className="auth-fields" ref={formRef} action={action} onSubmit={onSubmit} aria-busy={pending}>
      <FieldGroup>
        <PasswordField id="password" name="password" label="Nova senha" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} description={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres.`} errors={state.fieldErrors?.password} />
        <PasswordField id="confirmPassword" name="confirmPassword" label="Confirmar nova senha" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} errors={state.fieldErrors?.confirmPassword} />
      </FieldGroup>
      {state.error && <Alert variant="destructive" tabIndex={-1} data-auth-error><AlertDescription>{state.error}</AlertDescription></Alert>}
      <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar nova senha"}{pending ? <Spinner data-icon="inline-end" /> : <ArrowRight data-icon="inline-end" />}</Button>
    </form>
    <Button asChild variant="ghost"><Link href={AUTH_ROUTES.signin}>Voltar para entrar</Link></Button>
  </section>;
}
