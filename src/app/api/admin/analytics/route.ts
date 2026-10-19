import { NextResponse } from "next/server";
import { AnalyticsRangeError, parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getAnalyticsForActor } from "@/lib/supabase/store";

export async function GET(request: Request) {
  try {
    const range = parseAnalyticsDateRange(new URL(request.url).searchParams);
    const actor = await requireRouteActor("admin");
    const analytics = await getAnalyticsForActor(actor, range);

    return NextResponse.json({ analytics, range, demoMode: actor.demoMode });
  } catch (error) {
    if (error instanceof AnalyticsRangeError) return NextResponse.json({ error: "Invalid analytics range." }, { status: 400 });
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
