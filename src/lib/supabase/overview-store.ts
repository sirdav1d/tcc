import "server-only";
import { assertActorRole } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/clients";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { OVERVIEW_QUERY_PAGE_SIZE, OVERVIEW_SESSION_BATCH_SIZE } from "@/constants/overview";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { buildOverview } from "@/helpers/analytics/overview";
import { createDemoOverview } from "@/helpers/analytics/overview-demo";
import type { CurrentActor } from "@/types/auth";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { OverviewAssessmentSource, OverviewSellerSource, OverviewSessionSource } from "@/types/overview";

export async function getOverviewForActor(actor: CurrentActor, range: AnalyticsDateRange) {
  assertActorRole(actor, "admin");
  if (actor.demoMode) return createDemoOverview(range);
  const client = await createServerSupabaseClient();
  const [sellers, journeys, sessions] = await Promise.all([
    readPages<Omit<OverviewSellerSource, "user_journey">>((from, to) => client.from("users")
      .select("id, full_name, email")
      .eq("tenant_id", actor.tenant.id).eq("role", "sdr").order("id").range(from, to).returns<Omit<OverviewSellerSource, "user_journey">[]>()),
    readPages<{ user_id: string; current_level: number }>((from, to) => client.from("user_journey")
      .select("user_id, current_level").eq("tenant_id", actor.tenant.id)
      .order("user_id").range(from, to).returns<Array<{ user_id: string; current_level: number }>>()),
    readPages<OverviewSessionSource>((from, to) => {
      let query = client.from("simulation_sessions")
        .select("id, user_id, level_id, status, active_elapsed_ms, completed_at")
        .eq("tenant_id", actor.tenant.id).eq("schema_version", 2)
        .in("phase", ["simulation", "boss"]).in("status", ["completed", "game_over"])
        .lt("completed_at", range.toExclusive!);
      if (range.from) query = query.gte("completed_at", range.from);
      return query.order("id").range(from, to).returns<OverviewSessionSource[]>();
    }),
  ]);
  const byUser = Map.groupBy(journeys, (journey) => journey.user_id);
  const roster = new Set(sellers.map((seller) => seller.id));
  const teamSessions = sessions.filter((session) => roster.has(session.user_id));
  const assessments = await readAssessments(actor, teamSessions);
  return buildOverview(sellers.map((seller) => ({ ...seller, user_journey: byUser.get(seller.id) ?? [] })), teamSessions, range, assessments);
}

async function readAssessments(actor: CurrentActor, sessions: OverviewSessionSource[]) {
  if (!sessions.length) return [];
  const client = createAdminSupabaseClient();
  const rows: OverviewAssessmentSource[] = [];
  for (let offset = 0; offset < sessions.length; offset += OVERVIEW_SESSION_BATCH_SIZE) {
    const ids = sessions.slice(offset, offset + OVERVIEW_SESSION_BATCH_SIZE).map((session) => session.id);
    const turns = await readPages<OverviewAssessmentSource>((from, to) => client.from("simulation_turns")
      .select("session_id, ordinal, evaluation").eq("tenant_id", actor.tenant.id).in("session_id", ids)
      .eq("status", "committed").eq("rule_version", PEDAGOGY_RULE_VERSION)
      .order("id").range(from, to).returns<OverviewAssessmentSource[]>());
    rows.push(...turns);
  }
  return rows;
}

async function readPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += OVERVIEW_QUERY_PAGE_SIZE) {
    const { data, error } = await read(offset, offset + OVERVIEW_QUERY_PAGE_SIZE - 1);
    if (error || !data) throw new Error(error?.message ?? "Visão geral indisponível.");
    rows.push(...data);
    if (data.length < OVERVIEW_QUERY_PAGE_SIZE) return rows;
  }
}
