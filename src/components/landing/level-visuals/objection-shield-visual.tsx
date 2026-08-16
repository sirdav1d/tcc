import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const RESPONSE_STEPS = [
  { number: "01", label: "Acolher", position: "left-3 top-4 sm:left-8" },
  { number: "02", label: "Isolar", position: "right-3 top-4 sm:right-8" },
  { number: "03", label: "Responder", position: "bottom-4 left-1/2 -translate-x-1/2" },
] as const;

export function ObjectionShieldVisual() {
  return (
    <Card
      aria-label="Escudo de objeção que conecta a objeção central treinamento não é prioridade às respostas acolher, isolar e responder"
      className="bg-card/90 shadow-surface"
      data-level-visual="objection-shield"
      role="img"
    >
      <CardHeader className="border-b">
        <CardTitle>Tratamento da objeção</CardTitle>
      </CardHeader>
      <CardContent className="relative h-[25rem] overflow-hidden p-0">
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-brass"
          preserveAspectRatio="none"
          viewBox="0 0 560 400"
        >
          <path
            d="M92 80 L280 44 L468 80 L438 240 Q410 330 280 370 Q150 330 122 240 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M174 108 L238 170 M386 108 L322 170 M280 288 L280 330" fill="none" stroke="currentColor" strokeDasharray="4 5" />
        </svg>

        {RESPONSE_STEPS.map((step) => (
          <div
            className={`absolute z-10 w-28 rounded-md border bg-background p-3 text-center sm:w-32 ${step.position}`}
            key={step.number}
          >
            <p className="font-mono text-[0.625rem] text-brass">{step.number}</p>
            <p className="mt-1 text-sm font-semibold">{step.label}</p>
          </div>
        ))}

        <div className="absolute left-1/2 top-1/2 z-10 w-52 -translate-x-1/2 -translate-y-1/2 rounded-md border border-primary/30 bg-primary p-5 text-center text-primary-foreground shadow-surface sm:w-64">
          <p className="font-mono text-[0.625rem] uppercase tracking-wider text-primary-foreground/65">
            Objeção central
          </p>
          <p className="mt-2 text-sm font-semibold leading-5">“Treinamento não é prioridade agora.”</p>
        </div>
      </CardContent>
    </Card>
  );
}
