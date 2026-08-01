import {
  buildLiveAnalyticsSnapshot,
  emptyAnalytics,
} from "@/helpers/analytics/snapshot";
import {
  buildAcademicEvidenceExport,
  type AcademicEvidenceExport,
  type TamExportRow,
} from "@/helpers/academic/export";
import type { AnalyticsDateRange } from "@/helpers/analytics/filters";
import type { CurrentActor } from "@/lib/auth/current-user";
import {
  demoAnalytics,
  demoJourney,
  demoTelemetry,
  demoTenantConfig,
} from "@/constants/demo";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
} from "@/lib/supabase/clients";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import type { SimulationPersonaContext } from "@/helpers/game/personas";
import { summarizeTenantConfigAuditFields } from "@/helpers/tenant-config/audit";
import {
  tenantConfigPayloadSchema,
  type TenantConfigPayload,
} from "@/lib/validation/tenant-config";
import type {
  AnalyticsSnapshot,
  CrmState,
  GameLevelId,
  GamePhase,
  TelemetryRecord,
  TenantConfigAuditEntry,
  TenantConfig,
  UserJourney,
} from "@/types/domain";

type TenantConfigRow = {
  id: string;
  tenant_id: string;
  sales_framework: string;
  ideal_customer_profile: string;
  product_pain_points: unknown;
  common_objections: unknown;
  average_ticket: number | string;
  market: string;
  decision_criteria: unknown;
  updated_at: string;
};

type TenantConfigAuditRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  previous_config: unknown;
  next_config: unknown;
  created_at: string;
};

type JourneyRow = {
  id: string;
  user_id: string;
  current_level: number;
  phase: GamePhase;
  boss_fights_unlocked: unknown;
  recovery_wins_needed: number;
  consecutive_simulation_wins: number;
  completed_levels: unknown;
};

type TelemetryRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  session_id: string | null;
  xapi_statement: unknown;
  created_at: string;
};

type AiUsageRow = {
  session_id: string | null;
  provider: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number | string;
  ttfb_ms: number | null;
};

type AnalyticsJourneyRow = {
  user_id: string;
  current_level: number;
  completed_levels: unknown;
};

type AnalyticsSessionRow = {
  user_id: string;
  level_id: number;
  phase: string;
  status: string;
  patience_current: number;
  attempt_seed: string | null;
  persona_context: unknown;
  completed_at: string | null;
  started_at: string;
};

type TamResponseRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  perceived_usefulness: number;
  perceived_ease_of_use: number;
  behavioral_intention: number;
  comments: string | null;
  created_at: string;
};

export async function getTenantConfig(actor: CurrentActor): Promise<TenantConfig> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { ...demoTenantConfig, tenantId: actor.tenant.id };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error: selectError } = await supabase
    .from("tenant_config")
    .select(
      "id, tenant_id, sales_framework, ideal_customer_profile, product_pain_points, common_objections, average_ticket, market, decision_criteria, updated_at"
    )
    .eq("tenant_id", actor.tenant.id)
    .maybeSingle<TenantConfigRow>();

  if (selectError) {
    throw new Error(selectError.message);
  }

  if (!data) {
    throw new Error("Configuração do tenant não encontrada no Supabase.");
  }

  return mapTenantConfig(data);
}

