import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AuthStatus } from "@/components/auth/auth-status";
import { PasswordResetForm } from "@/components/auth/password-reset-form";
import { Button } from "@/components/ui/button";
import { AUTH_ROUTES } from "@/constants/auth";

export default async function ResetPasswordPage({ searchParams }: { searchParams?: Promise<{ preview?: string | string[]; error?: string | string[] }> }) {
  const params = await searchParams;
  if (params?.preview === "1" && !params.error) return <PasswordResetForm />;
  return <AuthStatus status="expired" actions={<>
    <Button asChild><Link href={AUTH_ROUTES.recovery}>Solicitar novo link<ArrowRight data-icon="inline-end" /></Link></Button>
    <Button asChild variant="ghost"><Link href={AUTH_ROUTES.signin}>Voltar para entrar</Link></Button>
  </>} />;
}
