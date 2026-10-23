"use client";

import { createSellerAction, updateSellerAction } from "@/actions/sellers";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  SELLER_EMAIL_MAX_LENGTH,
  SELLER_NAME_MAX_LENGTH,
} from "@/constants/sellers";
import { sellerInputSchema } from "@/lib/validation/sellers";
import type { Seller, SellerActionResult, SellerInput } from "@/types/sellers";
import { useId, useRef, useState, useTransition, type SubmitEvent } from "react";

export function SellerForm({
  seller,
  onCancel,
  onComplete,
  onBusy,
  canCreate,
  existingEmails,
}: {
  seller?: Seller;
  onCancel: () => void;
  onComplete: (result: Extract<SellerActionResult, { ok: true }>) => void;
  onBusy: (busy: boolean) => void;
  canCreate: boolean;
  existingEmails: string[];
}) {
  const id = useId();
  const [input, setInput] = useState<SellerInput>({
    fullName: seller?.name ?? "",
    email: seller?.email ?? "",
  });
  const [error, setError] = useState<Extract<
    SellerActionResult,
    { ok: false }
  > | null>(null);
  const [pending, startTransition] = useTransition();
  const locked = useRef(false);
  const canInvite = canCreate || existingEmails.includes(input.email.trim().toLowerCase());
  const fields = error?.fieldErrors;
  const nameError = fields?.fullName;
  const emailError = fields?.email;
  const labels = formLabels(seller?.name, canCreate);
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || (!seller && !canInvite)) return;
    const parsed = sellerInputSchema.safeParse(input);
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors;
      setError({
        ok: false,
        error: "Dados inválidos.",
        fieldErrors: {
          fullName: fields.fullName?.[0],
          email: fields.email?.[0],
        },
      });
      return;
    }
    locked.current = true;
    onBusy(true);
    setError(null);
    startTransition(async () => {
      try {
        const result = seller
          ? await updateSellerAction({ fullName: parsed.data.fullName, id: seller.id })
          : await createSellerAction(parsed.data);
        if (result.ok) onComplete(result);
        else setError(result);
      } catch {
        setError({
          ok: false,
          error: "Não foi possível salvar. Tente novamente.",
        });
      } finally {
        locked.current = false;
        onBusy(false);
      }
    });
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {labels.title}
        </DialogTitle>
        <DialogDescription>
          {labels.description}
        </DialogDescription>
      </DialogHeader>
      <form
        aria-label={seller ? "Editar vendedor" : "Cadastrar vendedor"}
        onSubmit={submit}
        aria-busy={pending}
        className="flex flex-col gap-6"
      >
        <FieldGroup className="gap-6">
          <Field
            data-invalid={!!nameError}
            data-disabled={pending}
          >
            <FieldLabel htmlFor={`${id}-name`}>Nome completo</FieldLabel>
            <Input
              id={`${id}-name`}
              autoFocus
              autoComplete="name"
              maxLength={SELLER_NAME_MAX_LENGTH}
              minLength={2}
              required
              disabled={pending}
              value={input.fullName}
              onChange={(event) =>
                setInput({ ...input, fullName: event.target.value })
              }
              aria-invalid={!!nameError}
              aria-describedby={
                nameError ? `${id}-name-error` : undefined
              }
            />
            <FieldError id={`${id}-name-error`}>
              {nameError}
            </FieldError>
          </Field>
          <Field
            data-invalid={!!emailError}
            data-disabled={pending}
          >
            <FieldLabel htmlFor={`${id}-email`}>E-mail</FieldLabel>
            <Input
              id={`${id}-email`}
              type="email"
              autoComplete="email"
              maxLength={SELLER_EMAIL_MAX_LENGTH}
              required
              disabled={pending || !!seller}
              readOnly={!!seller}
              aria-readonly={!!seller}
              value={input.email}
              onChange={(event) =>
                setInput({ ...input, email: event.target.value })
              }
              aria-invalid={!!emailError}
              aria-describedby={`${id}-email-description`}
            />
            {emailError ? (
              <FieldError id={`${id}-email-description`}>
                {emailError}
              </FieldError>
            ) : (
              <FieldDescription id={`${id}-email-description`}>
                {seller
                  ? "O e-mail de acesso não pode ser alterado."
                  : "Um link para definir a senha será enviado para este e-mail."}
              </FieldDescription>
            )}
          </Field>
        </FieldGroup>
        {error && !error.fieldErrors && (
          <Alert variant="destructive">
            <AlertDescription>{error.error}</AlertDescription>
          </Alert>
        )}
        {!seller && !canCreate && <Alert><AlertDescription>Todas as vagas estão ocupadas. Apenas convites já cadastrados podem ser retomados.</AlertDescription></Alert>}
        <DialogFooter>
          <Button
            data-action="cancel"
            variant="outline"
            disabled={pending}
            type="button"
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={pending || (!seller && !canInvite)}>
            {pending && <Spinner data-icon="inline-start" />}
            {labels.submit}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function formLabels(sellerName: string | undefined, canCreate: boolean) {
  if (sellerName) return { title: "Editar vendedor", description: `Atualize os dados de ${sellerName}.`, submit: "Salvar alterações" };
  if (canCreate) return { title: "Novo vendedor", description: "Cadastre um vendedor na sua empresa.", submit: "Cadastrar vendedor" };
  return { title: "Retomar convite", description: "Tente novamente um convite que não foi enviado, usando o e-mail já cadastrado.", submit: "Tentar novamente" };
}