export async function updateTenantConfig(
  actor: CurrentActor,
  payload: TenantConfigPayload
) {
  const parsed = tenantConfigPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("Configuração comercial inválida.");
  }
  const validPayload = parsed.data;

  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return {
      config: {
        id: demoTenantConfig.id,
        tenantId: actor.tenant.id,
        ...validPayload,
        updatedAt: new Date().toISOString(),
      },
      auditId: null,
      mode: "demo" as const,
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data: previousRow, error: previousError } = await supabase
    .from("tenant_config")
    .select(
      "id, tenant_id, sales_framework, ideal_customer_profile, product_pain_points, common_objections, average_ticket, market, decision_criteria, updated_at"
    )
    .eq("tenant_id", actor.tenant.id)
    .maybeSingle<TenantConfigRow>();

  if (previousError) {
    throw new Error(previousError.message);
  }

  const previous = previousRow ? mapTenantConfig(previousRow) : null;
  const row = {
    tenant_id: actor.tenant.id,
    sales_framework: validPayload.salesFramework,
    ideal_customer_profile: validPayload.idealCustomerProfile,
    product_pain_points: validPayload.productPainPoints,
    common_objections: validPayload.commonObjections,
    average_ticket: validPayload.averageTicket,
    market: validPayload.market,
    decision_criteria: validPayload.decisionCriteria,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("tenant_config")
    .upsert(row, { onConflict: "tenant_id" })
    .select(
      "id, tenant_id, sales_framework, ideal_customer_profile, product_pain_points, common_objections, average_ticket, market, decision_criteria, updated_at"
    )
    .single<TenantConfigRow>();

  if (error) {
    throw new Error(error.message);
  }

  const { data: audit, error: auditError } = await supabase
    .from("tenant_config_audit")
    .insert({
      tenant_id: actor.tenant.id,
      user_id: actor.supabaseUserId,
      previous_config: previous,
      next_config: mapTenantConfig(data),
    })
    .select("id")
    .maybeSingle<{ id: string }>();

  if (auditError) {
    throw new Error(auditError.message);
  }

  if (!audit?.id) {
    throw new Error("Histórico de configuração não foi registrado.");
  }

  return {
    config: mapTenantConfig(data),
    auditId: audit.id,
    mode: "persisted" as const,
  };
}

export async function getTenantConfigAuditForActor(
  actor: CurrentActor,
  limit = 8
): Promise<TenantConfigAuditEntry[]> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return [
      {
        id: "audit-demo-1",
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        changedFields: ["ICP", "Dores do produto", "Objeções comuns"],
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: "audit-demo-2",
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        changedFields: ["Framework de vendas", "Ticket médio"],
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
    ];
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("tenant_config_audit")
    .select("id, tenant_id, user_id, previous_config, next_config, created_at")
    .eq("tenant_id", actor.tenant.id)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<TenantConfigAuditRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(mapTenantConfigAudit);
}

export async function getOrCreateUserJourney(actor: CurrentActor): Promise<UserJourney> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { ...demoJourney, userId: actor.user.id };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("user_journey")
    .select(
      "id, user_id, current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
    )
    .eq("tenant_id", actor.tenant.id)
    .eq("user_id", actor.user.id)
    .maybeSingle<JourneyRow>();

  if (error) {
    throw new Error(error.message);
  }

  if (data) {
    return mapJourney(data);
  }

  const initial = createInitialJourney(actor.user.id);
  const { data: inserted, error: insertError } = await supabase
    .from("user_journey")
    .insert({
      tenant_id: actor.tenant.id,
      user_id: actor.user.id,
      current_level: initial.currentLevel,
      phase: initial.phase,
      boss_fights_unlocked: initial.bossFightsUnlocked,
      recovery_wins_needed: initial.recoveryWinsNeeded,
      consecutive_simulation_wins: initial.consecutiveSimulationWins,
      completed_levels: initial.completedLevels,
    })
    .select(
      "id, user_id, current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
    )
    .single<JourneyRow>();

  if (insertError) {
    throw new Error(insertError.message);
  }

  if (!inserted) {
    throw new Error("Jornada do usuário não foi criada no Supabase.");
  }

  return mapJourney(inserted);
}

