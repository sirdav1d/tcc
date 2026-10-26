"use client";

import { useState } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { PASSWORD_MAX_LENGTH } from "@/constants/auth";

type PasswordFieldProps = {
  name: "password" | "confirmPassword";
  id: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  required?: boolean;
  disabled?: boolean;
  errors?: string[];
  description?: string;
  placeholder?: string;
};

export function PasswordField({ id, label, errors, description, ...props }: PasswordFieldProps) {
  // Keep rejected submissions editable; this value disappears with the field.
  const [value, setValue] = useState("");
  const describedBy = [description && `${id}-description`, errors?.length && `${id}-error`].filter(Boolean).join(" ") || undefined;

  return (
    <Field data-invalid={!!errors?.length} data-disabled={props.disabled}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <PasswordInput {...props} controlSize="lg" id={id} value={value} onChange={(event) => setValue(event.target.value)} maxLength={PASSWORD_MAX_LENGTH} aria-invalid={!!errors?.length} aria-describedby={describedBy} />
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      <FieldError id={`${id}-error`}>{errors?.join(" ")}</FieldError>
    </Field>
  );
}
