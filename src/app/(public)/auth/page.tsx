import { ArrowUpRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { AuthForm } from "@/components/auth/auth-form";
import { BRAND_CONTENT } from "@/constants/brand";
import { sanitizeNextPath } from "@/helpers/auth/paths";
import { Card, CardContent } from "@/components/ui/card";

export default async function AuthPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextValue = Array.isArray(params?.next) ? params.next[0] : params?.next;
  const nextPath = sanitizeNextPath(nextValue);

  return (
    <main className="page-container py-10 md:py-16">
      <div className="grid w-full gap-4 lg:grid-cols-2">
        <Card className="py-0" tone="inverse">
          <CardContent className="flex h-full flex-col justify-between gap-12 p-7 md:p-10">
            <div className="flex flex-col gap-6">
              <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4 text-brass" />Seu próximo passo</p>
              <h1 className="section-title">{BRAND_CONTENT.headline}</h1>
              <p className="max-w-md leading-7 text-muted-foreground">Gestores configuram o método de vendas e acompanham a evolução do time. SDRs treinam simulações avaliadas, CRM e boss fights no ambiente da empresa.</p>
            </div>
            <div className="flex flex-col gap-5 border-t pt-6 text-sm text-muted-foreground">
              <p className="flex gap-3"><ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-brass" />Papel, empresa e jornada vinculados ao usuário autenticado.</p>
              <p className="flex gap-3"><LockKeyhole aria-hidden="true" className="size-5 shrink-0 text-brass" />Dados comerciais e telemetria separados por empresa.</p>
            </div>
          </CardContent>
        </Card>
        <AuthForm nextPath={nextPath} />
      </div>
    </main>
  );
}
