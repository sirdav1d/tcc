import { Check } from "lucide-react";
import { LandingHeading } from "@/components/landing/landing-heading";
import { LandingPhoto } from "@/components/landing/landing-photo";
import { MockFrame } from "@/components/landing/mock-frame";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { LANDING_LEVELS } from "@/constants/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

function ConfigurationPreview() {
  const fields = [
    ["O que vende", "Caixas, etiquetas e filmes para embalagem."],
    ["Quem compra", "Comércios e indústrias que enviam produtos."],
    ["O que dificulta a compra", "Frete alto em pedidos menores."],
  ];
  return <MockFrame title="Contexto da empresa" className="landing-config-preview"><dl>{fields.map(([label, value], index) => <div key={label}><dt>{label}</dt><dd>{preventOrphan(value)}{index < fields.length - 1 && <Separator />}</dd></div>)}</dl></MockFrame>;
}

function JourneyPreview() {
  return (
    <MockFrame title="Jornada de prática" className="landing-journey-preview">
      <ol className="landing-journey-steps" aria-label="Níveis da jornada de prática">
        {LANDING_LEVELS.map((name, index) => (
          <li key={name} data-complete={index < 2} aria-current={index === 2 ? "step" : undefined}>
            <span className="landing-level-name">{name}</span>
            <Badge size="circle" variant={index < 2 ? "inverse" : index === 2 ? "default" : "outline"} className="landing-level-circle">{index < 2 ? <><Check aria-hidden="true" /><span className="sr-only">Concluído</span></> : index}</Badge>
            <span className="landing-level-number">Nível {index}</span>
          </li>
        ))}
      </ol>
      <Separator className="landing-journey-divider" />
      <div className="landing-journey-objective"><p>Nível 2: Autoridade</p><span>{preventOrphan("Confirmar quem é o responsável por aprovar as compras.")}</span></div>
    </MockFrame>
  );
}

function TeamResultsPreview() {
  const scores = [["Orçamento", 92], ["Autoridade", 83], ["Necessidade", 96], ["Prazo", 88]] as const;
  return (
    <MockFrame title="Acompanhamento do time" className="landing-team-preview">
      <div className="landing-team-body">
        <div className="landing-team-title"><strong>Acertos por critério</strong><span>Últimos 30 dias</span></div>
        <dl className="landing-team-scores">{scores.map(([name, score]) => <div key={name} data-highlighted={name === "Autoridade"}><dt>{name}</dt><dd><Progress className="landing-team-bar" tone={name === "Autoridade" ? "primary" : "muted"} value={score} aria-label={name} /><span>{score}%</span></dd></div>)}</dl>
        <Separator className="landing-team-divider" />
        <p>{preventOrphan("Critérios demonstrados em 24 práticas avaliadas.")}</p>
      </div>
    </MockFrame>
  );
}

export function MethodSections() {
  return (
    <div id="como-funciona">
      <section className="page-container landing-method landing-method-context" id="personalizacao" aria-labelledby="context-title">
        <div className="landing-method-copy"><LandingHeading title="O treino é personalizado" complement="para o seu negócio." id="context-title" /><p>{preventOrphan("Informe o que você vende, quem compra\ne quais objeções aparecem para dar\ncontexto aos exercícios.")}</p></div>
        <div className="landing-method-visual landing-context-visual"><div className="landing-method-photo"><LandingPhoto scene="configuration" /></div><ConfigurationPreview /></div>
      </section>
      <section className="page-container landing-method landing-method-practice" id="trilha" aria-labelledby="practice-title">
        <div className="landing-method-copy"><LandingHeading title="Seu time pratica por etapas." complement="O desafio aumenta a cada nível." id="practice-title" /><p>{preventOrphan("O vendedor começa pelos fundamentos\ne avança por cinco níveis de simulação,\ncom feedback para ajustar a próxima tentativa.")}</p></div>
        <div className="landing-method-visual landing-practice-visual"><div className="landing-method-photo"><LandingPhoto scene="practice" /></div><JourneyPreview /></div>
      </section>
      <section className="page-container landing-method landing-method-tracking" id="acompanhamento" aria-labelledby="tracking-title">
        <div className="landing-method-copy"><LandingHeading title="Acompanhe a evolução." complement="Defina o próximo treino." id="tracking-title" /><p>{preventOrphan("Veja os resultados do time e identifique\no que precisa de reforço para manter\na prática após os cinco níveis.")}</p></div>
        <div className="landing-method-visual landing-tracking-visual"><div className="landing-method-photo"><LandingPhoto scene="monitoring" /></div><TeamResultsPreview /></div>
      </section>
    </div>
  );
}
