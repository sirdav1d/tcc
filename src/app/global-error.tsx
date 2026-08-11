"use client";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  void error;

  return (
    <html lang="pt-BR">
      <body className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <main className="grid max-w-md gap-4 rounded-lg border bg-card p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold">Ocorreu um erro inesperado.</h1>
          <p className="text-sm text-muted-foreground">
            Atualize a tentativa para continuar usando a aplicação.
          </p>
          <button
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            onClick={reset}
            type="button"
          >
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  );
}
