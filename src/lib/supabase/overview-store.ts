import "server-only";
import { assertActorRole } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/clients";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import {
  OVERVIEW_QUERY_PAGE_SIZE,
  OVERVIEW_SESSION_BATCH_SIZE,
} from "@/constants/overview";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { calendarDate } from "@/helpers/analytics/calendar";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { buildOverview } from "@/helpers/analytics/overview";
import { createDemoOverview } from "@/helpers/analytics/overview-demo";
import type { CurrentActor } from "@/types/auth";
import type { AnalyticsDateRange } from "@/types/analytics";
import type {
  OverviewAssessmentSource,
  OverviewSellerSource,
  OverviewSessionSource,
} from "@/types/overview";

export async function getOverviewForActor(
  actor: CurrentActor,
  range: AnalyticsDateRange,
) {
  assertActorRole(actor, "admin");
  if (actor.demoMode) return createDemoOverview(range);
  const { sellers, sessions, assessments } = await readOverviewSources(actor, range);
  return buildOverview(sellers, sessions, range, assessments);
}

// One read of the whole history serves both snapshots, because each one only counts the sessions inside its range.
export async function getOverviewWithHistoryForActor(
  actor: CurrentActor,
  range: AnalyticsDateRange,
) {
  assertActorRole(actor, "admin");
  const allTime = parseAnalyticsDateRange({ to: calendarDate(new Date()) });
  if (actor.demoMode) return { period: createDemoOverview(range), history: createDemoOverview(allTime) };
  const { sellers, sessions, assessments } = await readOverviewSources(actor, allTime);
  return {
    period: buildOverview(sellers, sessions, range, assessments),
    history: buildOverview(sellers, sessions, allTime, assessments),
  };
}

async function readOverviewSources(actor: CurrentActor, range: AnalyticsDateRange) {
  const client = await createServerSupabaseClient();
  const sellersRead = readPages<Omit<OverviewSellerSource, "user_journey">>(
    (from, to) =>
      client
        .from("users")
        .select("id, full_name, email")
        .eq("tenant_id", actor.tenant.id)
        .eq("role", "sdr")
        .order("id")
        .range(from, to)
        .overrideTypes<Omit<OverviewSellerSource, "user_journey">[], { merge: false }>(),
  );
  const sessionsRead = readPages<OverviewSessionSource>((from, to) => {
    let query = client
      .from("simulation_sessions")
      .select("id, user_id, level_id, status, active_elapsed_ms, completed_at")
      .eq("tenant_id", actor.tenant.id)
      .eq("schema_version", 2)
      .in("phase", ["simulation", "boss"])
      .in("status", ["completed", "game_over"])
      .lt("completed_at", range.toExclusive!);
    if (range.from) query = query.gte("completed_at", range.from);
    return query.order("id").range(from, to).overrideTypes<OverviewSessionSource[], { merge: false }>();
  });
  // Turns only wait for the roster and the sessions, never for the avatar lookups.
  const teamSessionsRead = Promise.all([sellersRead, sessionsRead]).then(
    ([sellers, sessions]) => {
      const roster = new Set(sellers.map((seller) => seller.id));
      return sessions.filter((session) => roster.has(session.user_id));
    },
  );
  const [sellers, journeys, teamSessions, assessments] = await Promise.all([
    sellersRead.then(withAvatarIds),
    readPages<{ user_id: string; current_level: number }>((from, to) =>
      client
        .from("user_journey")
        .select("user_id, current_level")
        .eq("tenant_id", actor.tenant.id)
        .order("user_id")
        .range(from, to)
        .overrideTypes<Array<{ user_id: string; current_level: number }>, { merge: false }>(),
    ),
    teamSessionsRead,
    teamSessionsRead.then((sessions) => readAssessments(actor, sessions)),
  ]);
  const byUser = Map.groupBy(journeys, (journey) => journey.user_id);
  return {
    sellers: sellers.map((seller) => ({
      ...seller,
      user_journey: byUser.get(seller.id) ?? [],
    })),
    sessions: teamSessions,
    assessments,
  };
}

// The avatar a seller picks on their profile lives in the auth account; an unreadable account keeps the initials.
async function withAvatarIds(
  sellers: Omit<OverviewSellerSource, "user_journey">[],
) {
  const admin = createAdminSupabaseClient();
  return Promise.all(
    sellers.map(async (seller) => {
      const { data } = await admin.auth.admin.getUserById(seller.id);
      return { ...seller, avatar_id: data.user?.user_metadata?.avatar_id };
    }),
  );
}

async function readAssessments(
  actor: CurrentActor,
  sessions: OverviewSessionSource[],
) {
  if (!sessions.length) return [];
  const client = createAdminSupabaseClient();
  const batches = Array.from(
    { length: Math.ceil(sessions.length / OVERVIEW_SESSION_BATCH_SIZE) },
    (_, index) =>
      sessions
        .slice(
          index * OVERVIEW_SESSION_BATCH_SIZE,
          (index + 1) * OVERVIEW_SESSION_BATCH_SIZE,
        )
        .map((session) => session.id),
  );
  // Batches only bound the URL size of the `in` filter, so they are read in parallel.
  const turns = await Promise.all(
    batches.map((ids) =>
      readPages<OverviewAssessmentSource>((from, to) =>
        client
          .from("simulation_turns")
          .select("session_id")
          .eq("tenant_id", actor.tenant.id)
          .in("session_id", ids)
          .eq("status", "committed")
          .eq("rule_version", PEDAGOGY_RULE_VERSION)
          .order("id")
          .range(from, to)
          .overrideTypes<OverviewAssessmentSource[], { merge: false }>(),
      ),
    ),
  );
  return turns.flat();
}

async function readPages<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += OVERVIEW_QUERY_PAGE_SIZE) {
    const { data, error } = await read(
      offset,
      offset + OVERVIEW_QUERY_PAGE_SIZE - 1,
    );
    if (error || !data)
      throw new Error(error?.message ?? "Visão geral indisponível.");
    rows.push(...data);
    if (data.length < OVERVIEW_QUERY_PAGE_SIZE) return rows;
  }
}
