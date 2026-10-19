import Image from "next/image";
import { CalendarClock, ChevronRight } from "lucide-react";
import { DemoMessage } from "@/components/landing/demo-message";
import { MockFrame } from "@/components/landing/mock-frame";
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
          <dl className="landing-handoff-details">
            {handoffDetails.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{preventOrphan(value)}</dd></div>)}
          </dl>
        </div>
      </MockFrame>
      <aside className="landing-calendar" aria-label="Próximo passo combinado">
        <span className="landing-calendar-icon"><CalendarClock aria-hidden="true" /></span>
        <div><p>{preventOrphan("Finalizar o pedido das 500 caixas.")}</p><p>Hoje, às 14h</p><span>Responsável: Camila</span></div>
      </aside>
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
          <div className="landing-seller"><Image src="/landing/seller.webp" width={44} height={44} alt="Rafael Lima" /><div><strong>Rafael Lima</strong><span>Vendedor</span></div></div>
          <div className="landing-seller-metric"><strong>3</strong><span>Treinos concluídos</span></div>
          <div className="landing-seller-metric"><strong>80%</strong><span>Acerto no último treino</span></div>
        </div>
        <div className="landing-feedback-grid">
          <div className="landing-history"><h4>Histórico de interações</h4><ol>
            {history.map((item, index) => <li key={item.title} aria-current={index === 0 ? "true" : undefined}><p>{preventOrphan(item.title)}</p><span>{item.date}</span><strong>{item.score}% de acerto</strong>{index === 0 && <ChevronRight aria-hidden="true" />}</li>)}
          </ol></div>
          <div className="landing-interaction-report">
            <h4>Relatório da interação</h4><span className="landing-report-date">500 caixas · Hoje, às 10h32</span>
            <p className="landing-report-score">4 de 5 critérios atendidos</p>
            <div className="landing-report-progress" role="progressbar" aria-label="Critérios atendidos na prática selecionada" aria-valuenow={80} aria-valuemin={0} aria-valuemax={100}><span /></div>
            <dl>
              <div><dt>O que fez bem</dt><dd>{preventOrphan("Combinou com o cliente o retorno da Camila às 14h.")}</dd></div>
              <div><dt>O que faltou</dt><dd>{preventOrphan("Não identificou quem aprova o pedido.")}</dd></div>
              <div className="landing-report-next"><dt>No próximo treino</dt><dd>{preventOrphan("Confirmar quem aprova a compra antes de passar o pedido para a Camila.")}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}
