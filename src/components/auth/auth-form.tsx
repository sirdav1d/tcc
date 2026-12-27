"use client";

import { useActionState, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { signInAction, signUpAction } from "@/actions/auth";
import { requestPasswordResetAction } from "@/actions/password-recovery";
import { AuthFields } from "@/components/auth/auth-fields";
import { AuthModeTabs } from "@/components/auth/auth-mode-tabs";
import { AuthStatus } from "@/components/auth/auth-status";
import { BrandLoader } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { TabsContent } from "@/components/ui/tabs";
import { TypingAnimation } from "@/components/ui/typing-animation";
import { AUTH_ROUTES } from "@/constants/auth";
import { FADE_BLUR_TRANSITION, FADE_BLUR_VARIANTS } from "@/constants/motion";
import { useAuthSubmission } from "@/hooks/use-auth-submission";
import { useWholeLoader } from "@/hooks/use-loader-cycle";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { AuthActionState, AuthMode } from "@/types/auth";

const titles = { signin: "Continue sua jornada.", signup: "Crie sua conta.", recovery: "Recupere sua senha." };

export function AuthForm({ nextPath, initialMode = "signin", initialError }: { nextPath: string; initialMode?: AuthMode; initialError?: string }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [error, setError] = useState(initialError);
  function changeMode(value: AuthMode) {
    const params = new URLSearchParams({ next: nextPath });
    if (value !== "signin") params.set("mode", value);
    window.history.replaceState(null, "", `${AUTH_ROUTES.signin}?${params}`);
    setError(undefined);
    setMode(value);
  }
  return <AuthExperience mode={mode} nextPath={nextPath} onModeChange={changeMode} initialError={error} />;
}

function AuthExperience({ mode, nextPath, onModeChange, initialError }: { mode: AuthMode; nextPath: string; onModeChange: (mode: AuthMode) => void; initialError?: string }) {
  const reducedMotion = useReducedMotion();
  const animationKey = reducedMotion ? "static" : mode;
  const signin = useActionState<AuthActionState, FormData>(signInAction, { error: initialError });
  const signup = useActionState<AuthActionState, FormData>(signUpAction, {});
  const recovery = useActionState<AuthActionState, FormData>(requestPasswordResetAction, {});
  const [state, action] = { signin, signup, recovery }[mode];
  // The sign-in redirect only lands after the session, the profile and the destination render, so the loader covers that wait.
  const signingIn = useWholeLoader(signin[2]);
  const pending = signingIn || signup[2] || recovery[2];
  const [email, setEmail] = useState("");
  const { formRef, onSubmit } = useAuthSubmission(state, pending);
  function submit(event: FormEvent<HTMLFormElement>) {
    onSubmit(event);
    if (event.defaultPrevented) return;
    const submittedEmail = new FormData(event.currentTarget).get("email");
    if (typeof submittedEmail === "string") setEmail(submittedEmail);
  }
  if (state.status === "confirmation-required" || state.status === "recovery-requested") {
    const signinHref = `${AUTH_ROUTES.signin}?${new URLSearchParams({ next: nextPath })}`;
    return <AuthStatus status={state.status} preview={state.preview} actions={<>
      <Button asChild><Link href={signinHref}>Voltar para entrar<ArrowRight data-icon="inline-end" /></Link></Button>
      {mode === "recovery" && <>
        <form ref={formRef} action={action} onSubmit={submit}>
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="outline" className="w-full" disabled={pending}>{pending ? "Continuando…" : "Reenviar link"}</Button>
        </form>
        {state.preview && <Button asChild variant="outline"><Link href={`${AUTH_ROUTES.resetPassword}?preview=1`}>Definir nova senha</Link></Button>}
      </>}
    </>} />;
  }
  return <>
    <div className="auth-experience auth-mode-experience" inert={signingIn}>
      <h1 className="auth-title auth-mode-title" aria-label={titles[mode]}>
        {reducedMotion ? titles[mode] : <span aria-hidden="true"><TypingAnimation className="leading-[inherit]" duration={18} startOnView={false} showCursor={false}>{titles[mode]}</TypingAnimation></span>}
      </h1>
      <AuthModeTabs mode={mode} onModeChange={onModeChange} disabled={pending}>
        <AnimatePresence key={String(reducedMotion)} initial={false} mode="wait">
          <AuthModePanel key={animationKey} mode={mode} reducedMotion={reducedMotion}>
            <AuthFields key={mode} action={action} state={state} mode={mode} nextPath={nextPath} pending={pending} formRef={formRef} onSubmit={submit} />
          </AuthModePanel>
        </AnimatePresence>
      </AuthModeTabs>
    </div>
    {signingIn && <div className="brand-loader-enter fixed inset-0 z-50 grid place-items-center bg-background"><BrandLoader label="Entrando" /></div>}
  </>;
}

function AuthModePanel({ mode, reducedMotion, children }: { mode: AuthMode; reducedMotion: boolean; children: ReactNode }) {
  const isPresent = useIsPresent();
  return <TabsContent value={mode} forceMount asChild className="auth-mode-panel">
    <motion.div inert={!isPresent} aria-hidden={!isPresent || undefined} variants={FADE_BLUR_VARIANTS} initial="hidden" animate="visible" exit="hidden" transition={reducedMotion ? { duration: 0 } : FADE_BLUR_TRANSITION}>
      {children}
    </motion.div>
  </TabsContent>;
}
