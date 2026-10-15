import { LANDING_PROCESS_STEPS } from "@/constants/landing";

export function ProcessSection() {
  return (
    <section
      className="page-container border-y py-8 lg:py-10"
      id="como-funciona"
    >
      <div className="mx-auto max-w-7xl">
        <h2 className="sr-only">
          Do treinamento à primeira conversa real.
        </h2>
        <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {LANDING_PROCESS_STEPS.map((step) => (
            <li
              className="flex flex-col items-start gap-3"
              key={step.order}
            >
              <span className="text-xs font-semibold text-muted-foreground">
                {step.order}
              </span>
              <h3 className="font-heading text-xl font-semibold tracking-tight">{step.title}</h3>
              <p className="text-sm leading-6 text-muted-foreground">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
