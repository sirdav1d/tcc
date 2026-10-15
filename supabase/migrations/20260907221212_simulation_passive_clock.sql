begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.simulation_sessions
  add column passive_clock_baseline_ms bigint not null default 0
    check (passive_clock_baseline_ms >= 0),
  add column passive_patience_loss integer not null default 0
    check (passive_patience_loss >= 0);

-- Existing active attempts keep all prior patience. Passive pressure starts
-- when this migration is applied, without reclassifying earlier active time.
update public.simulation_sessions
set active_elapsed_ms = active_elapsed_ms + case
      when clock_paused then 0
      else greatest(
        0,
        floor(extract(epoch from (now() - clock_started_at)) * 1000)
      )::bigint
    end,
    passive_clock_baseline_ms = active_elapsed_ms + case
      when clock_paused then 0
      else greatest(
        0,
        floor(extract(epoch from (now() - clock_started_at)) * 1000)
      )::bigint
    end,
    clock_started_at = case when clock_paused then clock_started_at else now() end
where schema_version = 2
  and level_id = 5
  and phase = 'boss'
  and status = 'active';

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
      when p.level_id = 5 and p.phase = 'boss' and p.status = 'active' then
        greatest(0, p.total_active_elapsed_ms - p.passive_clock_baseline_ms)
      else p.total_active_elapsed_ms
    end as visible_active_elapsed_ms,
    case
      when p.level_id = 5 and p.phase = 'boss' and p.status = 'active' then least(
        2147483647::numeric,
        floor(
          greatest(0, p.total_active_elapsed_ms - p.passive_clock_baseline_ms)
          / 10000.0
        )
      )::integer
      else p.passive_patience_loss
    end as projected_passive_loss
  from projected p
)
select jsonb_build_object(
  'id', s.id,
  'levelId', s.level_id,
  'phase', s.phase,
  'status', s.status,
  'stateVersion', s.state_version,
  'crmVersion', s.crm_version,
  'patience', greatest(
    0,
    s.patience_current - greatest(
      0,
      s.projected_passive_loss - s.passive_patience_loss
    )
  ),
  'crm', jsonb_build_object(
    'company', '', 'contactName', '', 'authority', '', 'pain', '',
    'budget', '', 'timing', '', 'nextStep', '', 'scheduledAt', '',
    'notes', ''
  ) || s.crm_state,
  'serverNow', now(),
  'activeElapsedMs', s.visible_active_elapsed_ms,
  'clockPaused', s.clock_paused,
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
    ) m
  ), '[]'::jsonb)
)
from visible s;
$$;

