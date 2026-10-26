import { TrainingIllustration } from "@/components/brand/training-illustration";
import {
  LEVEL_ZERO_CARD_LABELS,
  LEVEL_ZERO_FLASHCARDS,
} from "@/constants/level-zero";
import type { LevelZeroStep } from "@/types/level-zero";

export function FoundationLesson({ step }: { step: LevelZeroStep }) {
  if (step === "disc") return <DiscLesson />;
  if (step === "crmIntro") return <CrmLesson />;
  return <SdrLesson />;
}

function SdrLesson() {
  return (
    <IllustratedLesson
      title="Seu papel na conversa"
      description="SDR significa Sales Development Representative, ou representante de desenvolvimento de vendas. É o profissional de pré-vendas que faz o primeiro contato, entende a necessidade e qualifica possíveis clientes."
      illustration="foundationsSdr"
    >
      <div className="flex flex-col gap-4 mt-5">
        <LessonNote title="Investigue antes de apresentar a oferta">
          Faça perguntas, escute e confirme o que ainda falta descobrir.
        </LessonNote>
        <LessonNote title="Registre e combine a continuidade">
          Organize as informações no CRM e defina um próximo passo com clareza.
        </LessonNote>
      </div>
    </IllustratedLesson>
  );
}

function DiscLesson() {
  return (
    <IllustratedLesson
      title="Adapte a forma de conversar"
      description="DiSC organiza preferências de comportamento em quatro perfis. No treino, ele ajuda a ajustar o ritmo e a quantidade de detalhes. DiSC é uma orientação para a conversa, não um rótulo nem um diagnóstico."
      illustration="foundationsDisc"
    >
      <div className="grid gap-4 sm:grid-cols-2 mt-5">
        {LEVEL_ZERO_FLASHCARDS.map((card) => {
          const label = LEVEL_ZERO_CARD_LABELS[card.id];
          return (
            <LessonNote
              key={card.id}
              title={`${label.letter} · ${label.title}`}
            >
              {card.prompt.split(": ")[1]}
            </LessonNote>
          );
        })}
      </div>
    </IllustratedLesson>
  );
}

function CrmLesson() {
  return (
    <IllustratedLesson
      title="Uma boa conversa precisa de continuidade"
      description="CRM significa Customer Relationship Management, ou gestão do relacionamento com clientes. Ele organiza contatos e conversas. Registre quem você atendeu, o problema e o próximo passo."
      illustration="foundationsCrm"
    >
      <div className="flex flex-col gap-4 mt-5 max-w-xl">
        <LessonNote title="Registre fatos, não suposições">
          Se algo ainda não foi confirmado, anote a pendência em vez de
          completar por conta própria.
        </LessonNote>
        <LessonNote title="Use o briefing como referência">
          Na próxima etapa, você verá um caso preenchido. Leia, revise e edite
          os campos do CRM.
        </LessonNote>
      </div>
    </IllustratedLesson>
  );
}

function IllustratedLesson({
  title,
  description,
  illustration,
  children,
}: {
  title: string;
  description: string;
  illustration: "foundationsSdr" | "foundationsDisc" | "foundationsCrm";
  children?: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-6 lg:flex-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-stretch lg:gap-8">
      <div className="min-w-0" role="region" aria-label={title}>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-3">
            <h2
              tabIndex={-1}
              className="font-heading text-2xl leading-tight font-semibold sm:text-[32px] lg:text-4xl"
            >
              {title}
            </h2>
            <p className="text-lg leading-7 text-muted-foreground lg:text-xl text-balance">
              {description}
            </p>
          </div>
          {children}
        </div>
      </div>
      <div className="relative mx-auto flex w-full max-w-64 items-center justify-center lg:min-h-0 lg:max-w-110">
        <TrainingIllustration
          className="h-auto w-full object-contain lg:absolute lg:inset-0 lg:h-full"
          kind={illustration}
          sizes="(min-width: 1024px) 440px, 256px"
        />
      </div>
    </div>
  );
}

function LessonNote({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="font-heading text-xl leading-snug font-semibold">
        {title}
      </h3>
      <p className="text-lg leading-7 text-muted-foreground text-balance">
        {children}
      </p>
    </div>
  );
}
