import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { updateRecoveredPasswordAction } from "@/actions/password-recovery";
import { AuthStatus } from "@/components/auth/auth-status";
import { PasswordResetForm } from "@/components/auth/password-reset-form";
import { Button } from "@/components/ui/button";
import { AUTH_ROUTES } from "@/constants/auth";
import { getPasswordRecoveryUserId } from "@/lib/auth/password-recovery";
import { hasSupabasePublicEnv } from "@/lib/supabase/clients";

export default async function ResetPasswordPage({ searchParams }: { searchParams?: Promise<{ preview?: string | string[]; error?: string | string[] }> }) {
  const params = await searchParams;
  if (!hasSupabasePublicEnv()) {
    // The local demo without Supabase keeps the reset page as an explicit preview.
    if (params?.preview === "1" && !params.error) return <PasswordResetForm />;
  } else if (await getPasswordRecoveryUserId()) {
    return <PasswordResetForm submitAction={updateRecoveredPasswordAction} />;
  }
  return <AuthStatus status="expired" actions={<>
    <Button asChild><Link href={AUTH_ROUTES.recovery}>Solicitar novo link<ArrowRight data-icon="inline-end" /></Link></Button>
    <Button asChild variant="ghost"><Link href={AUTH_ROUTES.signin}>Voltar para entrar</Link></Button>
  </>} />;
}
