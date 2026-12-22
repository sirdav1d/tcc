-- Level 1: the lead opens the conversation before the seller writes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Section 1: a new level 1 attempt waits, with the clock paused, for the lead opening.
create function private.pause_level_one_clock()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.level_id = 1 and new.phase in ('simulation', 'boss') then
    new.clock_paused := true;
  end if;
  return new;
end;
$$;

revoke all on function private.pause_level_one_clock() from public, anon, authenticated;

create trigger pause_level_one_clock
  before insert on public.simulation_sessions
  for each row execute function private.pause_level_one_clock();

-- Section 2: the attempt view shows the opening first and keeps the level 1 lead role
-- private while the attempt is active.
create or replace function private.simulation_attempt_view(
  p_id uuid,
  p_user uuid,
  p_tenant uuid
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with projected as (
  select
    s.*,
    s.active_elapsed_ms + case
      when s.clock_paused then 0
      else greatest(
        0,
        floor(extract(epoch from (now() - s.clock_started_at)) * 1000)
      )::bigint
    end as total_active_elapsed_ms
  from public.simulation_sessions s
  where s.id = p_id
    and s.user_id = p_user
    and s.tenant_id = p_tenant
    and s.schema_version = 2
), visible as (
  select
    p.*,
    case
      when p.phase = 'boss' and p.status = 'active' then
        greatest(0, p.total_active_elapsed_ms - p.passive_clock_baseline_ms)
      else p.total_active_elapsed_ms
    end as visible_active_elapsed_ms,
    c.scenario_snapshot #> '{persona,persona}' as lead,
    c.pedagogy_state -> 'evidence' as evidence,
    c.scenario_snapshot -> 'opening' as opening
  from projected p
  left join private.simulation_session_context c on c.session_id = p.id
)
select jsonb_build_object(
  'id', s.id,
  'levelId', s.level_id,
  'phase', s.phase,
  'status', s.status,
  'stateVersion', s.state_version,
  'crmVersion', s.crm_version,
  'crm', jsonb_build_object(
    'company', '', 'contactName', '', 'authority', '', 'pain', '',
    'budget', '', 'timing', '', 'nextStep', '', 'scheduledAt', '',
    'notes', ''
  ) || s.crm_state,
  'serverNow', now(),
  'activeElapsedMs', s.visible_active_elapsed_ms,
  'clockPaused', s.clock_paused,
  'bossTimeLimitMs', private.boss_time_limit_ms(),
  'terminationReason', s.termination_reason,
  -- The DiSC profile and the assessment stay server-side until the attempt ends.
  'lead', case when jsonb_typeof(s.lead) = 'object' then jsonb_build_object(
    'name', s.lead ->> 'name',
    'role', case when s.status = 'active' and s.level_id = 1 then null else s.lead ->> 'role' end,
    'disc', case when s.status = 'active' then null else s.lead ->> 'disc' end
  ) end,
  'observedCriteria', case when s.status = 'active' then '[]'::jsonb else coalesce((
    select jsonb_agg(distinct e ->> 'criterionId' order by e ->> 'criterionId')
    from jsonb_array_elements(
      case when jsonb_typeof(s.evidence) = 'array' then s.evidence else '[]'::jsonb end
    ) e
    where e ->> 'kind' = 'observed' and e ->> 'criterionId' is not null
  ), '[]'::jsonb) end,
  'messages', coalesce((
    select jsonb_agg(m.item order by m.ordinal, m.side)
    from (
      select
        t.ordinal,
        0 as side,
        jsonb_build_object(
          'id', t.id::text || ':user',
          'role', 'user',
          'content', t.message
        ) as item
      from public.simulation_turns t
      where t.session_id = s.id and t.status = 'committed'
      union all
      select
        t.ordinal,
        1,
        jsonb_build_object(
          'id', t.id::text || ':assistant',
          'role', 'assistant',
          'content', t.response
        )
      from public.simulation_turns t
      where t.session_id = s.id and t.status = 'committed'
      union all
      select
        -1,
        0,
        jsonb_build_object(
          'id', s.id::text || ':opening',
          'role', 'assistant',
          'content', s.opening ->> 'text'
        )
      where jsonb_typeof(s.opening) = 'object'
    ) m
  ), '[]'::jsonb)
)
from visible s;
$$;

-- Section 3: the server reads whether the opening is still pending, and its scenario.
create function public.prepare_simulation_opening(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  s public.simulation_sessions%rowtype;
  snapshot jsonb;
  attempt jsonb;
begin
  if not exists(
    select 1
    from public.users
    where id = p_user_id
      and tenant_id = p_tenant_id
      and role in ('sdr', 'admin')
  ) then
    raise exception 'Invalid actor';
  end if;

  select * into s
  from public.simulation_sessions
  where id = p_session_id
    and user_id = p_user_id
    and tenant_id = p_tenant_id
    and schema_version = 2;
  if not found then
    raise exception 'Invalid session';
  end if;

  select scenario_snapshot into snapshot
  from private.simulation_session_context
  where session_id = s.id;
  attempt := private.simulation_attempt_view(s.id, p_user_id, p_tenant_id);

  -- Attempts with history from before the opening count as opened.
  if jsonb_typeof(snapshot -> 'opening') = 'object'
    or exists(
      select 1
      from public.simulation_turns
      where session_id = s.id and status = 'committed'
    ) then
    return jsonb_build_object('kind', 'opened', 'attempt', attempt);
  end if;
  if s.level_id <> 1
    or s.status <> 'active'
    or s.phase not in ('simulation', 'boss') then
    return jsonb_build_object('code', 'state-conflict', 'attempt', attempt);
  end if;

  return jsonb_build_object(
    'kind', 'pending',
    'context', jsonb_build_object('scenarioSnapshot', snapshot),
    'attempt', attempt
  );
end;
$$;

-- Section 4: the first opening written wins; it freezes the lead and starts the clock.
-- Callers hold locks in the shared user -> session order.
create function public.commit_simulation_opening(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_persona jsonb,
  p_scenario jsonb,
  p_opening jsonb
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  s public.simulation_sessions%rowtype;
  c private.simulation_session_context%rowtype;
begin
  perform 1
  from public.users
  where id = p_user_id
    and tenant_id = p_tenant_id
    and role in ('sdr', 'admin')
  for no key update;
  if not found then
    raise exception 'Invalid actor';
  end if;

  if jsonb_typeof(p_persona) is distinct from 'object'
    or jsonb_typeof(p_scenario) is distinct from 'object'
    or coalesce(length(btrim(p_opening ->> 'text')), 0) not between 1 and 4000
    or nullif(p_opening ->> 'model', '') is null then
    raise exception 'Invalid opening';
  end if;

  select * into s
  from public.simulation_sessions
  where id = p_session_id
    and user_id = p_user_id
    and tenant_id = p_tenant_id
    and schema_version = 2
  for update;
  if not found then
    raise exception 'Invalid session';
  end if;
  select * into c
  from private.simulation_session_context
  where session_id = s.id
  for update;
  if not found then
    raise exception 'Invalid session';
  end if;

  if jsonb_typeof(c.scenario_snapshot -> 'opening') = 'object' then
    return jsonb_build_object(
      'kind', 'opened',
      'attempt', private.simulation_attempt_view(s.id, p_user_id, p_tenant_id)
    );
  end if;
  if s.level_id <> 1
    or s.status <> 'active'
    or s.phase not in ('simulation', 'boss')
    or exists(
      select 1
      from public.simulation_turns
      where session_id = s.id
        and status in ('committed', 'reserved', 'uncertain')
    ) then
    return jsonb_build_object(
      'code', 'state-conflict',
      'attempt', private.simulation_attempt_view(s.id, p_user_id, p_tenant_id)
    );
  end if;

  update private.simulation_session_context
  set scenario_snapshot = jsonb_set(
        case
          when coalesce(scenario_snapshot -> 'persona', 'null'::jsonb) = 'null'::jsonb
            then jsonb_set(scenario_snapshot, '{persona}', p_persona)
          else scenario_snapshot
        end,
        '{opening}',
        jsonb_build_object(
          'text', btrim(p_opening ->> 'text'),
          'model', p_opening ->> 'model',
          'createdAt', now()
        )
      ),
      pedagogy_state = case
        when pedagogy_state ? 'scenario' then pedagogy_state
        else pedagogy_state || jsonb_build_object('scenario', p_scenario)
      end
  where session_id = s.id;

  update public.simulation_sessions
  set active_elapsed_ms = active_elapsed_ms + case
        when clock_paused then 0
        else greatest(
          0,
          floor(extract(epoch from (now() - clock_started_at)) * 1000)
        )::bigint
      end,
      clock_paused = false,
      clock_started_at = now(),
      state_version = state_version + 1
  where id = s.id;

  return jsonb_build_object(
    'kind', 'opened',
    'attempt', private.simulation_attempt_view(s.id, p_user_id, p_tenant_id)
  );
end;
$$;

-- Section 5: the seller writes on level 1 only after the lead opening (or legacy history).
create or replace function public.reserve_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_state_version integer,p_message text,p_model text,p_lease_ms integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('sdr','admin') for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 if j.current_level not between 1 and 5 or j.phase not in ('simulation','boss') then
  return jsonb_build_object('kind','rejected','code','state-conflict','journeyVersion',j.version);
 end if;
 if exists(select 1 from public.simulation_sessions s left join private.simulation_session_context c on c.session_id=s.id
  where s.id=p_session_id and s.user_id=p_user_id and s.tenant_id=p_tenant_id and s.schema_version=2 and s.level_id=1
  and jsonb_typeof(c.scenario_snapshot->'opening') is distinct from 'object'
  and not exists(select 1 from public.simulation_turns t where t.session_id=s.id and t.status='committed')) then
  return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(p_session_id,p_user_id,p_tenant_id));
 end if;
 return private.reserve_simulation_turn(p_tenant_id,p_user_id,p_session_id,p_request_id,p_expected_state_version,p_message,p_model,p_lease_ms);
end;
$$;

revoke all on function public.prepare_simulation_opening(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.prepare_simulation_opening(uuid, uuid, uuid) to service_role;
revoke all on function public.commit_simulation_opening(uuid, uuid, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.commit_simulation_opening(uuid, uuid, uuid, jsonb, jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
