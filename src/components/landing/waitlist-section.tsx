import { WaitlistForm } from "@/components/landing/waitlist-form";

export function WaitlistSection() {
  return (
    <section className="scroll-mt-16 px-6 py-20 md:py-24" id="lista-de-espera">
      <div className="mx-auto grid max-w-7xl gap-8 rounded-lg border border-border/80 bg-card p-7 md:grid-cols-[0.8fr_1.2fr] md:p-10">
        <div>
          <h2 className="text-balance font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            Entre na lista de espera.
          </h2>
          <p className="mt-3 max-w-md text-pretty leading-7 text-muted-foreground">
            Receba um aviso sobre novos acessos e novidades da plataforma.
          </p>
        </div>
        <div className="self-center">
          <WaitlistForm />
        </div>
      </div>
    </section>
  );
}
