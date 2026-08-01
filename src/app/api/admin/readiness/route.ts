import { NextResponse } from "next/server";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getOperationalReadiness } from "@/lib/ops/readiness";

export async function GET() {
  try {
    await requireRouteActor("admin");

    return NextResponse.json(getOperationalReadiness());
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
