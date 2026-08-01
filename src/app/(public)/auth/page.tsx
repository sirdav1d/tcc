import { AuthForm } from "@/components/auth/auth-form";
import { sanitizeNextPath } from "@/helpers/auth/paths";

export default async function AuthPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextValue = Array.isArray(params?.next) ? params.next[0] : params?.next;
  const nextPath = sanitizeNextPath(nextValue);

  return (
    <main className="min-h-screen bg-background px-6 py-10">
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="flex flex-col justify-between rounded-lg border bg-card p-8 shadow-sm">
          <div className="space-y-5">
            <p className="text-sm font-medium text-primary">Acesso ao ambiente</p>
            <h1 className="text-3xl font-semibold tracking-normal">
              Entre no seu sistema de performance comercial
            </h1>
            <p className="text-muted-foreground">
              Gestores configuram o método de vendas e acompanham a evolução do
              time. SDRs treinam simulações avaliadas, CRM e boss fights no
              ambiente da empresa.
            </p>
          </div>
          <div className="mt-10 grid gap-3 text-sm text-muted-foreground">
            <div className="rounded-md border bg-background p-4">
              Papel, tenant e jornada ficam vinculados ao usuário autenticado.
            </div>
            <div className="rounded-md border bg-background p-4">
              Dados comerciais e telemetria permanecem separados por empresa.
            </div>
          </div>
        </section>
        <AuthForm nextPath={nextPath} />
      </div>
    </main>
  );
}
