import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const DISC_FLASHCARDS = [
  { letter: "D", trait: "Direto", selected: false },
  { letter: "i", trait: "Influente", selected: true },
  { letter: "S", trait: "Estável", selected: false },
  { letter: "C", trait: "Analítico", selected: false },
] as const;

export function FundamentalsVisual() {
  return (
    <Card
      aria-label="Canvas de aprendizagem com quatro flashcards DiSC e checklist do método com três de quatro itens revisados"
      className="bg-card/90 shadow-surface"
      data-level-visual="fundamentals"
      role="img"
    >
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Canvas de aprendizagem</CardTitle>
          <Badge className="border-info/25 bg-info-soft text-info" variant="outline">
            Sandbox
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="mb-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Perfis DiSC
          </p>
          <div className="grid grid-cols-2 gap-3">
            {DISC_FLASHCARDS.map((card) => (
              <div
                className={`grid min-h-24 place-items-center rounded-md border p-3 text-center ${
                  card.selected ? "border-brass bg-brass-soft/60" : "bg-background"
                }`}
                key={card.letter}
              >
                <div>
                  <p className="font-heading text-2xl font-semibold">{card.letter}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{card.trait}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col rounded-md border bg-background p-4">
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Método comercial
          </p>
          <ul className="mt-4 space-y-3 text-sm">
            {["Abertura", "Triagem", "Investigação", "Próximo passo"].map(
              (item, index) => (
                <li className="flex items-center gap-3" key={item}>
                  <span
                    className={`grid size-5 place-items-center rounded-full border text-[0.625rem] ${
                      index < 3
                        ? "border-success bg-success-soft text-success"
                        : "text-muted-foreground"
                    }`}
                  >
                    {index < 3 ? "✓" : "4"}
                  </span>
                  <span>{item}</span>
                </li>
              ),
            )}
          </ul>
          <div className="mt-auto pt-6">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Progresso</span>
              <span className="font-medium">3/4 revisados</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-3/4 rounded-full bg-success" />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
