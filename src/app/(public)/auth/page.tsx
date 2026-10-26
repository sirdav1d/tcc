import { AuthForm } from "@/components/auth/auth-form";
import { sanitizeNextPath } from "@/helpers/auth/paths";
import { redirectAuthenticatedActor } from "@/lib/auth/page-guard";

export default async function AuthPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string | string[]; mode?: string | string[]; error?: string | string[] }>;
}) {
  await redirectAuthenticatedActor();
  const params = await searchParams;
  const nextValue = Array.isArray(params?.next) ? params.next[0] : params?.next;
  const nextPath = sanitizeNextPath(nextValue);
  const initialMode = params?.mode === "signup" || params?.mode === "recovery" ? params.mode : "signin";

  const initialError = params?.error === "callback" ? "Não foi possível concluir a autenticação pelo link. Entre novamente ou solicite outro link." : undefined;

  return <AuthForm key={`${initialMode}:${initialError ?? ""}`} nextPath={nextPath} initialMode={initialMode} initialError={initialError} />;
}
