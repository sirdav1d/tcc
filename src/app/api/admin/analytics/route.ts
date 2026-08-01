import { NextResponse } from "next/server";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import { getAnalyticsForActor } from "@/lib/supabase/store";

export async function GET(request: Request) {
  try {
    const range = parseAnalyticsDateRange(new URL(request.url).searchParams);
    const actor = await requireRouteActor("admin");
    const analytics = await getAnalyticsForActor(actor, range);

    return NextResponse.json({ analytics, range, demoMode: actor.demoMode });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
