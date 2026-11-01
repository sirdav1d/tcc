"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { toast } from "sonner";
import type { AuthActionState } from "@/types/auth";

const AUTH_ERROR_TOAST_ID = "auth-error";

/** Prevent queued duplicates, announce each general error once and put invalid fields back in keyboard reach. */
export function useAuthSubmission(state: AuthActionState, pending: boolean) {
  const formRef = useRef<HTMLFormElement>(null);
  const locked = useRef(false);
  // Switching auth modes brings back states already announced; only new action results raise a toast.
  const announced = useRef(new WeakSet<AuthActionState>());

  useEffect(() => {
    if (pending) return;
    locked.current = false;
    if (state.error && !announced.current.has(state)) {
      announced.current.add(state);
      toast.error(state.error, { id: AUTH_ERROR_TOAST_ID });
    }
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state, pending]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (locked.current) {
      event.preventDefault();
      return;
    }
    locked.current = true;
    toast.dismiss(AUTH_ERROR_TOAST_ID);
  }

  return { formRef, onSubmit };
}