-- Callers hold locks in the shared user -> journey -> session order.
create function private.sync_simulation_passive_clock_locked(
  p_session_id uuid,
  p_user_id uuid,
  p_tenant_id uuid
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  s public.simulation_sessions%rowtype;
  total_elapsed bigint;
  eligible_elapsed bigint;
  total_loss integer;
  next_patience integer;
begin
  select * into s
  from public.simulation_sessions
  where id = p_session_id
    and user_id = p_user_id
    and tenant_id = p_tenant_id
    and schema_version = 2
  for update;

  if not found
    or s.status <> 'active'
    or s.level_id <> 5
    or s.phase <> 'boss'
    or s.clock_paused then
    return false;
  end if;

  total_elapsed = s.active_elapsed_ms + greatest(
    0,
    floor(extract(epoch from (now() - s.clock_started_at)) * 1000)
  )::bigint;
  eligible_elapsed = greatest(
    0,
    total_elapsed - s.passive_clock_baseline_ms
  );
  total_loss = least(
    2147483647::numeric,
    floor(eligible_elapsed / 10000.0)
  )::integer;

  if total_loss <= s.passive_patience_loss then
    return false;
  end if;

  next_patience = greatest(
    0,
    s.patience_current - (total_loss - s.passive_patience_loss)
  );

  update public.simulation_sessions
  set active_elapsed_ms = total_elapsed,
      clock_started_at = now(),
      passive_patience_loss = total_loss,
      patience_current = next_patience,
      status = case when next_patience = 0 then 'game_over' else status end,
      completed_at = case when next_patience = 0 then now() else completed_at end,
      clock_paused = case when next_patience = 0 then true else clock_paused end,
      state_version = state_version + 1
  where id = s.id;

  if next_patience > 0 then
    return false;
  end if;

  update public.user_journey
  set phase = 'simulation',
      boss_fights_unlocked = jsonb_set(
        boss_fights_unlocked,
        '{5}',
        'false'::jsonb
      ),
      recovery_wins_needed = 2,
      consecutive_simulation_wins = 0
  where user_id = p_user_id
    and tenant_id = p_tenant_id
    and current_level = 5
    and phase = 'boss';
  if not found then
    raise exception 'Invalid passive clock journey';
  end if;

  insert into public.telemetry_xapi(
    tenant_id,
    user_id,
    session_id,
    xapi_statement
  ) values (
    p_tenant_id,
    p_user_id,
    s.id,
    jsonb_build_object(
      'actor', jsonb_build_object('id', p_user_id, 'name', 'SDR'),
      'verb', jsonb_build_object(
        'id', 'lost-simulation',
        'display', 'Perdeu a simulação'
      ),
      'object', jsonb_build_object(
        'id', 'simulation-session-' || s.id,
        'definition', jsonb_build_object('name', 'Boss fight do nível 5')
      ),
      'result', jsonb_build_object(
        'success', false,
        'score', jsonb_build_object('scaled', 0),
        'extensions', jsonb_build_object(
          'reason', 'passive-clock-expired',
          'activeElapsedMs', eligible_elapsed,
          'passivePatienceLoss', total_loss,
          'patience', 0
        )
      ),
      'context', jsonb_build_object(
        'extensions', jsonb_build_object(
          'tenantId', p_tenant_id,
          'userId', p_user_id,
          'sessionId', s.id,
          'levelId', 5,
          'phase', 'boss',
          'schemaVersion', 'xapi-sg-1.0'
        )
      ),
      'timestamp', to_char(
        now() at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
      )
    )
  );

  return true;
end;
$$;

create function public.sync_simulation_clock(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid
) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  t public.simulation_turns%rowtype;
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

  perform 1
  from public.user_journey
  where user_id = p_user_id and tenant_id = p_tenant_id
  for update;
  if not found then
    raise exception 'Missing journey';
  end if;

  perform 1
  from public.simulation_sessions
  where id = p_session_id
    and user_id = p_user_id
    and tenant_id = p_tenant_id
    and schema_version = 2
  for update;
  if not found then
    return null;
  end if;

  select * into t
  from public.simulation_turns
  where session_id = p_session_id
    and status in ('reserved', 'uncertain')
    and expires_at <= now()
  for update;
  if found
    and exists(
      select 1
      from public.ai_generation_attempts
      where related_turn_id = t.id
    )
    and not exists(
      select 1
      from public.ai_generation_attempts
      where related_turn_id = t.id
        and state not in ('settled', 'cancelled')
    ) then
    perform private.close_simulation_turn(t.id);
  end if;

  perform private.sync_simulation_passive_clock_locked(
    p_session_id,
    p_user_id,
    p_tenant_id
  );
  return jsonb_build_object(
    'attempt', private.simulation_attempt_view(
      p_session_id,
      p_user_id,
      p_tenant_id
    ),
    'journey', private.simulation_journey_view(
      p_user_id,
      p_tenant_id
    )
  );
end;
$$;

create or replace function public.read_simulation_attempt(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid
) returns jsonb
language sql volatile security invoker set search_path = '' as $$
select public.sync_simulation_clock(
  p_tenant_id,
  p_user_id,
  p_session_id
) -> 'attempt';
$$;

create or replace function public.get_active_simulation_attempt(
  p_tenant_id uuid,
  p_user_id uuid
) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  sid uuid;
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

  select id into sid
  from public.simulation_sessions
  where tenant_id = p_tenant_id
    and user_id = p_user_id
    and schema_version = 2
    and status = 'active';
  if not found then
    return null;
  end if;

  return public.sync_simulation_clock(
    p_tenant_id,
    p_user_id,
    sid
  ) -> 'attempt';
end;
$$;

create or replace function public.reserve_simulation_turn(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_request_id uuid,
  p_expected_state_version integer,
  p_message text,
  p_model text,
  p_lease_ms integer
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  j public.user_journey%rowtype;
  s public.simulation_sessions%rowtype;
  t public.simulation_turns%rowtype;
  payload text;
  decision jsonb;
  attempt_id uuid = gen_random_uuid();
  turn_id uuid = gen_random_uuid();
  context jsonb;
  ordinal integer;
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
  if p_request_id is null
    or p_message is null
    or length(btrim(p_message)) not between 1 and 4000
    or p_lease_ms is null
    or p_lease_ms not between 1 and 60000 then
    raise exception 'Invalid turn';
  end if;

  select * into j
  from public.user_journey
  where user_id = p_user_id and tenant_id = p_tenant_id
  for update;
  if not found then
    raise exception 'Missing journey';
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

  payload = jsonb_build_object(
    'sessionId', p_session_id,
    'expectedStateVersion', p_expected_state_version,
    'message', p_message
  )::text;
  select * into t
  from public.simulation_turns
  where user_id = p_user_id
    and tenant_id = p_tenant_id
    and request_id = p_request_id
  for update;
  if found then
    if t.payload_hash <> payload then
      return jsonb_build_object(
        'kind', 'rejected',
        'code', 'state-conflict',
        'attempt', private.simulation_attempt_view(
          s.id,
          p_user_id,
          p_tenant_id
        )
      );
    end if;
    if t.status = 'committed' then
      return jsonb_build_object('kind', 'replay', 'result', t.result);
    end if;
    if t.expires_at <= now() then
      perform private.close_simulation_turn(t.id);
    end if;
    return jsonb_build_object(
      'kind', 'rejected',
      'code', 'turn-not-replayable',
      'attempt', private.simulation_attempt_view(
        s.id,
        p_user_id,
        p_tenant_id
      )
    );
  end if;

  if s.status <> 'active'
    or s.state_version is distinct from p_expected_state_version
    or j.current_level <> s.level_id
    or j.phase <> s.phase
    or exists(
      select 1
      from public.simulation_turns
      where session_id = s.id and status in ('reserved', 'uncertain')
    ) then
    return jsonb_build_object(
      'kind', 'rejected',
      'code', 'state-conflict',
      'attempt', private.simulation_attempt_view(
        s.id,
        p_user_id,
        p_tenant_id
      )
    );
  end if;

  decision = private.ai_admission_decision(
    p_tenant_id,
    p_user_id,
    attempt_id
  );
  if not (decision ->> 'admitted')::boolean then
    return decision || jsonb_build_object('kind', 'rejected');
  end if;

  if private.sync_simulation_passive_clock_locked(
    s.id,
    p_user_id,
    p_tenant_id
  ) then
    return jsonb_build_object(
      'kind', 'rejected',
      'code', 'state-conflict',
      'attempt', private.simulation_attempt_view(
        s.id,
        p_user_id,
        p_tenant_id
      )
    );
  end if;

  select * into j
  from public.user_journey
  where user_id = p_user_id and tenant_id = p_tenant_id;
  select * into s
  from public.simulation_sessions
  where id = p_session_id
    and user_id = p_user_id
    and tenant_id = p_tenant_id
    and schema_version = 2;
  if s.status <> 'active' or j.current_level <> s.level_id or j.phase <> s.phase then
    return jsonb_build_object(
      'kind', 'rejected',
      'code', 'state-conflict',
      'attempt', private.simulation_attempt_view(
        s.id,
        p_user_id,
        p_tenant_id
      )
    );
  end if;

  select coalesce(max(st.ordinal), 0) + 1 into ordinal
  from public.simulation_turns st
  where session_id = s.id;
  insert into public.simulation_turns(
    id,
    session_id,
    user_id,
    tenant_id,
    request_id,
    ordinal,
    payload_hash,
    status,
    message,
    expected_journey_version,
    expected_state_version,
    crm_version,
    crm_snapshot,
    expires_at
  ) values (
    turn_id,
    s.id,
    p_user_id,
    p_tenant_id,
    p_request_id,
    ordinal,
    payload,
    'reserved',
    p_message,
    j.version,
    s.state_version,
    s.crm_version,
    s.crm_state,
    now() + p_lease_ms * interval '1 millisecond'
  );
  insert into public.ai_generation_attempts(
    id,
    user_id,
    tenant_id,
    related_session_id,
    related_turn_id,
    model,
    activity,
    expires_at
  ) values (
    attempt_id,
    p_user_id,
    p_tenant_id,
    s.id,
    turn_id,
    p_model,
    'simulation',
    now() + p_lease_ms * interval '1 millisecond'
  );
  update public.simulation_sessions
  set active_elapsed_ms = active_elapsed_ms + case
        when clock_paused then 0
        else greatest(
          0,
          floor(extract(epoch from (now() - clock_started_at)) * 1000)
        )::bigint
      end,
      clock_paused = true
  where id = s.id;
  select jsonb_build_object(
    'scenarioSnapshot', scenario_snapshot,
    'pedagogyState', pedagogy_state
  ) into context
  from private.simulation_session_context
  where session_id = s.id;
  return jsonb_build_object(
    'kind', 'reserved',
    'turnId', turn_id,
    'attemptId', attempt_id,
    'model', p_model,
    'ordinal', ordinal,
    'attempt', private.simulation_attempt_view(
      s.id,
      p_user_id,
      p_tenant_id
    ),
    'journey', private.simulation_journey_view(p_user_id, p_tenant_id),
    'context', context,
    'crmSnapshot', s.crm_state,
    'crmVersion', s.crm_version
  );
end;
$$;

-- New attempts explicitly start the passive counter at zero. Existing replay,
-- ownership, CAS, restart and frozen-context behavior remains unchanged.
create or replace function public.start_simulation_attempt(
  p_tenant_id uuid,
  p_user_id uuid,
  p_request_id uuid,
  p_expected_journey_version integer,
  p_phase public.game_phase,
  p_restart_session_id uuid default null,
  p_expected_state_version integer default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  j public.user_journey%rowtype;
  s public.simulation_sessions%rowtype;
  restarting public.simulation_sessions%rowtype;
  saved private.simulation_attempt_requests%rowtype;
  payload jsonb;
  result jsonb;
  new_id uuid;
  seed uuid;
  config jsonb;
begin
  perform 1
  from public.users
  where id = p_user_id
    and tenant_id = p_tenant_id
    and role in ('sdr', 'admin')
  for no key update;
  if not found then
    raise exception 'Invalid attempt';
  end if;

  payload = jsonb_build_object(
    'operation', 'start',
    'phase', p_phase,
    'journeyVersion', p_expected_journey_version,
    'restartSession', p_restart_session_id,
    'stateVersion', p_expected_state_version
  );
  select * into saved
  from private.simulation_attempt_requests
  where tenant_id = p_tenant_id
    and user_id = p_user_id
    and request_id = p_request_id;
  if found then
    if saved.payload <> payload then
      return jsonb_build_object('code', 'state-conflict');
    end if;
    return saved.result;
  end if;

  select * into j
  from public.user_journey
  where tenant_id = p_tenant_id and user_id = p_user_id
  for update;
  if not found
    or j.current_level = 0
    or j.phase not in ('simulation', 'boss')
    or j.phase is distinct from p_phase then
    raise exception 'Invalid attempt';
  end if;
  if p_phase = 'boss'
    and not coalesce(
      (j.boss_fights_unlocked ->> j.current_level::text)::boolean,
      false
    ) then
    raise exception 'Invalid attempt';
  end if;

  select * into s
  from public.simulation_sessions
  where tenant_id = p_tenant_id
    and user_id = p_user_id
    and schema_version = 2
    and status = 'active'
  for update;
  if s.id is not null then
    perform private.sync_simulation_passive_clock_locked(
      s.id,
      p_user_id,
      p_tenant_id
    );
    select * into j
    from public.user_journey
    where tenant_id = p_tenant_id and user_id = p_user_id;
    select * into s
    from public.simulation_sessions
    where tenant_id = p_tenant_id
      and user_id = p_user_id
      and schema_version = 2
      and status = 'active';
  end if;

  if j.version is distinct from p_expected_journey_version
    or j.phase is distinct from p_phase then
    return jsonb_build_object(
      'code', 'state-conflict',
      'journeyVersion', j.version,
      'attempt', private.simulation_attempt_view(
        s.id,
        p_user_id,
        p_tenant_id
      )
    );
  end if;

  if p_restart_session_id is not null then
    select * into restarting
    from public.simulation_sessions
    where id = p_restart_session_id
      and tenant_id = p_tenant_id
      and user_id = p_user_id
      and schema_version = 2
    for update;
    if not found then
      raise exception 'Invalid attempt';
    end if;
    if s.id is not null and s.id <> restarting.id then
      return jsonb_build_object(
        'code', 'state-conflict',
        'attempt', private.simulation_attempt_view(
          s.id,
          p_user_id,
          p_tenant_id
        )
      );
    end if;
    if restarting.state_version is distinct from p_expected_state_version
      or restarting.status not in ('active', 'completed', 'game_over')
      or restarting.level_id <> j.current_level then
      return jsonb_build_object(
        'code', 'state-conflict',
        'attempt', private.simulation_attempt_view(
          restarting.id,
          p_user_id,
          p_tenant_id
        )
      );
    end if;
    if exists(
      select 1
      from public.simulation_turns
      where session_id = restarting.id
        and status in ('reserved', 'uncertain')
    ) then
      return jsonb_build_object(
        'code', 'state-conflict',
        'attempt', private.simulation_attempt_view(
          restarting.id,
          p_user_id,
          p_tenant_id
        )
      );
    end if;
    if restarting.status = 'active' then
      update public.simulation_sessions
      set status = 'abandoned',
          completed_at = now(),
          state_version = state_version + 1,
          active_elapsed_ms = active_elapsed_ms + case
            when clock_paused then 0
            else greatest(
              0,
              floor(
                extract(epoch from (now() - clock_started_at)) * 1000
              )
            )::bigint
          end,
          clock_paused = true
      where id = restarting.id;
    end if;
    s.id = null;
  end if;

  if s.id is not null
    and (s.level_id <> j.current_level or s.phase <> p_phase) then
    return jsonb_build_object(
      'code', 'state-conflict',
      'attempt', private.simulation_attempt_view(
        s.id,
        p_user_id,
        p_tenant_id
      )
    );
  end if;

  if s.id is null then
    new_id = gen_random_uuid();
    seed = gen_random_uuid();
    select jsonb_build_object(
      'id', id,
      'version', updated_at,
      'idealCustomerProfile', ideal_customer_profile,
      'productPainPoints', product_pain_points,
      'commonObjections', common_objections,
      'averageTicket', average_ticket,
      'market', market,
      'decisionCriteria', decision_criteria
    ) into config
    from public.tenant_config
    where tenant_id = p_tenant_id;
    if config is null then
      raise exception 'Missing tenant configuration';
    end if;
    insert into public.simulation_sessions(
      id,
      tenant_id,
      user_id,
      level_id,
      phase,
      patience_start,
      patience_current,
      status,
      crm_state,
      schema_version,
      clock_started_at,
      clock_paused,
      passive_clock_baseline_ms,
      passive_patience_loss
    ) values (
      new_id,
      p_tenant_id,
      p_user_id,
      j.current_level,
      p_phase,
      70,
      70,
      'active',
      '{}',
      2,
      now(),
      false,
      0,
      0
    );
    insert into private.simulation_session_context(
      session_id,
      user_id,
      tenant_id,
      scenario_snapshot,
      pedagogy_state
    ) values (
      new_id,
      p_user_id,
      p_tenant_id,
      jsonb_build_object(
        'schemaVersion', 1,
        'id', new_id,
        'seed', seed,
        'levelId', j.current_level,
        'phase', p_phase,
        'tenantConfig', config,
        'catalogVersion', 0,
        'facts', '{}'::jsonb,
        'revealRules', '[]'::jsonb,
        'criteria', '[]'::jsonb,
        'persona', null,
        'expectedOutcome', null,
        'timeWindow', null
      ),
      jsonb_build_object(
        'ruleVersion', 'attempt-v2-unconfigured',
        'revealedFactIds', '[]'::jsonb,
        'evidence', '[]'::jsonb,
        'claims', '[]'::jsonb
      )
    );
  else
    new_id = s.id;
  end if;

  result = jsonb_build_object(
    'attempt', private.simulation_attempt_view(
      new_id,
      p_user_id,
      p_tenant_id
    )
  );
  insert into private.simulation_attempt_requests
  values (p_tenant_id, p_user_id, p_request_id, payload, result);
  return result;
end;
$$;

revoke all on function private.sync_simulation_passive_clock_locked(
  uuid,
  uuid,
  uuid
) from public, anon, authenticated;
grant execute on function private.sync_simulation_passive_clock_locked(
  uuid,
  uuid,
  uuid
) to service_role;
revoke all on function public.sync_simulation_clock(
  uuid,
  uuid,
  uuid
) from public, anon, authenticated;
grant execute on function public.sync_simulation_clock(
  uuid,
  uuid,
  uuid
) to service_role;

commit;
