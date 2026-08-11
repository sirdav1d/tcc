// Compatibility boundary while legacy Route Handlers are migrated to Server Actions.
export {
  getOrCreateUserJourney,
  getTenantConfig,
  getTenantConfigAuditForActor,
} from "@/lib/supabase/read-store";
export {
  updateTenantConfig,
} from "@/lib/supabase/mutation-store";
export {
  getAcademicEvidenceForActor,
  getAnalyticsForActor,
} from "@/lib/supabase/analytics-store";
