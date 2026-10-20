"use client";

import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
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
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const describedBy = [description && `${id}-description`, errors?.length && `${id}-error`].filter(Boolean).join(" ") || undefined;

  return (
    <Field data-invalid={!!errors?.length} data-disabled={props.disabled}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup controlSize="lg">
        <InputGroupInput {...props} ref={inputRef} id={id} value={value} onChange={(event) => setValue(event.target.value)} type={visible ? "text" : "password"} maxLength={PASSWORD_MAX_LENGTH} aria-invalid={!!errors?.length} aria-describedby={describedBy} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-sm" aria-label={visible ? "Ocultar senha" : "Mostrar senha"} aria-pressed={visible} aria-controls={id} disabled={props.disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => { setVisible(!visible); inputRef.current?.focus(); }}>
            {visible ? <EyeOff /> : <Eye />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      <FieldError id={`${id}-error`}>{errors?.join(" ")}</FieldError>
    </Field>
  );
}
