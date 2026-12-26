import { after, NextResponse } from "next/server";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { prepareSimulationTurn, runSimulationTurn } from "@/actions/simulation-turn";
import { createLeadReplyEventEmitter, createSseStream } from "@/lib/simulation/stream-events";
import { readSimulationPayload } from "@/lib/simulation/route-payload";
import { simulationMessagePayloadSchema } from "@/lib/validation/simulation";
import { SimulationStateConflict } from "@/lib/supabase/simulation-store";
import { AiUsageError } from "@/lib/ai/usage-error";

export async function POST(request: Request) {
  const payload = await readSimulationPayload(request, simulationMessagePayloadSchema);
  if ("response" in payload) return payload.response;
  try {
    const actor = await requireRouteActor("sdr");
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const prepared = await prepareSimulationTurn({ actor, input: payload.data });
    // A written diagnosis is not a line of the lead: its judge comment never becomes a message.
    const isDiagnosis = payload.data.kind === "diagnosis";
    const stream = createSseStream(async (emit) => {
      emit("meta", { preparationMs: Math.round(performance.now() - prepared.startedAt), mode: "live" });
      const leadReply = createLeadReplyEventEmitter(emit);
      // A disconnect must not cancel the provider: an interrupted call leaves its usage uncertain and locks the attempt.
      const turn = runSimulationTurn(prepared, undefined, leadReply.onPartial);
      after(() => turn.then(() => undefined, () => undefined));
      const completed = await turn;
      if (!isDiagnosis) leadReply.complete(completed.result.evaluation.leadReplyText);
      emit("final", completed.result);
    });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    if (error instanceof SimulationStateConflict) return NextResponse.json({ code: error.code, error: error.message, attempt: error.attempt }, { status: 409 });
    if (error instanceof AiUsageError) return NextResponse.json({ error: error.message, aiUsage: error.payload }, { status: 429 });
    return NextResponse.json({ error: "Não foi possível preparar a simulação." }, { status: 500 });
  }
}
