import { NextResponse } from "next/server";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getTenantConfig, updateTenantConfig } from "@/lib/supabase/store";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";

export async function GET() {
  try {
    const actor = await requireRouteActor("admin");
    const config = await getTenantConfig(actor);

    return NextResponse.json({
      config,
      demoMode: actor.demoMode,
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireRouteActor("admin");
    const payload = await request.json().catch(() => null);
    const parsed = tenantConfigPayloadSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Configuração inválida", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await updateTenantConfig(actor, parsed.data);

    return NextResponse.json({
      config: result.config,
      audit: {
        id: result.auditId,
        actorId: actor.user.id,
        action: "tenant_config.updated",
        createdAt: new Date().toISOString(),
        mode: result.mode,
      },
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Falha ao salvar configuração." },
      { status: 500 }
    );
  }
}
