import { Gauge, MessagesSquare, Trophy, Users } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import type { OverviewSnapshot } from "@/types/overview";

export function OverviewMetrics({ overview, activeSdrs }: { overview: OverviewSnapshot; activeSdrs: number }) {
  const metrics = [
    { label: "Vendedores ativos", value: activeSdrs, detail: "praticaram no período", icon: Users },
    { label: "Treinos avaliados", value: overview.evaluatedAttempts, detail: "tentativas encerradas no período", icon: MessagesSquare },
    { label: "Retenção de paciência", value: percent(overview.averagePatienceRetention), detail: "média nos treinos avaliados", icon: Gauge },
    { label: "Vitórias nas simulações", value: percent(overview.winRate), detail: `${overview.wins} de ${overview.evaluatedAttempts} tentativas`, icon: Trophy },
  ];
  return <section aria-label="Indicadores da equipe" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(({ label, value, detail, icon: Icon }) => (
    <Card variant="metric" key={label}>
      <CardHeader><CardDescription>{label}</CardDescription><CardAction><Icon aria-hidden="true" className="size-4 text-muted-foreground" /></CardAction></CardHeader>
      <CardContent><p className="font-heading text-3xl leading-9 font-semibold">{value}</p><p className="mt-1.5 text-xs text-muted-foreground">{detail}</p></CardContent>
    </Card>
  ))}</section>;
}

function percent(value: number | null) { return value === null ? "—" : `${value}%`; }
