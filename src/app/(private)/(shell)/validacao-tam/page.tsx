import { TamForm } from "@/components/tam/tam-form";
import { requirePageActor } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

export default async function TamPage() {
  await requirePageActor("sdr", "/validacao-tam");

  return (
      <main className="mx-auto grid w-full max-w-4xl gap-6 px-4 py-8">
        <div>
          <p className="text-sm text-muted-foreground">Validação acadêmica</p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Avalie a experiência
          </h1>
        </div>
        <TamForm />
      </main>
  );
}
