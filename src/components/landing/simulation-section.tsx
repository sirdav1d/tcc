import { LiveConversationDemo } from "@/components/landing/live-conversation-demo";

export function SimulationSection() {
  return (
    <section
      className="scroll-mt-16 border-b bg-background px-6 py-20 md:py-24"
      id="simulacao"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.72fr_1.28fr]">
        <div className="max-w-lg space-y-4">
          <h2 className="text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">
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
