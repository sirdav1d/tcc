begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

revoke insert, update, delete on public.tenant_config from authenticated;
revoke insert, update, delete on public.tenant_config_audit from authenticated;
revoke insert, update, delete on public.user_journey from authenticated;
revoke insert, update, delete on public.simulation_sessions from authenticated;
revoke insert, update, delete on public.telemetry_xapi from authenticated;
revoke insert, update, delete on public.ai_usage from authenticated;
revoke insert, update, delete on public.tam_responses from authenticated;

drop policy if exists "tenant admins can update tenant config" on public.tenant_config;
drop policy if exists "tenant admins can insert tenant config" on public.tenant_config;
drop policy if exists "tenant admins can insert tenant config audit" on public.tenant_config_audit;
drop policy if exists "users can update own journey" on public.user_journey;
drop policy if exists "users can insert own journey" on public.user_journey;
drop policy if exists "users can insert own sessions" on public.simulation_sessions;
drop policy if exists "users can update own sessions" on public.simulation_sessions;
drop policy if exists "tenant members can insert own telemetry" on public.telemetry_xapi;
drop policy if exists "tenant members can insert tam responses" on public.tam_responses;

alter table public.telemetry_xapi alter column user_id set not null;
alter table public.ai_usage alter column user_id set not null;
alter table public.tam_responses alter column user_id set not null;

alter table public.users add constraint users_id_tenant_id_key unique (id, tenant_id);

alter table public.tenant_config_audit
  drop constraint tenant_config_audit_user_id_fkey,
  add constraint tenant_config_audit_user_tenant_id_fkey
    foreign key (user_id, tenant_id)
    references public.users (id, tenant_id)
    on delete set null (user_id);

alter table public.user_journey
  drop constraint user_journey_user_id_fkey,
  add constraint user_journey_user_tenant_id_fkey
    foreign key (user_id, tenant_id)
    references public.users (id, tenant_id)
    on delete cascade;

alter table public.simulation_sessions
  drop constraint simulation_sessions_user_id_fkey,
  add constraint simulation_sessions_user_tenant_id_fkey
    foreign key (user_id, tenant_id)
    references public.users (id, tenant_id)
    on delete cascade;

alter table public.telemetry_xapi
  drop constraint telemetry_xapi_user_id_fkey,
  add constraint telemetry_xapi_user_tenant_id_fkey
    foreign key (user_id, tenant_id)
    references public.users (id, tenant_id)
    on delete cascade;

alter table public.ai_usage
  drop constraint ai_usage_user_id_fkey,
  add constraint ai_usage_user_tenant_id_fkey
    foreign key (user_id, tenant_id)
    references public.users (id, tenant_id)
    on delete cascade;

alter table public.tam_responses
  drop constraint tam_responses_user_id_fkey,
  add constraint tam_responses_user_tenant_id_fkey
    foreign key (user_id, tenant_id)
    references public.users (id, tenant_id)
    on delete cascade;

create unique index if not exists ai_usage_session_id_unique_idx
  on public.ai_usage (session_id)
  where session_id is not null;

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
security invoker
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  select id
  into v_session_id
  from public.simulation_sessions
  where id = p_session_id
    and tenant_id = p_tenant_id
    and user_id = p_user_id
  for update;

  if not found then
    raise exception 'A sessão não pertence ao usuário e tenant informados.';
  end if;

  if exists (
    select 1
    from public.ai_usage
    where session_id = p_session_id
  ) then
    raise exception 'A sessão já possui uso de IA registrado.';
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

