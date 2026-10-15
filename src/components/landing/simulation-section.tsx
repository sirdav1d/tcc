import { LiveConversationDemo } from "@/components/landing/live-conversation-demo";

export function SimulationSection() {
  return (
    <section
      className="page-container pb-16 lg:pb-20"
      id="simulacao"
    >
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="max-w-lg space-y-4">
          <h2 className="section-title">
            Veja a conversa evoluir antes do cliente real.
          </h2>
          <p className="text-pretty leading-7 text-muted-foreground">
            Mensagens, paciência e feedback mudam juntos enquanto o vendedor pratica.
          </p>
        </div>
        <LiveConversationDemo />
      </div>
    </section>
  );
}
