"use client";

import { useEffect, useRef, type FormEvent } from "react";
import type { AuthActionState } from "@/types/auth";

/** Prevent queued duplicates and put server validation back in keyboard reach. */
export function useAuthSubmission(state: AuthActionState, pending: boolean) {
  const formRef = useRef<HTMLFormElement>(null);
  const locked = useRef(false);

  useEffect(() => {
    if (pending) return;
    locked.current = false;
    const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-auth-error]');
    target?.focus();
  }, [state, pending]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (locked.current) {
      event.preventDefault();
      return;
    }
    locked.current = true;
  }

  return { formRef, onSubmit };
}
