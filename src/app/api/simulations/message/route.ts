import { NextResponse } from "next/server";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { prepareSimulationTurn, runSimulationTurn } from "@/lib/simulation/run-turn";
import {
  createLeadReplyEventEmitter,
  createSseStream,
} from "@/lib/simulation/stream-events";
import { simulationMessagePayloadSchema } from "@/lib/validation/simulation";

export async function POST(request: Request) {
  if (request.signal.aborted) return new Response(null, { status: 499 });

  const json = await request.json().catch(() => null);
  const parsed = simulationMessagePayloadSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload inválido", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const actor = await requireRouteActor("sdr");
    const prepared = await prepareSimulationTurn({ actor, input: parsed.data });

    if (prepared.kind === "http-error") {
      return NextResponse.json({ error: prepared.error }, { status: prepared.status });
    }

    if (request.signal.aborted) return new Response(null, { status: 499 });

    const stream = createSseStream(async (emit) => {
      const ttfbMs = Math.round(performance.now() - prepared.startedAt);
      emit("meta", { ttfbMs, mode: prepared.actor.demoMode ? "demo" : "live" });
      const leadReply = createLeadReplyEventEmitter(emit);
      const result = await runSimulationTurn(
        prepared,
        undefined,
        leadReply.onPartial,
        request.signal
      );

      if (result.kind === "error") {
        emit("error", { error: result.error });
        return;
      }

      leadReply.complete(result.evaluation.leadReplyText);
      emit("final", {
        evaluation: { ...result.evaluation, ttfbMs },
        journey: result.journey,
        sessionStatus: result.sessionStatus,
      });
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: "Não foi possível preparar a simulação." }, { status: 500 });
  }
}
