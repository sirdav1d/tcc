import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
      <section className="grid max-w-md gap-4 rounded-lg border bg-card p-6 text-center shadow-sm">
        <h1 className="text-xl font-semibold">Página não encontrada.</h1>
        <p className="text-sm text-muted-foreground">
          O endereço informado não corresponde a uma página disponível.
        </p>
        <Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" href="/">
          Voltar para o início
        </Link>
      </section>
    </main>
  );
}
