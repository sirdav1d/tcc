import { NextResponse } from "next/server";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getOperationalReadiness } from "@/lib/ops/readiness";

export async function GET() {
  try {
    await requireRouteActor("admin");
    const readiness = getOperationalReadiness();

    return NextResponse.json({
      status: readiness.status,
      generatedAt: readiness.generatedAt,
      checks: readiness.checks.map(({ id, status }) => ({ id, status })),
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
