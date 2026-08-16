import { TrainingFlowGraphic } from "@/components/landing/training-flow-graphic";
import { LANDING_PROCESS_STEPS } from "@/constants/landing";

export function ProcessSection() {
  return (
    <section
      className="scroll-mt-16 bg-primary px-6 py-20 text-primary-foreground"
      id="como-funciona"
    >
      <div className="mx-auto max-w-7xl">
        <h2 className="max-w-3xl text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">
          Do treinamento à primeira conversa real.
        </h2>
        <ol className="mt-10 grid border-y border-primary-foreground/20 sm:grid-cols-2 lg:grid-cols-4">
          {LANDING_PROCESS_STEPS.map((step) => (
            <li
              className="min-h-40 border-primary-foreground/20 p-5 md:border-r md:last:border-r-0"
              key={step.order}
            >
              <span className="text-xs font-semibold text-primary-foreground/70">
                {step.order}
              </span>
              <h3 className="mt-10 font-heading text-lg font-medium">{step.title}</h3>
              <p className="mt-2 text-sm text-primary-foreground/75">{step.description}</p>
            </li>
          ))}
        </ol>
        <TrainingFlowGraphic />
      </div>
    </section>
  );
}
