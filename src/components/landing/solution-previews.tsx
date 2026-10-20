import { CalendarClock, ChevronRight } from "lucide-react";
import { DemoMessage } from "@/components/landing/demo-message";
import { MockFrame } from "@/components/landing/mock-frame";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemContent, ItemMedia } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { preventOrphan } from "@/helpers/prevent-orphan";

const handoffDetails = [
  ["Pedido inicial", "500 caixas · 30 × 20 × 15 cm"],
  ["Consumo mensal", "3 mil caixas"],
  ["Motivo da compra", "Reposição após atraso do fornecedor."],
  ["Condições combinadas", "Entrega na terça · frete 30% menor"],
] as const;

export function HandoffPreview() {
  return (
    <div className="landing-handoff-wrap">
      <MockFrame title="Passagem para finalizar a venda" className="landing-handoff">
        <div className="landing-handoff-body">
          <DemoMessage message={{ speaker: "Vendedor", text: "A Camila vai finalizar o pedido com você. Ela pode te chamar hoje às 14h?" }} />
          <DemoMessage message={{ speaker: "Cliente", text: "Pode, sim. Fico no aguardo." }} />
          <DemoMessage message={{ speaker: "Vendedor", text: "Combinado, a Camila te chama às 14h. Obrigado e bom dia." }} />
          <Separator className="landing-handoff-divider" />
          <dl className="landing-handoff-details">
            {handoffDetails.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{preventOrphan(value)}</dd></div>)}
          </dl>
        </div>
      </MockFrame>
      <Item asChild variant="card" size="lg" className="landing-calendar"><aside aria-label="Próximo passo combinado">
        <ItemMedia variant="accent"><CalendarClock aria-hidden="true" /></ItemMedia>
        <ItemContent className="gap-0"><p>{preventOrphan("Finalizar o pedido das 500 caixas.")}</p><p>Hoje, às 14h</p><span>Responsável: Camila</span></ItemContent>
      </aside></Item>
    </div>
  );
}

const history = [
  { title: "500 caixas de papelão", date: "Hoje, às 10h32", score: 80 },
  { title: "2 mil etiquetas", date: "Ontem, às 16h10", score: 60 },
  { title: "20 bobinas de filme", date: "14 out, às 09h20", score: 30 },
] as const;

export function FeedbackPreview() {
  return (
    <MockFrame title="Resultados do vendedor" className="landing-feedback">
      <div className="landing-feedback-body">
        <div className="landing-seller-summary">
          <div className="landing-seller"><Avatar className="size-11"><AvatarImage src="/landing/seller.webp" alt="Rafael Lima" /><AvatarFallback>RL</AvatarFallback></Avatar><div><strong>Rafael Lima</strong><span>Vendedor</span></div></div>
          <div className="landing-seller-metric"><strong>3</strong><span>Treinos concluídos</span></div>
          <div className="landing-seller-metric"><strong>80%</strong><span>Acerto no último treino</span></div>
        </div>
        <Separator />
        <div className="landing-feedback-grid">
          <div className="landing-history"><h4>Histórico de interações</h4><ol>
            {history.map((item, index) => <Item asChild key={item.title} variant={index === 0 ? "inverse" : "preview"} size="preview"><li aria-current={index === 0 ? "true" : undefined}><ItemContent className="gap-0"><p>{preventOrphan(item.title)}</p><span>{item.date}</span><strong>{item.score}% de acerto</strong></ItemContent>{index === 0 && <ChevronRight aria-hidden="true" />}</li></Item>)}
          </ol></div>
          <Card tone="muted" size="sm" className="landing-interaction-report">
            <CardHeader>
              <CardTitle role="heading" aria-level={4}>Relatório da interação</CardTitle>
              <CardDescription className="landing-report-date">500 caixas · Hoje, às 10h32</CardDescription>
            </CardHeader>
            <CardContent>
            <p className="landing-report-score">4 de 5 critérios atendidos</p>
            <Progress className="landing-report-progress" tone="primary" value={80} aria-label="Critérios atendidos na prática selecionada" />
            <dl>
              <div><dt>O que fez bem</dt><dd>{preventOrphan("Combinou com o cliente o retorno da Camila às 14h.")}</dd></div>
              <div><dt>O que faltou</dt><dd>{preventOrphan("Não identificou quem aprova o pedido.")}</dd></div>
              <Item asChild variant="highlight" size="preview" className="p-2.5"><div className="landing-report-next"><dt>No próximo treino</dt><dd>{preventOrphan("Confirmar quem aprova a compra antes de passar o pedido para a Camila.")}</dd></div></Item>
            </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </MockFrame>
  );
}
