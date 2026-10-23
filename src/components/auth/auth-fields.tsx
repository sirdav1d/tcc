"use client";

import { ArrowRight } from "lucide-react";
import { useState, type SubmitEventHandler, type RefObject } from "react";
import { PasswordField } from "@/components/auth/password-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { PASSWORD_MIN_LENGTH } from "@/constants/auth";
import type { AuthActionState, AuthMode } from "@/types/auth";

type AuthFieldsProps = {
  action: (payload: FormData) => void;
  state: AuthActionState;
  mode: AuthMode;
  nextPath: string;
  pending: boolean;
  formRef: RefObject<HTMLFormElement | null>;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
};

export function AuthFields({
  action,
  state,
  mode,
  nextPath,
  pending,
  formRef,
  onSubmit,
}: AuthFieldsProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const errors = state.fieldErrors;
  const label = {
    signin: "Entrar",
    signup: "Criar conta",
    recovery: "Enviar link de recuperação",
  }[mode];
 
  return (
    <form
      action={action}
      ref={formRef}
      onSubmit={onSubmit}
      className="auth-fields"
      aria-busy={pending}
    >
      <input name="next" type="hidden" value={nextPath} />
      <FieldGroup>
        {mode === "signup" && (
          <Field data-invalid={!!errors?.fullName?.length}>
            <FieldLabel htmlFor="fullName">Nome completo</FieldLabel>
            <Input
              controlSize="lg"
              id="fullName"
              name="fullName"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              placeholder="Seu nome completo"
              required
              maxLength={120}
              aria-invalid={!!errors?.fullName?.length}
              aria-describedby={
                errors?.fullName?.length ? "fullName-error" : undefined
              }
            />
            <FieldError id="fullName-error">
              {errors?.fullName?.join(" ")}
            </FieldError>
          </Field>
        )}
        <Field data-invalid={!!errors?.email?.length}>
          <FieldLabel htmlFor="email">E-mail</FieldLabel>
          <Input
            controlSize="lg"
            id="email"
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            autoComplete="email"
            placeholder="nome@empresa.com"
            required
            maxLength={254}
            aria-invalid={!!errors?.email?.length}
            aria-describedby={errors?.email?.length ? "email-error" : undefined}
          />
          <FieldError id="email-error">{errors?.email?.join(" ")}</FieldError>
        </Field>
        {mode !== "recovery" && (
          <PasswordField
            id="password"
            name="password"
            label="Senha"
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            minLength={mode === "signup" ? PASSWORD_MIN_LENGTH : undefined}
            placeholder={mode === "signup" ? "Crie uma senha" : "••••••••••••"}
            required
            errors={errors?.password}
          />
        )}
      </FieldGroup>
      {state.error && (
        <Alert variant="destructive" tabIndex={-1} data-auth-error>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <Button disabled={pending} type="submit">
        {label}
        {pending ? (
          <Spinner data-icon="inline-end" />
        ) : (
          <ArrowRight data-icon="inline-end" />
        )}
      </Button>
    </form>
  );
}
