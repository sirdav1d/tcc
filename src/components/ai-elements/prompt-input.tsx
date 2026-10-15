"use client";

// Adapted from the AI Elements registry for controlled, text-only conversations.
// https://elements.ai-sdk.dev/components/prompt-input
// The owning hook clears successful answers and retains failed ones for retry.
import { useState, type ComponentProps, type FormEvent, type KeyboardEventHandler } from "react";
import { CornerDownLeftIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

type PromptInputMessage = { text: string; files: never[] };
type PromptInputProps = Omit<ComponentProps<"form">, "onSubmit"> & {
  onSubmit: (message: PromptInputMessage, event: FormEvent<HTMLFormElement>) => void;
};

export function PromptInput({ className, onSubmit, children, ...props }: PromptInputProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const text = String(formData.get("message") ?? "");
    onSubmit({ text, files: [] }, event);
  }

  return (
    <form className={cn("w-full", className)} onSubmit={handleSubmit} {...props}>
      <InputGroup className="overflow-hidden bg-background">{children}</InputGroup>
    </form>
  );
}

export function PromptInputBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("contents", className)} {...props} />;
}

export function PromptInputTextarea({ className, onKeyDown, ...props }: ComponentProps<typeof InputGroupTextarea>) {
  const [isComposing, setIsComposing] = useState(false);
  const handleKeyDown: KeyboardEventHandler<HTMLTextAreaElement> = (event) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "Enter") return;
    if (isComposing || event.nativeEvent.isComposing || event.shiftKey) return;
    event.preventDefault();
    const { form } = event.currentTarget;
    const submitButton = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submitButton?.disabled) return;
    form?.requestSubmit();
  };

  return (
    <InputGroupTextarea
      className={cn("field-sizing-content max-h-48 min-h-16", className)}
      name="message"
      onCompositionEnd={() => setIsComposing(false)}
      onCompositionStart={() => setIsComposing(true)}
      onKeyDown={handleKeyDown}
      {...props}
    />
  );
}

export function PromptInputFooter({ className, ...props }: Omit<ComponentProps<typeof InputGroupAddon>, "align">) {
  return <InputGroupAddon align="block-end" className={cn("justify-between gap-1", className)} {...props} />;
}

type PromptInputSubmitProps = ComponentProps<typeof InputGroupButton> & {
  status?: "ready" | "submitted";
};

export function PromptInputSubmit({ status = "ready", children, ...props }: PromptInputSubmitProps) {
  return (
    <InputGroupButton aria-label="Enviar resposta" size="icon-sm" type="submit" variant="default" {...props}>
      {children ?? (status === "submitted" ? <Spinner aria-hidden /> : <CornerDownLeftIcon aria-hidden className="size-4" />)}
    </InputGroupButton>
  );
}
