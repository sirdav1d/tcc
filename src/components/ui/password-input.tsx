"use client";

import { useId, useRef, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";

type PasswordInputProps = Omit<ComponentProps<typeof InputGroupInput>, "type" | "ref"> & Pick<ComponentProps<typeof InputGroup>, "controlSize">;

export function PasswordInput({ controlSize = "md", id, ...props }: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <InputGroup controlSize={controlSize}>
      <InputGroupInput {...props} ref={inputRef} id={inputId} type={visible ? "text" : "password"} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton size="icon-sm" aria-label={visible ? "Ocultar senha" : "Mostrar senha"} aria-pressed={visible} aria-controls={inputId} disabled={props.disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => { setVisible(!visible); inputRef.current?.focus(); }}>
          {visible ? <EyeOff /> : <Eye />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
