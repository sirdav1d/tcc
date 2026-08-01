import { NextResponse } from "next/server";
import { createTelemetryRecord, validateXapiStatement } from "@/lib/telemetry/xapi";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { persistTelemetryRecord } from "@/lib/telemetry/store";

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  const parsed = validateXapiStatement(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload xAPI-SG inválido", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const actor = await requireRouteActor("sdr");
    const extensions = parsed.data.context.extensions;

    if (extensions.tenantId !== actor.tenant.id) {
      return NextResponse.json(
        { error: "Tenant do evento não corresponde ao tenant autenticado." },
        { status: 403 }
      );
    }

    if (parsed.data.actor.id !== actor.user.id) {
      return NextResponse.json(
        { error: "Ator do evento não corresponde ao usuário autenticado." },
        { status: 403 }
      );
    }

    if (extensions.userId && extensions.userId !== actor.user.id) {
      return NextResponse.json(
        { error: "Usuário do evento não corresponde ao usuário autenticado." },
        { status: 403 }
      );
    }

    const record = createTelemetryRecord({
      tenantId: extensions.tenantId,
      userId: extensions.userId ?? actor.user.id,
      sessionId: extensions.sessionId ?? "unknown-session",
      statement: parsed.data,
    });
    const persistence = await persistTelemetryRecord(record);

    return NextResponse.json({ record, persistence }, { status: 201 });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
