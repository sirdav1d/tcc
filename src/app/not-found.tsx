import Link from "next/link";
import { FileQuestion } from "lucide-react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
      <Empty className="max-w-md bg-card shadow-surface">
        <EmptyHeader>
          <EmptyMedia variant="icon"><FileQuestion /></EmptyMedia>
          <EmptyTitle>Página não encontrada.</EmptyTitle>
          <EmptyDescription>
            O endereço informado não corresponde a uma página disponível.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/">Voltar para o início</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