create or replace function public.save_tenant_config_with_audit(
  p_tenant_id uuid,
  p_user_id uuid,
  p_config jsonb
)
returns table(config jsonb, audit_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous jsonb;
  v_config public.tenant_config%rowtype;
  v_audit_id uuid;
begin
  if not exists (
    select 1
    from public.users
    where id = p_user_id
      and tenant_id = p_tenant_id
      and role = 'admin'
  ) then
    raise exception 'O usuário não administra o tenant informado.';
  end if;

  select to_jsonb(tenant_config)
  into v_previous
  from public.tenant_config
  where tenant_id = p_tenant_id;

  insert into public.tenant_config (
    tenant_id,
    sales_framework,
    ideal_customer_profile,
    product_pain_points,
    common_objections,
    average_ticket,
    market,
    decision_criteria
  )
  values (
    p_tenant_id,
    p_config ->> 'sales_framework',
    p_config ->> 'ideal_customer_profile',
    p_config -> 'product_pain_points',
    p_config -> 'common_objections',
    (p_config ->> 'average_ticket')::numeric,
    p_config ->> 'market',
    p_config -> 'decision_criteria'
  )
  on conflict (tenant_id) do update
  set sales_framework = excluded.sales_framework,
      ideal_customer_profile = excluded.ideal_customer_profile,
      product_pain_points = excluded.product_pain_points,
      common_objections = excluded.common_objections,
      average_ticket = excluded.average_ticket,
      market = excluded.market,
      decision_criteria = excluded.decision_criteria
  returning * into v_config;

  insert into public.tenant_config_audit (
    tenant_id,
    user_id,
    previous_config,
    next_config
  )
  values (
    p_tenant_id,
    p_user_id,
    v_previous,
    to_jsonb(v_config)
  )
  returning id into v_audit_id;

  return query select to_jsonb(v_config), v_audit_id;
end;
$$;

create or replace function public.complete_level_zero(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_next_journey jsonb,
  p_telemetry jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session public.simulation_sessions%rowtype;
begin
  select *
  into v_session
  from public.simulation_sessions
  where id = p_session_id
  for update;

  if found and (v_session.tenant_id <> p_tenant_id or v_session.user_id <> p_user_id) then
    raise exception 'A sessão não pertence ao usuário e tenant informados.';
  end if;

  if not found then
    insert into public.simulation_sessions (
      id,
      tenant_id,
      user_id,
      level_id,
      phase,
      status,
      completed_at
    )
    values (
      p_session_id,
      p_tenant_id,
      p_user_id,
      0,
      'briefing',
      'completed',
      now()
    );
  else
    update public.simulation_sessions
    set status = 'completed',
        completed_at = coalesce(completed_at, now())
    where id = p_session_id;
  end if;

  insert into public.user_journey (
    tenant_id,
    user_id,
    current_level,
    phase,
    boss_fights_unlocked,
    recovery_wins_needed,
    consecutive_simulation_wins,
    completed_levels
  )
  values (
    p_tenant_id,
    p_user_id,
    coalesce((p_next_journey ->> 'current_level')::integer, 1),
    coalesce((p_next_journey ->> 'phase')::public.game_phase, 'briefing'),
    coalesce(p_next_journey -> 'boss_fights_unlocked', '{}'::jsonb),
    coalesce((p_next_journey ->> 'recovery_wins_needed')::integer, 0),
    coalesce((p_next_journey ->> 'consecutive_simulation_wins')::integer, 0),
    coalesce(p_next_journey -> 'completed_levels', '[]'::jsonb)
  )
  on conflict (tenant_id, user_id) do update
  set current_level = excluded.current_level,
      phase = excluded.phase,
      boss_fights_unlocked = excluded.boss_fights_unlocked,
      recovery_wins_needed = excluded.recovery_wins_needed,
      consecutive_simulation_wins = excluded.consecutive_simulation_wins,
      completed_levels = excluded.completed_levels;

  insert into public.telemetry_xapi (
    tenant_id,
    user_id,
    session_id,
    xapi_statement
  )
  select p_tenant_id, p_user_id, p_session_id, statement
  from jsonb_array_elements(coalesce(p_telemetry, '[]'::jsonb)) as statement;
end;
$$;

create or replace function public.commit_simulation_outcome(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_journey jsonb,
  p_session jsonb,
  p_usage jsonb,
  p_telemetry jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session public.simulation_sessions%rowtype;
begin
  select *
  into v_session
  from public.simulation_sessions
  where id = p_session_id
    and tenant_id = p_tenant_id
    and user_id = p_user_id
  for update;

  if not found then
    raise exception 'A sessão não pertence ao usuário e tenant informados.';
  end if;

  if exists (
    select 1
    from public.ai_usage
    where session_id = p_session_id
  ) then
    raise exception 'A sessão já possui uso de IA registrado.';
  end if;

  update public.simulation_sessions
  set phase = coalesce((p_session ->> 'phase')::public.game_phase, v_session.phase),
      patience_current = coalesce((p_session ->> 'patience_current')::integer, v_session.patience_current),
      status = coalesce(p_session ->> 'status', v_session.status),
      crm_state = coalesce(p_session -> 'crm_state', v_session.crm_state),
      persona_context = coalesce(p_session -> 'persona_context', v_session.persona_context),
      attempt_seed = coalesce(p_session ->> 'attempt_seed', v_session.attempt_seed),
      completed_at = case
        when coalesce(p_session ->> 'status', v_session.status) in ('completed', 'failed', 'abandoned', 'game_over')
          then coalesce((p_session ->> 'completed_at')::timestamptz, v_session.completed_at, now())
        else v_session.completed_at
      end
  where id = p_session_id;

  insert into public.user_journey (
    tenant_id,
    user_id,
    current_level,
    phase,
    boss_fights_unlocked,
    recovery_wins_needed,
    consecutive_simulation_wins,
    completed_levels
  )
  values (
    p_tenant_id,
    p_user_id,
    coalesce((p_journey ->> 'current_level')::integer, v_session.level_id),
    coalesce((p_journey ->> 'phase')::public.game_phase, v_session.phase),
    coalesce(p_journey -> 'boss_fights_unlocked', '{}'::jsonb),
    coalesce((p_journey ->> 'recovery_wins_needed')::integer, 0),
    coalesce((p_journey ->> 'consecutive_simulation_wins')::integer, 0),
    coalesce(p_journey -> 'completed_levels', '[]'::jsonb)
  )
  on conflict (tenant_id, user_id) do update
  set current_level = excluded.current_level,
      phase = excluded.phase,
      boss_fights_unlocked = excluded.boss_fights_unlocked,
      recovery_wins_needed = excluded.recovery_wins_needed,
      consecutive_simulation_wins = excluded.consecutive_simulation_wins,
      completed_levels = excluded.completed_levels;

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
    coalesce(nullif(p_usage ->> 'provider', ''), 'groq'),
    p_usage ->> 'model',
    coalesce((p_usage ->> 'prompt_tokens')::integer, 0),
    coalesce((p_usage ->> 'completion_tokens')::integer, 0),
    coalesce((p_usage ->> 'estimated_cost_usd')::numeric, 0),
    (p_usage ->> 'ttfb_ms')::integer
  );

  insert into public.telemetry_xapi (
    tenant_id,
    user_id,
    session_id,
    xapi_statement
  )
  select p_tenant_id, p_user_id, p_session_id, statement
  from jsonb_array_elements(coalesce(p_telemetry, '[]'::jsonb)) as statement;
end;
$$;

create or replace function public.record_crm_field_event(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_session jsonb,
  p_telemetry jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session public.simulation_sessions%rowtype;
begin
  select *
  into v_session
  from public.simulation_sessions
  where id = p_session_id
    and tenant_id = p_tenant_id
    and user_id = p_user_id
  for update;

  if not found then
    raise exception 'A sessão não pertence ao usuário e tenant informados.';
  end if;

  update public.simulation_sessions
  set phase = coalesce((p_session ->> 'phase')::public.game_phase, v_session.phase),
      patience_current = coalesce((p_session ->> 'patience_current')::integer, v_session.patience_current),
      crm_state = coalesce(p_session -> 'crm_state', v_session.crm_state)
  where id = p_session_id;

  insert into public.telemetry_xapi (
    tenant_id,
    user_id,
    session_id,
    xapi_statement
  )
  select p_tenant_id, p_user_id, p_session_id, statement
  from jsonb_array_elements(coalesce(p_telemetry, '[]'::jsonb)) as statement;
end;
$$;

revoke all on function public.record_ai_usage(
  uuid, uuid, uuid, text, text, integer, integer, integer, numeric
) from public, anon, authenticated;
revoke all on function public.save_tenant_config_with_audit(uuid, uuid, jsonb)
  from public, anon, authenticated;
revoke all on function public.complete_level_zero(uuid, uuid, uuid, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.commit_simulation_outcome(
  uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb
) from public, anon, authenticated;
revoke all on function public.record_crm_field_event(uuid, uuid, uuid, jsonb, jsonb)
  from public, anon, authenticated;

grant execute on function public.record_ai_usage(
  uuid, uuid, uuid, text, text, integer, integer, integer, numeric
) to service_role;
grant execute on function public.save_tenant_config_with_audit(uuid, uuid, jsonb)
  to service_role;
grant execute on function public.complete_level_zero(uuid, uuid, uuid, jsonb, jsonb)
  to service_role;
grant execute on function public.commit_simulation_outcome(
  uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb
) to service_role;
grant execute on function public.record_crm_field_event(uuid, uuid, uuid, jsonb, jsonb)
  to service_role;

commit;
