import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AuthStatus } from "@/components/auth/auth-status";
import { Button } from "@/components/ui/button";
import { AUTH_ROUTES } from "@/constants/auth";

export default async function PasswordUpdatedPage({ searchParams }: { searchParams?: Promise<{ preview?: string | string[]; updated?: string | string[] }> }) {
  const params = await searchParams;
  if (params?.preview !== "1" && params?.updated !== "1") return <AuthStatus status="expired" actions={<Button asChild><Link href={AUTH_ROUTES.recovery}>Solicitar novo link<ArrowRight data-icon="inline-end" /></Link></Button>} />;
  return <AuthStatus status="password-updated" preview actions={<Button asChild><Link href={AUTH_ROUTES.signin}>Entrar<ArrowRight data-icon="inline-end" /></Link></Button>} />;
}
