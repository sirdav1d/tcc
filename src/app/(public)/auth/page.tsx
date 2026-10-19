import { ArrowUpRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { AuthForm } from "@/components/auth/auth-form";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { sanitizeNextPath } from "@/helpers/auth/paths";
import { Card, CardContent } from "@/components/ui/card";

export default async function AuthPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string | string[]; mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextValue = Array.isArray(params?.next) ? params.next[0] : params?.next;
  const nextPath = sanitizeNextPath(nextValue);
  const initialMode = params?.mode === "signup" ? "signup" : "signin";

  return (
    <main className="page-container py-10 md:py-16">
      <div className="grid w-full gap-4 lg:grid-cols-2">
        <Card className="py-0" tone="inverse">
          <CardContent className="flex h-full flex-col justify-between gap-6 p-6 md:p-8">
            <div className="flex flex-col gap-4">
              <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />Seu próximo passo</p>
              <h1 className="section-title">Seu próximo treino<br />começa&nbsp;aqui.</h1>
              <p className="max-w-md leading-7 text-muted-foreground">Pratique conversas e acompanhe sua&nbsp;evolução.</p>
            </div>
            <TrainingIllustration className="mx-auto w-full max-w-sm" kind="practice" sizes="(min-width: 1024px) 30vw, 80vw" />
            <div className="flex flex-col gap-3 border-t pt-5 text-sm text-muted-foreground">
              <p className="flex gap-3"><ShieldCheck aria-hidden="true" className="size-5 shrink-0" /><span>Uma jornada para cada&nbsp;SDR.</span></p>
              <p className="flex gap-3"><LockKeyhole aria-hidden="true" className="size-5 shrink-0" /><span>Dados separados por&nbsp;empresa.</span></p>
            </div>
          </CardContent>
        </Card>
        <AuthForm key={initialMode} nextPath={nextPath} initialMode={initialMode} />
      </div>
    </main>
  );
}
