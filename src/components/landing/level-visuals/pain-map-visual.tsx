import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const PAIN_STAGES = [
  { label: "Sintoma", value: "Rampagem lenta" },
  { label: "Impacto", value: "Gestores corrigem o básico" },
  { label: "Prioridade", value: "Antes da próxima contratação" },
] as const;

export function PainMapVisual() {
  return (
    <Card
      aria-label="Mapa de dor conectando o sintoma rampagem lenta ao impacto de dois meses de meta atrasada e à prioridade antes da próxima contratação"
      className="bg-card/90 shadow-surface"
      data-level-visual="pain-map"
      role="img"
    >
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Mapa da dor</CardTitle>
          <Badge className="border-brass/30 bg-brass-soft/60 text-foreground" variant="outline">
            Impacto quantificado
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="relative grid gap-4 sm:grid-cols-3 sm:py-8">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden h-full w-full text-brass sm:block"
          preserveAspectRatio="none"
          viewBox="0 0 620 210"
        >
          <path
            d="M98 108 C210 18 382 190 522 96"
            fill="none"
            stroke="currentColor"
            strokeDasharray="5 6"
            strokeWidth="2"
          />
        </svg>
        {PAIN_STAGES.map((stage, index) => (
          <div
            className={`relative z-10 min-h-36 rounded-md border p-4 ${
              index === 1 ? "border-brass bg-brass-soft/55" : "bg-background"
            }`}
            key={stage.label}
          >
            <p className="font-mono text-[0.625rem] uppercase tracking-wider text-muted-foreground">
              {stage.label}
            </p>
            <p className="mt-3 text-sm font-semibold leading-5">{stage.value}</p>
            {index === 1 ? (
              <p className="mt-4 font-heading text-2xl font-semibold">2 meses</p>
            ) : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
