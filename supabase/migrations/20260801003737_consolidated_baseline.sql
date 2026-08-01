create extension if not exists "pgcrypto";

create schema if not exists private;

create type public.user_role as enum ('admin', 'sdr');

create type public.game_phase as enum (
  'briefing',
  'warmup',
  'simulation',
  'boss'
);

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  role public.user_role not null default 'sdr',
  email text not null,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tenant_config (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants(id) on delete cascade,
  sales_framework text not null default 'BANT consultivo',
  ideal_customer_profile text not null,
  product_pain_points jsonb not null default '[]'::jsonb,
  common_objections jsonb not null default '[]'::jsonb,
  average_ticket numeric(12, 2) not null default 0,
  market text not null default 'Vendas consultivas B2B',
  decision_criteria jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tenant_config_audit (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  previous_config jsonb,
  next_config jsonb not null,
  created_at timestamptz not null default now()
);

create table public.user_journey (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  current_level integer not null default 0 check (current_level between 0 and 5),
  phase public.game_phase not null default 'briefing',
  boss_fights_unlocked jsonb not null default '{"0": false, "1": true, "2": false, "3": false, "4": false, "5": false}'::jsonb,
  recovery_wins_needed integer not null default 0 check (recovery_wins_needed >= 0),
  consecutive_simulation_wins integer not null default 0 check (consecutive_simulation_wins >= 0),
  completed_levels jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create table public.simulation_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  level_id integer not null check (level_id between 0 and 5),
  phase public.game_phase not null,
  patience_start integer not null default 70 check (patience_start between 0 and 100),
  patience_current integer not null default 70 check (patience_current between 0 and 100),
  status text not null default 'active',
  crm_state jsonb not null default '{}'::jsonb,
  attempt_seed text,
  persona_context jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.telemetry_xapi (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  session_id uuid references public.simulation_sessions(id) on delete set null,
  xapi_statement jsonb not null,
  created_at timestamptz not null default now(),
  constraint telemetry_xapi_has_actor check (xapi_statement ? 'actor'),
  constraint telemetry_xapi_has_verb check (xapi_statement ? 'verb'),
  constraint telemetry_xapi_has_object check (xapi_statement ? 'object'),
  constraint telemetry_xapi_has_context check (xapi_statement ? 'context')
);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  session_id uuid references public.simulation_sessions(id) on delete set null,
  provider text not null default 'groq',
  model text not null,
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  estimated_cost_usd numeric(10, 4) not null default 0,
  ttfb_ms integer check (ttfb_ms >= 0),
  created_at timestamptz not null default now()
);

create table public.tam_responses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  perceived_usefulness integer not null check (perceived_usefulness between 1 and 5),
  perceived_ease_of_use integer not null check (perceived_ease_of_use between 1 and 5),
  behavioral_intention integer not null check (behavioral_intention between 1 and 5),
  comments text,
  created_at timestamptz not null default now()
);

create index users_tenant_id_idx
  on public.users (tenant_id);

create index simulation_sessions_tenant_user_idx
  on public.simulation_sessions (tenant_id, user_id);

create index simulation_sessions_user_id_idx
  on public.simulation_sessions (user_id);

create index simulation_sessions_tenant_level_phase_idx
  on public.simulation_sessions (tenant_id, level_id, phase);

create index simulation_sessions_attempt_seed_idx
  on public.simulation_sessions (attempt_seed)
  where attempt_seed is not null;

create index telemetry_xapi_tenant_created_idx
  on public.telemetry_xapi (tenant_id, created_at desc);

create index telemetry_xapi_session_id_idx
  on public.telemetry_xapi (session_id);

create index telemetry_xapi_user_id_idx
  on public.telemetry_xapi (user_id);

create index ai_usage_tenant_created_idx
  on public.ai_usage (tenant_id, created_at desc);

create index ai_usage_session_id_idx
  on public.ai_usage (session_id);

create index ai_usage_user_id_idx
  on public.ai_usage (user_id);

create index tam_responses_tenant_id_idx
  on public.tam_responses (tenant_id);

