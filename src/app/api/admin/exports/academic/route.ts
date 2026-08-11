import { NextResponse } from "next/server";
import { academicEvidenceToCsv } from "@/helpers/academic/export";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getAcademicEvidenceForActor } from "@/lib/supabase/store";

export async function GET(request: Request) {
  try {
    return await exportAcademicEvidence(request);
  } catch (error) {
    return rethrowRouteError(error);
  }
}

async function exportAcademicEvidence(request: Request) {
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "json";
  const range = parseAnalyticsDateRange(url.searchParams);
  const actor = await requireRouteActor("admin");
  const evidence = await getAcademicEvidenceForActor(actor, range);

  if (format === "csv") {
    return new Response(academicEvidenceToCsv(evidence), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename=\"academic-evidence-${actor.tenant.id}.csv\"`,
      },
    });
  }

  return NextResponse.json({ evidence, range, demoMode: actor.demoMode });
}

function rethrowRouteError(error: unknown): never | Response {
  const response = authRouteErrorResponse(error);
  if (response) return response;
  throw error;
}
