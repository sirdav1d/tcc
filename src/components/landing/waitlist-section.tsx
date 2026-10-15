import { ArrowUpRight } from "lucide-react";
import { WaitlistForm } from "@/components/landing/waitlist-form";

export function WaitlistSection() {
  return (
    <section className="page-container pb-16 lg:pb-20" id="lista-de-espera">
      <div className="grid items-center gap-8 rounded-lg border bg-card p-6 md:p-10 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4" />Novos acessos</p>
          <h2 className="section-title">Entre na lista de&nbsp;espera.</h2>
          <p className="max-w-md leading-7 text-muted-foreground">Receba um aviso sobre novos acessos e novidades da&nbsp;plataforma.</p>
        </div>
        <WaitlistForm />
      </div>
    </section>
  );
}
