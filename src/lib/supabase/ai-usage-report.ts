import "server-only";
import { AI_TOKEN_LIMIT_MAX, AI_USAGE_PAGE_SIZE } from "@/constants/ai-usage";
import type { CurrentActor } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { assertUsageActor } from "@/lib/supabase/ai-attempts";
import type { PersonalAiUsageReport } from "@/types/ai-usage";
import { personalAiUsageReportSchema } from "@/lib/validation/ai-usage";

export async function getPersonalAiUsageReport(actor: CurrentActor, page = 1): Promise<PersonalAiUsageReport> {
  assertUsageActor(actor);
  const safePage = Number.isSafeInteger(page) && page > 0 && page <= AI_TOKEN_LIMIT_MAX ? page : 1;
  const { data, error } = await createAdminSupabaseClient().rpc("personal_ai_usage_report", {
    p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_page: safePage, p_page_size: AI_USAGE_PAGE_SIZE,
  });
  const parsed = personalAiUsageReportSchema.safeParse(data);
  if (error || !parsed.success) throw new Error("Não foi possível consultar seu consumo de IA.");
  return parsed.data;
}

export async function updatePersonalAiTokenLimit(actor: CurrentActor, limit: number | null): Promise<void> {
  assertUsageActor(actor);
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0 || limit > AI_TOKEN_LIMIT_MAX)) {
    throw new Error("Informe um limite inteiro entre 0 e 2147483647, ou deixe sem limite.");
  }
  const { error } = await createAdminSupabaseClient().rpc("update_personal_ai_limit", {
    p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_limit: limit,
  });
  if (error) throw new Error("Não foi possível salvar seu limite de IA.");
}
