-- Level two company material: texts generated once per company context version.
-- Read and written only by the server with the service role; browsers never reach this table.
create table public.level_two_material (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  config_version timestamptz not null,
  content jsonb not null check (jsonb_typeof(content) = 'object')
);

alter table public.level_two_material enable row level security;
alter table public.level_two_material force row level security;
revoke all on public.level_two_material from public, anon, authenticated;
grant all on public.level_two_material to service_role;

-- The generation of this material is an AI attempt, so the ledger must accept its activity.
alter table public.ai_generation_attempts drop constraint ai_generation_attempts_activity_check;
alter table public.ai_generation_attempts add constraint ai_generation_attempts_activity_check
  check (activity in ('simulation', 'level-zero-examples', 'tenant-configuration', 'level-two-material'));

notify pgrst, 'reload schema';