export async function saveUserJourney(actor: CurrentActor, journey: UserJourney) {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { mode: "demo" as const };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("user_journey")
    .update({
      current_level: journey.currentLevel,
      phase: journey.phase,
      boss_fights_unlocked: journey.bossFightsUnlocked,
      recovery_wins_needed: journey.recoveryWinsNeeded,
      consecutive_simulation_wins: journey.consecutiveSimulationWins,
      completed_levels: journey.completedLevels,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", actor.tenant.id)
    .eq("user_id", actor.user.id);

  if (error) {
    return { mode: "failed" as const, error: error.message };
  }

  return { mode: "persisted" as const };
}

export async function ensureSimulationSession(
  actor: CurrentActor,
  input: {
    sessionId: string;
    levelId: GameLevelId;
    phase: GamePhase;
    currentPatience: number;
    crmState?: Partial<CrmState>;
    attemptSeed?: string;
    personaContext?: SimulationPersonaContext;
  }
) {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { mode: "demo" as const };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("simulation_sessions").upsert(
    {
      id: input.sessionId,
      tenant_id: actor.tenant.id,
      user_id: actor.user.id,
      level_id: input.levelId,
      phase: input.phase,
      patience_start: input.currentPatience,
      patience_current: input.currentPatience,
      status: "active",
      crm_state: input.crmState ?? {},
      attempt_seed: input.attemptSeed ?? null,
      persona_context: input.personaContext ?? {},
    },
    { onConflict: "id" }
  );

  if (error) {
    return { mode: "failed" as const, error: error.message };
  }

  return { mode: "persisted" as const };
}

export async function completeSimulationSession(
  actor: CurrentActor,
  input: {
    sessionId: string;
    currentPatience: number;
    status: "active" | "completed" | "game_over";
    crmState?: Partial<CrmState>;
  }
) {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { mode: "demo" as const };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("simulation_sessions")
    .update({
      patience_current: input.currentPatience,
      status: input.status,
      crm_state: input.crmState ?? {},
      completed_at: input.status === "active" ? null : new Date().toISOString(),
    })
    .eq("id", input.sessionId)
    .eq("tenant_id", actor.tenant.id)
    .eq("user_id", actor.user.id);

  if (error) {
    return { mode: "failed" as const, error: error.message };
  }

  return { mode: "persisted" as const };
}

export async function hasRecordedAiUsageForSession(
  actor: CurrentActor,
  sessionId: string
) {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return false;
  }

  const supabase = await createServerSupabaseClient();
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", actor.tenant.id)
    .eq("user_id", actor.user.id)
    .eq("session_id", sessionId);

  if (error) {
    throw new Error(error.message);
  }

  return (count ?? 0) > 0;
}

export async function persistTamResponse(
  actor: CurrentActor,
  input: {
    perceivedUsefulness: number;
    perceivedEaseOfUse: number;
    behavioralIntention: number;
    comments?: string;
  }
) {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return {
      mode: "demo" as const,
      response: {
        id: crypto.randomUUID(),
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        ...input,
        createdAt: new Date().toISOString(),
      },
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("tam_responses")
    .insert({
      tenant_id: actor.tenant.id,
      user_id: actor.user.id,
      perceived_usefulness: input.perceivedUsefulness,
      perceived_ease_of_use: input.perceivedEaseOfUse,
      behavioral_intention: input.behavioralIntention,
      comments: input.comments,
    })
    .select("id, created_at")
    .single<{ id: string; created_at: string }>();

  if (error) {
    throw new Error(error.message);
  }

  return {
    mode: "persisted" as const,
    response: {
      id: data.id,
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      ...input,
      createdAt: data.created_at,
    },
  };
}

export async function getAnalyticsForActor(
  actor: CurrentActor,
  range?: AnalyticsDateRange
): Promise<AnalyticsSnapshot> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return demoAnalytics;
  }

  const supabase = await createServerSupabaseClient();
  const telemetryQuery = withDateRange(
    supabase
      .from("telemetry_xapi")
      .select("id, tenant_id, user_id, session_id, xapi_statement, created_at")
      .eq("tenant_id", actor.tenant.id)
      .order("created_at", { ascending: false })
      .limit(500),
    "created_at",
    range
  ).returns<TelemetryRow[]>();
  const aiUsageQuery = withDateRange(
    supabase
      .from("ai_usage")
      .select(
        "session_id, provider, model, prompt_tokens, completion_tokens, estimated_cost_usd, ttfb_ms"
      )
      .eq("tenant_id", actor.tenant.id)
      .order("created_at", { ascending: false })
      .limit(500),
    "created_at",
    range
  ).returns<AiUsageRow[]>();
  const sessionsQuery = withDateRange(
    supabase
      .from("simulation_sessions")
      .select(
        "user_id, level_id, phase, status, patience_current, attempt_seed, persona_context, completed_at, started_at"
      )
      .eq("tenant_id", actor.tenant.id)
      .order("started_at", { ascending: false })
      .limit(500),
    "started_at",
    range
  ).returns<AnalyticsSessionRow[]>();
  const [telemetry, aiUsage, journeys, sessions] = await Promise.all([
    telemetryQuery,
    aiUsageQuery,
    supabase
      .from("user_journey")
      .select("user_id, current_level, completed_levels")
      .eq("tenant_id", actor.tenant.id)
      .returns<AnalyticsJourneyRow[]>(),
    sessionsQuery,
  ]);

  for (const result of [telemetry, aiUsage, journeys, sessions]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }

  if (!telemetry.data && !aiUsage.data && !journeys.data && !sessions.data) {
    return emptyAnalytics;
  }

  return buildLiveAnalyticsSnapshot(
    {
      telemetry: (telemetry.data ?? []).map(mapTelemetryRecord),
      aiUsage: (aiUsage.data ?? []).map((row) => ({
        sessionId: row.session_id,
        provider: row.provider,
        model: row.model,
        promptTokens: row.prompt_tokens,
        completionTokens: row.completion_tokens,
        estimatedCostUsd: Number(row.estimated_cost_usd),
        ttfbMs: row.ttfb_ms,
      })),
      journeys: (journeys.data ?? []).map((row) => ({
        userId: row.user_id,
        currentLevel: row.current_level,
        completedLevels: row.completed_levels,
      })),
      sessions: (sessions.data ?? []).map((row) => ({
        userId: row.user_id,
        levelId: row.level_id,
        phase: row.phase,
        status: row.status,
        patienceCurrent: row.patience_current,
        attemptSeed: row.attempt_seed,
        personaContext: row.persona_context,
        completedAt: row.completed_at,
        startedAt: row.started_at,
      })),
    },
    emptyAnalytics
  );
}

