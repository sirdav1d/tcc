import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";

export async function readSimulationPayload<S extends z.ZodType>(request: Request, schema: S): Promise<{ response: Response } | { data: z.infer<S> }> {
  if (request.signal.aborted) return { response: new Response(null, { status: 499 }) };
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (parsed.success) return { data: parsed.data };
  return { response: NextResponse.json({ error: "Payload inválido", issues: parsed.error.flatten() }, { status: 400 }) };
}
