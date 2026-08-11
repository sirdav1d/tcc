"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type PrivateErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function PrivateError({ error, reset }: PrivateErrorProps) {
  void error;

  return (
    <main className="grid min-h-[40vh] place-items-center p-6">
      <Alert className="max-w-md shadow-surface">
        <AlertTitle>Não foi possível carregar esta área.</AlertTitle>
        <AlertDescription>
          Tente novamente. Se o problema continuar, entre em contato com o responsável.
        </AlertDescription>
        <Button className="mt-3 w-fit" onClick={reset} type="button">
          Tentar novamente
        </Button>
      </Alert>
    </main>
  );
}