export async function getAcademicEvidenceForActor(
  actor: CurrentActor,
  range?: AnalyticsDateRange
): Promise<AcademicEvidenceExport> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return buildAcademicEvidenceExport({
      tenantId: actor.tenant.id,
      generatedAt: new Date().toISOString(),
      telemetry: demoTelemetry.map((record) => ({ ...record, tenantId: actor.tenant.id })),
      aiUsage: [],
      journeys: [],
      sessions: [],
      tamResponses: [],
    });
  }

  const supabase = await createServerSupabaseClient();
  const telemetryQuery = withDateRange(
    supabase
      .from("telemetry_xapi")
      .select("id, tenant_id, user_id, session_id, xapi_statement, created_at")
      .eq("tenant_id", actor.tenant.id)
      .order("created_at", { ascending: false })
      .limit(2000),
    "created_at",
    range
  ).returns<TelemetryRow[]>();
  const aiUsageQuery = withDateRange(
    supabase
      .from("ai_usage")
      .select(
        "session_id, provider, model, prompt_tokens, completion_tokens, estimated_cost_usd, ttfb_ms"
      )
      .eq("tenant_id", actor.tenant.id)
      .order("created_at", { ascending: false })
      .limit(2000),
    "created_at",
    range
  ).returns<AiUsageRow[]>();
  const sessionsQuery = withDateRange(
    supabase
      .from("simulation_sessions")
      .select(
        "user_id, level_id, phase, status, patience_current, attempt_seed, persona_context, completed_at, started_at"
      )
      .eq("tenant_id", actor.tenant.id)
      .order("started_at", { ascending: false })
      .limit(2000),
    "started_at",
    range
  ).returns<AnalyticsSessionRow[]>();
  const tamResponsesQuery = withDateRange(
    supabase
      .from("tam_responses")
      .select(
        "id, tenant_id, user_id, perceived_usefulness, perceived_ease_of_use, behavioral_intention, comments, created_at"
      )
      .eq("tenant_id", actor.tenant.id)
      .order("created_at", { ascending: false })
      .limit(2000),
    "created_at",
    range
  ).returns<TamResponseRow[]>();
  const [telemetry, aiUsage, journeys, sessions, tamResponses] = await Promise.all([
    telemetryQuery,
    aiUsageQuery,
    supabase
      .from("user_journey")
      .select("user_id, current_level, completed_levels")
      .eq("tenant_id", actor.tenant.id)
      .returns<AnalyticsJourneyRow[]>(),
    sessionsQuery,
    tamResponsesQuery,
  ]);

  for (const result of [telemetry, aiUsage, journeys, sessions, tamResponses]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }

  return buildAcademicEvidenceExport({
    tenantId: actor.tenant.id,
    generatedAt: new Date().toISOString(),
    telemetry: (telemetry.data ?? []).map(mapTelemetryRecord),
    aiUsage: (aiUsage.data ?? []).map((row) => ({
      sessionId: row.session_id,
      provider: row.provider,
      model: row.model,
      promptTokens: row.prompt_tokens,
      completionTokens: row.completion_tokens,
      estimatedCostUsd: Number(row.estimated_cost_usd),
      ttfbMs: row.ttfb_ms,
    })),
    journeys: (journeys.data ?? []).map((row) => ({
      userId: row.user_id,
      currentLevel: row.current_level,
      completedLevels: row.completed_levels,
    })),
    sessions: (sessions.data ?? []).map((row) => ({
      userId: row.user_id,
      levelId: row.level_id,
      phase: row.phase,
      status: row.status,
      patienceCurrent: row.patience_current,
      attemptSeed: row.attempt_seed,
      personaContext: row.persona_context,
      completedAt: row.completed_at,
      startedAt: row.started_at,
    })),
    tamResponses: (tamResponses.data ?? []).map(mapTamResponse),
  });
}

