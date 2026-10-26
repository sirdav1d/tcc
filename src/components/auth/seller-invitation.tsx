"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { setInvitationPasswordAction } from "@/actions/seller-invitation";
import { PasswordResetForm } from "@/components/auth/password-reset-form";
import { AuthStatus } from "@/components/auth/auth-status";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

export function SellerInvitation() {
  const [state, setState] = useState<"pending" | "ready" | "expired">("pending");
  useEffect(() => {
    let active = true;
    async function confirm() {
      const client = createBrowserSupabaseClient();
      const params = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      if (accessToken && refreshToken) {
        window.history.replaceState(null, "", window.location.pathname);
        const session = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (session.error) throw session.error;
      }
      const { data, error } = await client.auth.getUser();
      const valid = !error && data.user?.invited_at && data.user.app_metadata.cernify_invitation_pending === true;
      if (active) setState(valid ? "ready" : "expired");
    }
    confirm().catch(() => { if (active) setState("expired"); });
    return () => { active = false; };
  }, []);
  if (state === "pending") return <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Spinner />Confirmando seu convite...</p>;
  if (state === "expired") return <AuthStatus status="expired" actions={<Button asChild><Link href="/auth">Voltar para entrar</Link></Button>} />;
  return <PasswordResetForm submitAction={setInvitationPasswordAction} />;
}
