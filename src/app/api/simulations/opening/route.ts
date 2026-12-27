import { after, NextResponse } from "next/server";
import {
  authRouteErrorResponse,
  requireRouteActor,
} from "@/lib/auth/route-guard";
import { openSimulationConversation } from "@/actions/simulation-opening";
import {
  createLeadReplyEventEmitter,
  createSseStream,
} from "@/lib/simulation/stream-events";
import { SIMULATION_OPENING_FAILURE_MESSAGE } from "@/constants/simulation";
import { readSimulationPayload } from "@/lib/simulation/route-payload";
import { simulationOpeningPayloadSchema } from "@/lib/validation/simulation";

const noop = () => undefined;

export async function POST(request: Request) {
  const payload = await readSimulationPayload(
    request,
    simulationOpeningPayloadSchema,
  );
  if ("response" in payload) return payload.response;
  try {
    const actor = await requireRouteActor("sdr");
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const stream = createSseStream(async (emit) => {
      const leadReply = createLeadReplyEventEmitter(emit);
      // A disconnect must not cancel the provider: an interrupted call leaves its usage uncertain.
      const opening = openSimulationConversation(
        { actor, sessionId: payload.data.sessionId },
        {
          onLead: (lead) => emit("lead", lead),
          onPartial: leadReply.onPartial,
        },
      );
      after(() => opening.then(noop, noop));
      const { attempt, openingText } = await opening;
      if (openingText) leadReply.complete(openingText);
      emit("opened", { attempt });
    }, SIMULATION_OPENING_FAILURE_MESSAGE);
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return (
      authRouteErrorResponse(error) ??
      NextResponse.json(
        { error: "Não foi possível abrir a simulação." },
        { status: 500 },
      )
    );
  }
}
