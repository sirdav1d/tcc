import { NextResponse } from "next/server";
import { academicEvidenceToCsv } from "@/helpers/academic/export";
import { AnalyticsRangeError, parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getAcademicEvidenceForActor } from "@/lib/supabase/store";

export async function GET(request: Request) {
  try {
    return await exportAcademicEvidence(request);
  } catch (error) {
    if (error instanceof AnalyticsRangeError) return NextResponse.json({ error: "Invalid analytics range." }, { status: 400 });
    return rethrowRouteError(error);
  }
}

async function exportAcademicEvidence(request: Request) {
  const url = new URL(request.url);
  const format = parseExportFormat(url.searchParams);
  if (!format || !hasValidDateRange(url.searchParams)) {
    return NextResponse.json({ error: "Invalid export query." }, { status: 400 });
  }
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

function parseExportFormat(params: URLSearchParams) {
  const format = params.get("format") ?? "json";
  return format === "json" || format === "csv" ? format : null;
}

function hasValidDateRange(params: URLSearchParams) {
  const period = params.get("period");
  if (period && period !== "7d" && period !== "30d" && period !== "90d") return false;

  const from = params.get("from");
  const to = params.get("to");
  if (!isValidDate(from) || !isValidDate(to)) return false;
  return !from || !to || from <= to;
}

function isValidDate(value: string | null) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function rethrowRouteError(error: unknown): never | Response {
  const response = authRouteErrorResponse(error);
  if (response) return response;
  throw error;
}
