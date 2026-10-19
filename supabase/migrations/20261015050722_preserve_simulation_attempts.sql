begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.simulation_sessions
  add column if not exists state_version integer not null default 0 check (state_version >= 0),
  add column if not exists message_history jsonb not null default '[]'::jsonb check (jsonb_typeof(message_history) = 'array');
drop index if exists public.ai_usage_session_id_unique_idx;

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
  v_journey public.user_journey%rowtype;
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

  if v_session.status <> 'active'
    or v_session.state_version is distinct from (p_session ->> 'expected_state_version')::integer then
    raise exception 'A tentativa mudou ou já foi encerrada.';
  end if;

  select * into v_journey from public.user_journey
  where tenant_id = p_tenant_id and user_id = p_user_id
  for update;
  if not found or jsonb_build_object(
    'current_level', v_journey.current_level,
    'phase', v_journey.phase,
    'recovery_wins_needed', v_journey.recovery_wins_needed,
    'consecutive_simulation_wins', v_journey.consecutive_simulation_wins,
    'boss_fights_unlocked', v_journey.boss_fights_unlocked,
    'completed_levels', v_journey.completed_levels
  ) is distinct from p_session -> 'expected_journey' then
    raise exception 'A jornada mudou durante a simulação.';
  end if;

  if exists (
    select 1
    from public.ai_usage
    where id = (p_usage ->> 'id')::uuid
  ) then
    raise exception 'A sessão já possui uso de IA registrado.';
  end if;

  update public.simulation_sessions
  set phase = coalesce((p_session ->> 'phase')::public.game_phase, v_session.phase),
      patience_current = coalesce((p_session ->> 'patience_current')::integer, v_session.patience_current),
      status = coalesce(p_session ->> 'status', v_session.status),
      crm_state = coalesce(p_session -> 'crm_state', v_session.crm_state),
      persona_context = case when v_session.attempt_seed is null then coalesce(p_session -> 'persona_context', v_session.persona_context) else v_session.persona_context end,
      attempt_seed = coalesce(v_session.attempt_seed, p_session ->> 'attempt_seed'),
      state_version = v_session.state_version + 1,
      message_history = p_session -> 'message_history',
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
    id,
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
    (p_usage ->> 'id')::uuid,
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

  if v_session.status <> 'active'
    or v_session.state_version is distinct from (p_session ->> 'expected_state_version')::integer then
    raise exception 'A tentativa mudou ou já foi encerrada.';
  end if;

  update public.simulation_sessions
  set crm_state = coalesce(p_session -> 'crm_state', v_session.crm_state),
      state_version = v_session.state_version + 1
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

revoke all on function public.commit_simulation_outcome(uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.record_crm_field_event(uuid, uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.commit_simulation_outcome(uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.record_crm_field_event(uuid, uuid, uuid, jsonb, jsonb) to service_role;
commit;
