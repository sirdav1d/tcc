import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const CRM_ROWS = [
  ["Dor", "Rampagem de 90 dias"],
  ["Autoridade", "Diretor comercial"],
  ["Timing", "60 dias"],
  ["Próximo passo", "Validar agenda"],
] as const;

export function LabyrinthVisual() {
  return (
    <Card
      aria-label="Espaço multitarefa com conversa em três mensagens, paciência estável e CRM de quatro campos preenchido em paralelo"
      className="bg-card/90 shadow-surface"
      data-level-visual="labyrinth"
      role="img"
    >
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Conversa + CRM</CardTitle>
          <Badge className="border-success/30 bg-success-soft text-success" variant="outline">
            Paciência estável
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <div className="flex min-h-80 flex-col rounded-md border bg-background p-4">
          <div className="space-y-3">
            <div className="mr-10 rounded-md border bg-muted/40 p-3 text-xs leading-5">
              Queremos resolver antes da próxima contratação.
            </div>
            <div className="ml-10 rounded-md border border-primary/25 bg-primary/10 p-3 text-xs leading-5">
              Quem aprova a decisão e qual prazo vocês consideram viável?
            </div>
            <div className="mr-10 rounded-md border bg-muted/40 p-3 text-xs leading-5">
              Eu influencio; o diretor aprova. Temos 60 dias.
            </div>
          </div>
          <div className="mt-auto pt-5">
            <div className="mb-2 flex justify-between font-mono text-[0.625rem] uppercase tracking-wider text-muted-foreground">
              <span>Paciência</span>
              <span className="text-success">78%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[78%] rounded-full bg-success" />
            </div>
          </div>
        </div>

        <div className="rounded-md border bg-muted/20 p-4">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">CRM</p>
          <dl className="mt-4 divide-y">
            {CRM_ROWS.map(([label, value]) => (
              <div className="py-3 first:pt-0 last:pb-0" key={label}>
                <dt className="text-[0.6875rem] text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-xs font-medium leading-4">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </CardContent>
    </Card>
  );
}
