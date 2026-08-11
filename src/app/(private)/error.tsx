"use client";

type PrivateErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function PrivateError({ error, reset }: PrivateErrorProps) {
  void error;

  return (
    <main className="grid min-h-[40vh] place-items-center p-6">
      <section className="grid max-w-md gap-4 rounded-lg border bg-card p-6 text-center shadow-sm">
        <h1 className="text-xl font-semibold">Não foi possível carregar esta área.</h1>
        <p className="text-sm text-muted-foreground">
          Tente novamente. Se o problema continuar, entre em contato com o responsável.
        </p>
        <button
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          onClick={reset}
          type="button"
        >
          Tentar novamente
        </button>
      </section>
    </main>
  );
}
