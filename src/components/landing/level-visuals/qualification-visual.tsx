import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function QualificationVisual() {
  return (
    <Card
      aria-label="Árvore de decisão de triagem com resumo do lead, ramificações ICP confirmado e Red flag, e resultado desqualificar com contexto"
      className="bg-card/90 shadow-surface"
      data-level-visual="qualification"
      role="img"
    >
      <CardHeader className="border-b">
        <CardTitle>Decisão de triagem</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-[minmax(0,0.85fr)_2rem_minmax(0,1.15fr)] items-center gap-2 sm:gap-4">
        <div className="rounded-md border bg-background p-3 sm:p-4">
          <p className="font-mono text-[0.625rem] uppercase tracking-wider text-muted-foreground">
            Lead
          </p>
          <p className="mt-2 text-sm font-semibold">Norte Sistemas</p>
          <dl className="mt-3 space-y-2 text-xs text-muted-foreground">
            <div>
              <dt>Equipe</dt>
              <dd className="font-medium text-foreground">18 vendedores</dd>
            </div>
            <div>
              <dt>Operação</dt>
              <dd className="font-medium text-foreground">B2B consultiva</dd>
            </div>
          </dl>
        </div>

        <div className="relative h-px bg-border">
          <span className="absolute -right-1 -top-1 size-2 rotate-45 border-r border-t" />
        </div>

        <div className="grid gap-3">
          <div className="rounded-md border border-success/30 bg-success-soft p-3">
            <Badge className="bg-success text-white" variant="secondary">
              ICP confirmado
            </Badge>
            <p className="mt-2 text-xs">Avançar para descoberta</p>
          </div>
          <div className="rounded-md border border-destructive/25 bg-destructive/5 p-3">
            <Badge className="text-destructive" variant="outline">
              Red flag
            </Badge>
            <p className="mt-2 text-xs text-muted-foreground">Sem processo comercial definido</p>
            <p className="mt-3 border-t pt-3 text-xs font-semibold text-destructive">
              Desqualificar com contexto
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
