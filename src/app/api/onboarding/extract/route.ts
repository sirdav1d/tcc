import { NextResponse } from "next/server";
import { z } from "zod";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { extractTenantConfigFromText } from "@/lib/ai/onboarding";
import { updateTenantConfig } from "@/lib/supabase/store";

const requestSchema = z.object({
  description: z.string().min(20),
  persist: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const actor = await requireRouteActor("admin");
    const payload = await request.json().catch(() => null);
    const parsed = requestSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Descreva o negocio com pelo menos 20 caracteres." },
        { status: 400 }
      );
    }

    const extractedConfig = await extractTenantConfigFromText(parsed.data.description);

    if (!parsed.data.persist) {
      return NextResponse.json({
        config: extractedConfig,
        persistence: { mode: "preview" },
        demoMode: actor.demoMode,
      });
    }

    const persistence = await updateTenantConfig(actor, extractedConfig);

    return NextResponse.json({
      config: persistence.config,
      persistence: {
        mode: persistence.mode,
        auditId: persistence.auditId,
      },
      demoMode: actor.demoMode,
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
