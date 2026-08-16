import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ClosingVisual() {
  return (
    <Card
      aria-label="Passagem de bastão com resumo para o closer e reunião confirmada com decisor, resultado, data e próximo responsável"
      className="bg-card/90 shadow-surface"
      data-level-visual="closing"
      role="img"
    >
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Passagem de bastão</CardTitle>
          <Badge className="border-success/30 bg-success-soft text-success" variant="outline">
            Confirmado
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-md border bg-background p-4">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Resumo para o closer
          </p>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Decisor</dt>
              <dd className="mt-1 font-medium">Rafael · Diretor comercial</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Resultado esperado</dt>
              <dd className="mt-1 font-medium">Reduzir a rampagem antes da próxima contratação</dd>
            </div>
          </dl>
          <div className="mt-5 flex items-center gap-3 border-t pt-4 text-xs">
            <span className="grid size-6 place-items-center rounded-full bg-success-soft text-success">✓</span>
            <span>Próximo passo registrado</span>
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-md border border-brass/35 bg-brass-soft/45">
          <div className="border-b border-brass/25 px-4 py-3">
            <p className="font-mono text-[0.625rem] uppercase tracking-wider text-muted-foreground">
              Reunião confirmada
            </p>
          </div>
          <div className="grid flex-1 place-items-center px-4 py-8 text-center">
            <div>
              <p className="font-heading text-5xl font-semibold">21</p>
              <p className="mt-1 text-sm font-medium">Agosto · 10h30</p>
              <div className="mx-auto my-5 h-px w-16 bg-brass/50" />
              <p className="text-xs text-muted-foreground">Próximo responsável</p>
              <p className="mt-1 text-sm font-semibold">Marina · Closer</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