function mapTenantConfig(row: TenantConfigRow): TenantConfig {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    salesFramework: row.sales_framework,
    idealCustomerProfile: row.ideal_customer_profile,
    productPainPoints: stringArray(row.product_pain_points),
    commonObjections: stringArray(row.common_objections),
    averageTicket: Number(row.average_ticket),
    market: row.market,
    decisionCriteria: stringArray(row.decision_criteria),
    updatedAt: row.updated_at,
  };
}

function mapTenantConfigAudit(row: TenantConfigAuditRow): TenantConfigAuditEntry {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    changedFields: summarizeTenantConfigAuditFields(
      row.previous_config,
      row.next_config
    ),
    createdAt: row.created_at,
  };
}

function mapJourney(row: JourneyRow): UserJourney {
  return {
    id: row.id,
    userId: row.user_id,
    currentLevel: toLevelId(row.current_level),
    phase: row.phase,
    bossFightsUnlocked: {
      ...createInitialJourney(row.user_id).bossFightsUnlocked,
      ...(isRecord(row.boss_fights_unlocked) ? row.boss_fights_unlocked : {}),
    } as UserJourney["bossFightsUnlocked"],
    recoveryWinsNeeded: row.recovery_wins_needed,
    consecutiveSimulationWins: row.consecutive_simulation_wins,
    completedLevels: numberArray(row.completed_levels)
      .filter((value) => value >= 0 && value <= 5) as GameLevelId[],
  };
}

function mapTelemetryRecord(row: TelemetryRow): TelemetryRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id ?? "",
    sessionId: row.session_id ?? "",
    xapiStatement: row.xapi_statement,
    createdAt: row.created_at,
  };
}

function mapTamResponse(row: TamResponseRow): TamExportRow {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    perceivedUsefulness: row.perceived_usefulness,
    perceivedEaseOfUse: row.perceived_ease_of_use,
    behavioralIntention: row.behavioral_intention,
    comments: row.comments,
    createdAt: row.created_at,
  };
}

function withDateRange<T extends { gte: (column: string, value: string) => T; lte: (column: string, value: string) => T }>(
  query: T,
  column: string,
  range: AnalyticsDateRange | undefined
) {
  let next = query;

  if (range?.from) {
    next = next.gte(column, range.from);
  }

  if (range?.to) {
    next = next.lte(column, range.to);
  }

  return next;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function numberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "number" ? item : Number(item)))
    .filter((item) => Number.isInteger(item));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toLevelId(value: number): GameLevelId {
  if (value >= 0 && value <= 5) {
    return value as GameLevelId;
  }

  return 0;
}
