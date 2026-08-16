import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LEADERSHIP_METRICS } from "@/constants/landing";

export function LeadershipPreview() {
  return (
    <Card className="motion-panel bg-card/95 shadow-surface">
      <CardHeader className="border-b">
        <CardTitle>Visão da liderança</CardTitle>
        <CardDescription>Acompanhe o treinamento e decida com os resultados.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {LEADERSHIP_METRICS.map((metric) => (
            <div className="rounded-md border bg-background p-3" key={metric.label}>
              <p className="text-xs text-muted-foreground">{metric.label}</p>
              <p className="mt-2 font-heading text-2xl font-semibold">{metric.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
            </div>
          ))}
        </div>
        <div className="rounded-md border bg-background p-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Evolução da equipe</p>
              <p className="text-xs text-muted-foreground">Score médio em seis semanas</p>
            </div>
            <span className="text-sm font-semibold text-success">+30 pontos</span>
          </div>
          <svg
            aria-label="Evolução de 54 para 84 pontos"
            className="mt-4 h-28 w-full"
            role="img"
            viewBox="0 0 560 120"
          >
            <path
              d="M12 100 C90 92 118 82 176 86 S270 62 330 66 S432 32 548 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
        </div>
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 rounded-md border bg-background p-3 text-sm">
          <div>
            <p className="font-medium">Amanda Costa</p>
            <p className="text-xs text-muted-foreground">Progresso recente</p>
          </div>
          <span>92%</span>
          <Badge variant="secondary">Pronto</Badge>
        </div>
      </CardContent>
    </Card>
  );
}
