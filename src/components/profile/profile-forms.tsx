"use client";

import Link from "next/link";
import { useId, useState, useTransition, type ComponentProps, type FormEvent } from "react";
import { updateProfileNameAction, updateProfilePasswordAction } from "@/actions/profile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PASSWORD_MAX_LENGTH } from "@/constants/auth";

type ProfileFormsProps = {
  demoMode: boolean;
  email: string;
  fullName: string;
};

export function ProfileForms(props: ProfileFormsProps) {
  return (
    <div className="grid flex-1 gap-4 lg:grid-cols-2">
      <PersonalDataForm {...props} />
      <PasswordForm demoMode={props.demoMode} />
    </div>
  );
}

function PersonalDataForm({ demoMode, email, fullName }: ProfileFormsProps) {
  const [status, setStatus] = useState<{ message: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = { fullName: String(new FormData(event.currentTarget).get("fullName") ?? "") };
    setStatus(null);
    startTransition(async () => {
      const result = await updateProfileNameAction(payload);
      setStatus(result.ok
        ? { message: demoMode ? "Alteração demonstrativa, não foi salva." : "Nome salvo.", error: false }
        : { message: result.error, error: true });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle><h2>Dados pessoais</h2></CardTitle>
        <CardDescription>Seu e-mail é gerenciado pela conta de acesso.</CardDescription>
      </CardHeader>
      <CardContent>
        <form aria-label="Dados pessoais" className="grid gap-4" onSubmit={submit}>
          <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
            Nome
            <Input defaultValue={fullName} maxLength={120} minLength={2} name="fullName" required />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
            E-mail
            <Input aria-readonly disabled readOnly value={email} />
          </label>
          <FormStatus status={status} />
          <Button className="justify-self-end" disabled={pending} type="submit">
            {pending ? "Salvando" : "Salvar nome"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordForm({ demoMode }: { demoMode: boolean }) {
  const [status, setStatus] = useState<{ message: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = {
      currentPassword: String(formData.get("currentPassword") ?? ""),
      password: String(formData.get("password") ?? ""),
      confirmation: String(formData.get("confirmation") ?? ""),
    };
    setStatus(null);
    startTransition(async () => {
      const result = await updateProfilePasswordAction(payload);
      setStatus(result.ok
        ? { message: demoMode ? "Alteração demonstrativa, não foi salva." : "Senha alterada.", error: false }
        : { message: result.error, error: true });
      if (result.ok) form.reset();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle><h2>Senha</h2></CardTitle>
        <CardDescription>Confirme a senha atual antes de definir uma nova.</CardDescription>
      </CardHeader>
      <CardContent>
        <form aria-label="Senha" className="grid gap-4" onSubmit={submit}>
          <PasswordField autoComplete="current-password" label="Senha atual" name="currentPassword" minLength={1} />
          <PasswordField autoComplete="new-password" label="Nova senha" name="password" minLength={8} />
          <PasswordField autoComplete="new-password" label="Confirmar nova senha" name="confirmation" minLength={8} />
          <FormStatus status={status} loginRecovery={Boolean(status?.error)} />
          <Button className="justify-self-end" disabled={pending} type="submit">
            {pending ? "Alterando" : "Alterar senha"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordField({ label, ...props }: { label: string } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      <PasswordInput maxLength={PASSWORD_MAX_LENGTH} required {...props} id={id} />
    </div>
  );
}

function FormStatus({ status, loginRecovery = false }: {
  status: { message: string; error: boolean } | null;
  loginRecovery?: boolean;
}) {
  if (!status) return null;
  return (
    <div className={status.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"} role={status.error ? "alert" : "status"}>
      {status.message}
      {loginRecovery ? <> <Link className="underline underline-offset-4" href="/auth?next=/perfil">Entrar novamente</Link></> : null}
    </div>
  );
}
