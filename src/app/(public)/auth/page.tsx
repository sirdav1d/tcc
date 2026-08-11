import Image from "next/image";
import { AuthForm } from "@/components/auth/auth-form";
import { BRAND_CONTENT } from "@/constants/brand";
import { sanitizeNextPath } from "@/helpers/auth/paths";
import { Badge } from "@/components/ui/badge";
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
    <main className="min-h-[calc(100svh-4rem)] bg-background px-6 py-10">
      <div className="mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="overflow-hidden shadow-surface">
          <Image
            alt="Profissional se preparando para uma conversa comercial"
            className="h-44 w-full object-cover"
            height={1024}
            priority
            src="/brand/commercial-preparation.webp"
            width={1536}
          />
          <CardContent className="flex h-full flex-col justify-between p-8">
          <div className="space-y-5">
            <Badge variant="outline">Acesso ao ambiente</Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              {BRAND_CONTENT.headline}
            </h1>
            <p className="leading-7 text-muted-foreground">
              Gestores configuram o método de vendas e acompanham a evolução do
              time. SDRs treinam simulações avaliadas, CRM e boss fights no
              ambiente da empresa.
            </p>
          </div>
          <div className="mt-10 grid gap-3 text-sm text-muted-foreground">
            <div className="border-l border-brass bg-secondary/40 p-4">
              Papel, tenant e jornada ficam vinculados ao usuário autenticado.
            </div>
            <div className="border-l border-brass bg-secondary/40 p-4">
              Dados comerciais e telemetria permanecem separados por empresa.
            </div>
          </div>
          </CardContent>
        </Card>
        <AuthForm nextPath={nextPath} />
      </div>
    </main>
  );
}
