import { NextResponse } from "next/server";
import { z } from "zod";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { persistTamResponse } from "@/lib/supabase/store";

const tamSchema = z.object({
  perceivedUsefulness: z.coerce.number().int().min(1).max(5),
  perceivedEaseOfUse: z.coerce.number().int().min(1).max(5),
  behavioralIntention: z.coerce.number().int().min(1).max(5),
  comments: z.string().max(2000).optional(),
});

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  const parsed = tamSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Resposta TAM invalida", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const actor = await requireRouteActor("sdr");
    const result = await persistTamResponse(actor, parsed.data);

    return NextResponse.json(
      {
        response: result.response,
        mode: result.mode,
      },
      { status: 201 }
    );
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Falha ao salvar TAM." },
      { status: 500 }
    );
  }
}