create index tam_responses_user_id_idx
  on public.tam_responses (user_id);

create index tenant_config_audit_tenant_id_idx
  on public.tenant_config_audit (tenant_id);

create index tenant_config_audit_user_id_idx
  on public.tenant_config_audit (user_id);

create index user_journey_user_id_idx
  on public.user_journey (user_id);

create or replace function private.current_tenant_id()
returns uuid
language sql
security definer
set search_path = public
as $$
  select tenant_id
  from public.users
  where id = (select auth.uid())
  limit 1
$$;

create or replace function private.current_user_role()
returns public.user_role
language sql
security definer
set search_path = public
as $$
  select role
  from public.users
  where id = (select auth.uid())
  limit 1
$$;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_tenant_id uuid;
  tenant_name text;
begin
  tenant_name := coalesce(nullif(split_part(new.email, '@', 2), ''), 'Tenant');

  insert into public.tenants (name)
  values (tenant_name)
  returning id into new_tenant_id;

  insert into public.users (id, tenant_id, role, email, full_name)
  values (
    new.id,
    new_tenant_id,
    'admin',
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  );

  insert into public.tenant_config (
    tenant_id,
    ideal_customer_profile,
    product_pain_points,
    common_objections,
    decision_criteria
  )
  values (
    new_tenant_id,
    'Empresas B2B; complete o onboarding para personalizar o simulador.',
    '["Rampagem lenta de SDRs"]'::jsonb,
    '["Não temos budget agora"]'::jsonb,
    '["ROI", "tempo de implantação"]'::jsonb
  );

  return new;
end;
$$;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.record_ai_usage(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_provider text,
  p_model text,
  p_ttfb_ms integer default null,
  p_prompt_tokens integer default 0,
  p_completion_tokens integer default 0,
  p_estimated_cost_usd numeric default null
)
returns boolean
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if (select auth.uid()) is null or p_tenant_id <> private.current_tenant_id() then
    return false;
  end if;

  if p_user_id is not null and p_user_id <> (select auth.uid()) then
    return false;
  end if;

  insert into public.ai_usage (
    tenant_id,
    user_id,
    session_id,
    provider,
    model,
    prompt_tokens,
    completion_tokens,
    estimated_cost_usd,
    ttfb_ms
  )
  values (
    p_tenant_id,
    p_user_id,
    p_session_id,
    coalesce(nullif(p_provider, ''), 'groq'),
    p_model,
    coalesce(p_prompt_tokens, 0),
    coalesce(p_completion_tokens, 0),
    coalesce(p_estimated_cost_usd, 0),
    p_ttfb_ms
  );

  return true;
end;
$$;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

revoke all on function private.current_tenant_id() from public, anon, authenticated;
revoke all on function private.current_user_role() from public, anon, authenticated;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
revoke all on function private.touch_updated_at() from public, anon, authenticated;

grant execute on function private.current_tenant_id() to authenticated;
grant execute on function private.current_user_role() to authenticated;

revoke all on function public.record_ai_usage(
  uuid,
  uuid,
  uuid,
  text,
  text,
  integer,
  integer,
  integer,
  numeric
) from public, anon, authenticated;

grant execute on function public.record_ai_usage(
  uuid,
  uuid,
  uuid,
  text,
  text,
  integer,
  integer,
  integer,
  numeric
) to authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_auth_user();

create trigger tenants_touch_updated_at
before update on public.tenants
for each row execute function private.touch_updated_at();

create trigger users_touch_updated_at
before update on public.users
for each row execute function private.touch_updated_at();

create trigger tenant_config_touch_updated_at
before update on public.tenant_config
for each row execute function private.touch_updated_at();

create trigger user_journey_touch_updated_at
before update on public.user_journey
for each row execute function private.touch_updated_at();

