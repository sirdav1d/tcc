"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  void error;

  return (
    <html lang="pt-BR">
      <body className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <main className="grid max-w-md">
          <Alert className="shadow-surface">
          <AlertTitle>Ocorreu um erro inesperado.</AlertTitle>
          <AlertDescription>
            Atualize a tentativa para continuar usando a aplicação.
          </AlertDescription>
          <Button className="mt-3 w-fit" onClick={reset} type="button">
            Tentar novamente
          </Button>
          </Alert>
        </main>
      </body>
    </html>
  );
}
