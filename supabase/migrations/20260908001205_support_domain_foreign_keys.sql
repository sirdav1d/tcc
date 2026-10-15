begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Separate parent keys: expiration cleanup already has its own index.
create index if not exists academic_export_snapshots_owner_id_idx
  on private.academic_export_snapshots (owner_id);
create index if not exists academic_export_snapshots_tenant_id_idx
  on private.academic_export_snapshots (tenant_id);

-- The existing request primary key starts with tenant_id, while this FK
-- references only user_id and must also support user deletion/cleanup.
create index if not exists simulation_attempt_requests_user_id_idx
  on private.simulation_attempt_requests (user_id);

-- The pending-attempt partial index does not cover settled/history rows.
create index if not exists ai_generation_attempts_user_tenant_idx
  on public.ai_generation_attempts (user_id, tenant_id);

-- session_id is a legacy accounting key; it does not index these v2 links.
create index if not exists ai_usage_related_session_id_idx
  on public.ai_usage (related_session_id);
create index if not exists ai_usage_related_turn_owner_idx
  on public.ai_usage (related_turn_id, related_session_id, user_id, tenant_id);

commit;