alter table public.tenants enable row level security;
alter table public.tenants force row level security;
alter table public.users enable row level security;
alter table public.users force row level security;
alter table public.tenant_config enable row level security;
alter table public.tenant_config force row level security;
alter table public.tenant_config_audit enable row level security;
alter table public.tenant_config_audit force row level security;
alter table public.user_journey enable row level security;
alter table public.user_journey force row level security;
alter table public.simulation_sessions enable row level security;
alter table public.simulation_sessions force row level security;
alter table public.telemetry_xapi enable row level security;
alter table public.telemetry_xapi force row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_usage force row level security;
alter table public.tam_responses enable row level security;
alter table public.tam_responses force row level security;
create policy "tenant members can read own tenant"
on public.tenants for select
to authenticated
using (id = private.current_tenant_id());

create policy "tenant admins can update own tenant name"
on public.tenants for update
to authenticated
using (
  id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
)
with check (
  id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
);

create policy "users can read users in own tenant"
on public.users for select
to authenticated
using (tenant_id = private.current_tenant_id());

create policy "users and admins can update permitted user names"
on public.users for update
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and (
    id = (select auth.uid())
    or private.current_user_role() = 'admin'
  )
)
with check (
  tenant_id = private.current_tenant_id()
  and (
    id = (select auth.uid())
    or private.current_user_role() = 'admin'
  )
);

create policy "tenant members can read tenant config"
on public.tenant_config for select
to authenticated
using (tenant_id = private.current_tenant_id());

create policy "tenant admins can update tenant config"
on public.tenant_config for update
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
)
with check (
  tenant_id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
);

create policy "tenant admins can insert tenant config"
on public.tenant_config for insert
to authenticated
with check (
  tenant_id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
);

create policy "tenant admins can read tenant config audit"
on public.tenant_config_audit for select
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
);

create policy "tenant admins can insert tenant config audit"
on public.tenant_config_audit for insert
to authenticated
with check (
  tenant_id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
);

create policy "users can read own journey"
on public.user_journey for select
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and (
    user_id = (select auth.uid())
    or private.current_user_role() = 'admin'
  )
);

create policy "users can update own journey"
on public.user_journey for update
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
)
with check (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
);

create policy "users can insert own journey"
on public.user_journey for insert
to authenticated
with check (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
);

create policy "tenant members can read sessions"
on public.simulation_sessions for select
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and (
    user_id = (select auth.uid())
    or private.current_user_role() = 'admin'
  )
);

create policy "users can insert own sessions"
on public.simulation_sessions for insert
to authenticated
with check (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
);

create policy "users can update own sessions"
on public.simulation_sessions for update
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
)
with check (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
);

create policy "tenant members can read telemetry"
on public.telemetry_xapi for select
to authenticated
using (tenant_id = private.current_tenant_id());

create policy "tenant members can insert own telemetry"
on public.telemetry_xapi for insert
to authenticated
with check (
  tenant_id = private.current_tenant_id()
  and (user_id is null or user_id = (select auth.uid()))
);

create policy "tenant members can read ai usage"
on public.ai_usage for select
to authenticated
using (tenant_id = private.current_tenant_id());

create policy "tenant members can insert tam responses"
on public.tam_responses for insert
to authenticated
with check (
  tenant_id = private.current_tenant_id()
  and user_id = (select auth.uid())
);

create policy "tenant admins can read tam responses"
on public.tam_responses for select
to authenticated
using (
  tenant_id = private.current_tenant_id()
  and private.current_user_role() = 'admin'
);

revoke all privileges on all tables in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all privileges on tables from authenticated;

grant usage on schema public to authenticated;

grant select on
  public.tenants,
  public.users,
  public.tenant_config,
  public.tenant_config_audit,
  public.user_journey,
  public.simulation_sessions,
  public.telemetry_xapi,
  public.ai_usage,
  public.tam_responses
to authenticated;

grant update (name) on public.tenants to authenticated;
grant update (full_name) on public.users to authenticated;

grant insert, update on public.tenant_config to authenticated;
grant insert on public.tenant_config_audit to authenticated;

grant insert, update on public.user_journey to authenticated;
grant insert, update on public.simulation_sessions to authenticated;

grant insert on public.telemetry_xapi to authenticated;
grant insert on public.tam_responses to authenticated;

revoke insert, update, delete, truncate, references, trigger
  on public.ai_usage from authenticated;
