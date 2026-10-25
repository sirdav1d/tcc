begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Final challenges already running keep the time spent before the limit
-- existed: only active time after this migration counts towards it.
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
  and phase = 'boss'
  and status = 'active';

drop function public.ensure_owned_simulation_session(
  uuid, uuid, uuid, integer, public.game_phase, integer, jsonb, text, jsonb
);
drop function public.commit_simulation_outcome(uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb);

-- Single source of the final challenge limit: 8 minutes of active time.
create function private.boss_time_limit_ms() returns bigint
language sql immutable security invoker set search_path = '' as $$
  select 480000::bigint
$$;

alter table public.simulation_sessions
  add column termination_reason text
    check (termination_reason in ('time_expired', 'prompt_injection')),
  drop column patience_start,
  drop column patience_current,
  drop column passive_patience_loss;

-- Development turns recorded before this migration lose the removed fields.
update public.simulation_turns
set evaluation = evaluation - 'patienceDelta' - 'currentPatience',
    result = result
      #- '{evaluation,patienceDelta}'
      #- '{evaluation,currentPatience}'
      #- '{attempt,patience}'
where evaluation ?| array['patienceDelta', 'currentPatience']
  or result -> 'evaluation' ?| array['patienceDelta', 'currentPatience']
  or result -> 'attempt' ? 'patience';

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
    c.pedagogy_state -> 'evidence' as evidence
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
    'role', s.lead ->> 'role',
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
    ) m
  ), '[]'::jsonb)
)
from visible s;
$$;

-- Callers hold locks in the shared user -> journey -> session order.
create or replace function private.sync_simulation_passive_clock_locked(
  p_session_id uuid,
  p_user_id uuid,
  p_tenant_id uuid
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  s public.simulation_sessions%rowtype;
  total_elapsed bigint;
  eligible_elapsed bigint;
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

  if eligible_elapsed < private.boss_time_limit_ms() then
    return false;
  end if;

  update public.simulation_sessions
  set active_elapsed_ms = total_elapsed,
      clock_started_at = now(),
      status = 'game_over',
      termination_reason = 'time_expired',
      completed_at = now(),
      clock_paused = true,
      state_version = state_version + 1
  where id = s.id;

  update public.user_journey
  set phase = 'simulation',
      boss_fights_unlocked = jsonb_set(
        boss_fights_unlocked,
        array[s.level_id::text],
        'false'::jsonb
      ),
      recovery_wins_needed = 2,
      consecutive_simulation_wins = 0
  where user_id = p_user_id
    and tenant_id = p_tenant_id
    and current_level = s.level_id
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
        'id', 'time-expired',
        'display', 'Tempo esgotado'
      ),
      'object', jsonb_build_object(
        'id', 'simulation-session-' || s.id,
        'definition', jsonb_build_object(
          'name', 'Boss fight do nível ' || s.level_id
        )
      ),
      'result', jsonb_build_object(
        'success', false,
        'score', jsonb_build_object('scaled', 0),
        'extensions', jsonb_build_object(
          'activeElapsedMs', eligible_elapsed,
          'levelId', s.level_id
        )
      ),
      'context', jsonb_build_object(
        'extensions', jsonb_build_object(
          'tenantId', p_tenant_id,
          'userId', p_user_id,
          'sessionId', s.id,
          'levelId', s.level_id,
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

-- New attempts start the final challenge clock baseline at zero. Existing
-- replay, ownership, CAS, restart and frozen-context behavior remains unchanged.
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
      status,
      crm_state,
      schema_version,
      clock_started_at,
      clock_paused,
      passive_clock_baseline_ms
    ) values (
      new_id,
      p_tenant_id,
      p_user_id,
      j.current_level,
      p_phase,
      'active',
      '{}',
      2,
      now(),
      false,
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

create or replace function public.commit_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_turn_id uuid,p_expected_journey_version integer,p_expected_state_version integer,p_terminal_outcome text,p_evaluation jsonb,p_journey jsonb,p_pedagogy_state jsonb,p_telemetry jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype; s public.simulation_sessions%rowtype; t public.simulation_turns%rowtype; sid uuid; final_result jsonb; terminal text;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select session_id into sid from public.simulation_turns where id=p_turn_id and user_id=p_user_id and tenant_id=p_tenant_id;
 if not found then raise exception 'Invalid turn'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 select * into s from public.simulation_sessions where id=sid for update;
 select * into t from public.simulation_turns where id=p_turn_id for update;
 if t.status='committed' then return jsonb_build_object('kind','committed','result',t.result); end if;
 if t.status<>'reserved' or t.expected_journey_version is distinct from p_expected_journey_version or t.expected_state_version is distinct from p_expected_state_version or j.version is distinct from t.expected_journey_version or s.state_version is distinct from t.expected_state_version or s.status<>'active' then
  perform private.close_simulation_turn(t.id);
  return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
 end if;
 if exists(select 1 from public.ai_generation_attempts where related_turn_id=t.id and state in ('active','uncertain')) then return jsonb_build_object('kind','rejected','code','ai-usage-pending'); end if;
 if jsonb_typeof(p_evaluation) is distinct from 'object' or nullif(p_evaluation->>'leadReplyText','') is null or jsonb_typeof(p_pedagogy_state) is distinct from 'object' then raise exception 'Invalid result'; end if;
 if p_terminal_outcome is null or p_terminal_outcome not in ('active','won','lost') then raise exception 'Invalid terminal outcome'; end if;
 terminal=case p_terminal_outcome when 'lost' then 'game_over' when 'won' then 'completed' else 'active' end;
 -- Remove the pedagogical mutex inside this transaction before updating journey.
 update public.simulation_turns set status='failed' where id=t.id;
 update public.user_journey set current_level=(p_journey->>'currentLevel')::integer,phase=(p_journey->>'phase')::public.game_phase,
 boss_fights_unlocked=p_journey->'bossFightsUnlocked',recovery_wins_needed=(p_journey->>'recoveryWinsNeeded')::integer,
 consecutive_simulation_wins=(p_journey->>'consecutiveSimulationWins')::integer,completed_levels=p_journey->'completedLevels'
 where user_id=p_user_id and tenant_id=p_tenant_id and version=p_expected_journey_version;
 if not found then raise exception 'state-conflict'; end if;
 -- A turn only ends the attempt as lost on severe prompt injection; time expiry is server-side.
 update public.simulation_sessions set status=terminal,termination_reason=case when p_terminal_outcome='lost' then 'prompt_injection' end,state_version=state_version+1,
 clock_paused=(terminal<>'active'),clock_started_at=now(),completed_at=case when terminal='active' then null else now() end where id=s.id;
 update private.simulation_session_context set pedagogy_state=p_pedagogy_state where session_id=s.id;
 -- A provisional result is never visible outside this atomic transaction.
 update public.simulation_turns set status='committed',response=p_evaluation->>'leadReplyText',evaluation=p_evaluation,
 rule_version=p_pedagogy_state->>'ruleVersion',committed_at=now(),result='{}' where id=t.id;
 final_result=jsonb_build_object('requestId',t.request_id,'attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id),
 'journey',private.simulation_journey_view(p_user_id,p_tenant_id),'evaluation',p_evaluation);
 update public.simulation_turns set result=final_result where id=t.id;
 insert into public.telemetry_xapi(tenant_id,user_id,session_id,xapi_statement)
 select p_tenant_id,p_user_id,s.id,value from jsonb_array_elements(p_telemetry);
 return jsonb_build_object('kind','committed','result',final_result);
end;
$$;

-- One statement snapshot; no source is truncated by REST max_rows.
-- Only the server-side authenticated actor adapter can invoke this RPC.
create or replace function public.tenant_analytics_snapshot(
  p_tenant_id uuid, p_user_id uuid, p_from timestamptz default null, p_to_exclusive timestamptz default null
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if not exists (select 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role='admin') then
    raise exception 'Invalid analytics request';
  end if;
  if (p_from is not null and not isfinite(p_from)) or (p_to_exclusive is not null and not isfinite(p_to_exclusive)) then
    raise exception 'Invalid analytics range';
  end if;
  if p_from >= coalesce(p_to_exclusive, ((now() at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'Invalid analytics range';
  end if;
  with
  bounds as (
    select coalesce(p_to_exclusive, ((now() at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo') until
  ),
  history as (
    select min(at) at from (
      select started_at at from public.simulation_sessions where tenant_id=p_tenant_id
      union all select created_at from public.telemetry_xapi where tenant_id=p_tenant_id
      union all select created_at from public.ai_usage where tenant_id=p_tenant_id and provider<>'accounting-marker'
    ) h where at < (select until from bounds)
  ),
  period as (
    select coalesce(p_from, ((coalesce(history.at, bounds.until - interval '1 microsecond') at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo') since, bounds.until
    from bounds cross join history
  ),
  sessions as materialized (
    select s.* from public.simulation_sessions s cross join period p
    where s.tenant_id=p_tenant_id and s.completed_at>=p.since and s.completed_at<p.until
      and s.status in ('completed','game_over') and s.phase in ('simulation','boss')
  ),
  usage as materialized (
    select u.*, coalesce(u.related_session_id,u.session_id) arena_session from public.ai_usage u cross join period p
    where u.tenant_id=p_tenant_id and u.created_at>=p.since and u.created_at<p.until and u.provider<>'accounting-marker'
  ),
  usage_totals as (
    select coalesce(sum(prompt_tokens::bigint+completion_tokens),0) tokens,
      percentile_disc(0.95) within group(order by ttfb_ms) ttfb,
      count(*) attempts, count(*) filter(where estimated_cost_usd is null) unknown_cost
    from usage
  ),
  costs_by_session as (
    select arena_session, sum(estimated_cost_usd) cost, bool_or(estimated_cost_usd is null) unknown
    from usage where arena_session is not null group by arena_session
  ),
  costs as (
    select case when bool_or(unknown) then null else round(avg(cost),4) end average from costs_by_session
  ),
  telemetry as materialized (
    select t.*, t.xapi_statement #> '{result,extensions}' ext from public.telemetry_xapi t cross join period p
    where t.tenant_id=p_tenant_id and t.created_at>=p.since and t.created_at<p.until
  ),
  -- A version label alone is not evidence: require the real committed turn and owning v2 session.
  assessed as materialized (
    select distinct on (t.session_id,t.ext->>'turnId') t.session_id,t.user_id,t.ext,s.status session_status,turn.ordinal
    from telemetry t
    join public.simulation_sessions s on s.id=t.session_id and s.tenant_id=t.tenant_id and s.user_id=t.user_id and s.schema_version=2
    join public.simulation_turns turn on turn.id::text=t.ext->>'turnId' and turn.session_id=s.id and turn.status='committed' and turn.rule_version='pedagogy-v2'
    where t.xapi_statement #>> '{verb,id}'='evaluated-turn'
      and t.ext->>'ruleVersion'='pedagogy-v2'
      and t.ext->>'sessionId'=t.session_id::text
      and t.ext->>'levelId'=s.level_id::text
      and t.ext->>'terminalOutcome' in ('active','won','lost')
      and jsonb_typeof(t.ext->'applicableCriteria')='array'
      and jsonb_typeof(t.ext->'failureCodes')='array'
      and jsonb_typeof(t.xapi_statement #> '{result,success}')='boolean'
    order by t.session_id,t.ext->>'turnId',t.created_at,t.id
  ),
  -- A lost attempt ends by time or prompt injection, so its unmet criteria are those still missing in its last turn.
  assessed_turns as (
    select a.*, a.session_status='game_over' and a.ordinal=max(a.ordinal) over (partition by a.session_id) last_lost_turn
    from assessed a
  ),
  criterion_events as (
    select a.session_id,a.ext,a.last_lost_turn,c.code from assessed_turns a
    cross join lateral jsonb_array_elements_text(a.ext->'applicableCriteria') c(code)
    where c.code ~ '^n[1-5][.][a-z-]+$' and split_part(c.code,'.',1)='n'||(a.ext->>'levelId')
    union all select a.session_id,a.ext,a.last_lost_turn,v.code from assessed_turns a
    cross join (values ('automatic-discount'),('confrontation')) v(code)
  ),
  gap_counts as (
    select code,count(distinct session_id) denominator,
      count(distinct session_id) filter(where
        ext->'failureCodes' ? ('violated:' || case when code='n1.fit-decision' then 'fit-decision' else code end)
        or (last_lost_turn and ext->'failureCodes' ? ('missing:'||code))
      ) numerator from criterion_events group by code
  ),
  gaps as (
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'numerator',numerator,'denominator',denominator,'value',round(numerator*100.0/denominator)) order by code),'[]'::jsonb) items from gap_counts
  ),
  progress as (
    select level,
      count(*) filter(where j.completed_levels @> to_jsonb(array[level])) completed,
      count(*) filter(where j.current_level=level and not(j.completed_levels @> to_jsonb(array[level]))) in_progress
    from generate_series(0,5) level left join public.user_journey j on j.tenant_id=p_tenant_id group by level
  ),
  progress_json as (
    select jsonb_agg(jsonb_build_object('level','N'||level,'completed',completed,'inProgress',in_progress) order by level) items from progress
  ),
  session_totals as (
    select count(*) filter(where phase='boss') bosses,
      count(*) filter(where phase='boss' and status='completed') boss_wins,
      count(*) filter(where schema_version=1) legacy,
      count(*) filter(where schema_version=2) v2 from sessions
  ),
  -- Effort to complete counts only won V2 attempts, whose turns and active clock are authoritative.
  completion_totals as (
    select round(avg(turns.total),1) messages, round(avg(s.active_elapsed_ms)) active_ms
    from sessions s cross join lateral (
      select count(*) total from public.simulation_turns t where t.session_id=s.id and t.status='committed'
    ) turns
    where s.status='completed' and s.schema_version=2
  ),
  active_users as (
    select distinct u.id from public.users u join (
      select user_id from assessed
      union select user_id from telemetry where xapi_statement #>> '{verb,id}' in ('answered-flashcard','completed-level-zero')
      union select user_id from sessions where schema_version=1
    ) activity on activity.user_id=u.id where u.tenant_id=p_tenant_id and u.role='sdr'
  )
  select jsonb_build_object(
    'activeSdrs',(select count(*) from active_users),
    'averageMessagesToComplete',ct.messages,'averageActiveMsToComplete',ct.active_ms,
    'bossWinRate',case when s.bosses>0 then round(s.boss_wins*100.0/s.bosses) else null end,
    'aiTokensUsed',u.tokens,'averageCostPerSession',c.average,'ttfbP95Ms',u.ttfb,
    'gaps',g.items,'progressByLevel',pr.items,
    'progressBasis','current-journey-at-snapshot',
    'range',jsonb_build_object('fromDate',(p.since at time zone 'America/Sao_Paulo')::date,'toDateInclusive',((p.until-interval '1 microsecond') at time zone 'America/Sao_Paulo')::date),
    'coverage',jsonb_build_object('legacySessions',s.legacy,'v2Sessions',s.v2,'assessedV2Sessions',(select count(distinct session_id) from assessed)),
    'denominators',jsonb_build_object('bossAttempts',s.bosses,'usageAttempts',u.attempts,'unknownCostAttempts',u.unknown_cost)
  ) into result from period p cross join session_totals s cross join completion_totals ct cross join usage_totals u cross join costs c cross join gaps g cross join progress_json pr;
  return result;
end;
$$;

create or replace function public.create_academic_export_snapshot(
  p_tenant_id uuid, p_user_id uuid, p_from timestamptz default null,
  p_to_exclusive timestamptz default null, p_ttl_seconds integer default 3600
) returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare result jsonb; export_id uuid := gen_random_uuid();
begin
  if not exists (select 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role='admin') then
    raise exception 'Invalid academic export';
  end if;
  if p_ttl_seconds is null or p_ttl_seconds not between 1 and 3600
    or (p_from is not null and not isfinite(p_from))
    or (p_to_exclusive is not null and not isfinite(p_to_exclusive))
    or p_from >= p_to_exclusive then raise exception 'Invalid academic export'; end if;
  perform private.cleanup_academic_exports();
  -- No transcript, turn message/response, CRM free text or credentials are selected.
  -- All four sources, row ordinals and totals share this single statement's MVCC snapshot.
  with sources as materialized (
    select 'telemetry'::text source, t.created_at at, t.id::text source_id,
      jsonb_build_object('id',t.id,'tenant_id',t.tenant_id,'user_id',t.user_id,
        'session_id',t.session_id,'xapi_statement',private.academic_xapi_projection(t.xapi_statement,t.tenant_id,t.user_id,t.session_id),'created_at',t.created_at) data
    from public.telemetry_xapi t where t.tenant_id=p_tenant_id
      and (p_from is null or t.created_at>=p_from) and (p_to_exclusive is null or t.created_at<p_to_exclusive)
    union all
    select 'aiUsage',u.created_at,u.id::text,
      jsonb_build_object('id',u.id,'session_id',u.session_id,'related_session_id',u.related_session_id,
        'provider',u.provider,'model',u.model,'prompt_tokens',u.prompt_tokens,'completion_tokens',u.completion_tokens,
        'estimated_cost_usd',u.estimated_cost_usd,'ttfb_ms',u.ttfb_ms,'created_at',u.created_at,
        'evidence_version',case when u.related_session_id is not null then 'session-link-v2' else 'legacy-or-standalone' end)
    from public.ai_usage u where u.tenant_id=p_tenant_id and u.provider<>'accounting-marker'
      and (p_from is null or u.created_at>=p_from) and (p_to_exclusive is null or u.created_at<p_to_exclusive)
    union all
    select 'sessions',s.started_at,s.id::text,
      jsonb_build_object('id',s.id,'user_id',s.user_id,'level_id',s.level_id,'phase',s.phase,'status',s.status,
        'schema_version',s.schema_version,'active_elapsed_ms',s.active_elapsed_ms,'attempt_seed',s.attempt_seed,
        'persona_context',jsonb_build_object('attemptSeed',s.persona_context->'attemptSeed',
          'persona',jsonb_build_object('name',lead.persona->'name','mood',lead.persona->'mood','disc',lead.persona->'disc'),
          'bossContext',jsonb_build_object('title',s.persona_context#>'{bossContext,title}')),
        'completed_at',s.completed_at,'started_at',s.started_at)
    from public.simulation_sessions s
    -- V2 attempts freeze the lead in the private context; V1 rows kept it on the session.
    left join private.simulation_session_context c on c.session_id=s.id
    cross join lateral (select coalesce(c.scenario_snapshot#>'{persona,persona}',s.persona_context->'persona') persona) lead
    where s.tenant_id=p_tenant_id
      and (p_from is null or s.started_at>=p_from) and (p_to_exclusive is null or s.started_at<p_to_exclusive)
    union all
    select 'journeys',null::timestamptz,j.user_id::text,
      jsonb_build_object('user_id',j.user_id,'current_level',j.current_level,'completed_levels',j.completed_levels)
    from public.user_journey j where j.tenant_id=p_tenant_id
  ), totals as (
    select jsonb_build_object('rows',count(*),'telemetry',count(*) filter(where source='telemetry'),
      'aiUsage',count(*) filter(where source='aiUsage'),'sessions',count(*) filter(where source='sessions'),
      'journeys',count(*) filter(where source='journeys'),
      'tokens',coalesce(sum((data->>'prompt_tokens')::bigint+(data->>'completion_tokens')::bigint) filter(where source='aiUsage'),0)) value
    from sources
  ), snapshot as (
    insert into private.academic_export_snapshots(id,tenant_id,owner_id,snapshot_at,expires_at,range_from,range_to_exclusive,totals)
    select export_id,p_tenant_id,p_user_id,statement_timestamp(),statement_timestamp()+make_interval(secs=>p_ttl_seconds),p_from,p_to_exclusive,value from totals
    returning *
  ), stored as (
    insert into private.academic_export_rows(export_id,ordinal,source,data)
    select snapshot.id,row_number() over(order by sources.source,sources.at nulls first,sources.source_id),sources.source,sources.data
    from sources cross join snapshot returning ordinal
  )
  select jsonb_build_object('exportId',snapshot.id,'snapshotAt',snapshot.snapshot_at,'schemaVersion',snapshot.schema_version,'totals',snapshot.totals)
    into result from snapshot cross join (select count(*) from stored) stored_count;
  return result;
end;
$$;

create or replace function private.academic_xapi_projection(p_statement jsonb,p_tenant_id uuid,p_user_id uuid,p_session_id uuid) returns jsonb
language sql immutable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'actor',jsonb_build_object('id',p_user_id),
    'verb',private.academic_xapi_fields(p_statement->'verb','{"id":"string"}'),
    'object',private.academic_xapi_fields(p_statement->'object','{"id":"string"}'),
    'context',jsonb_build_object('extensions',private.academic_xapi_fields(p_statement#>'{context,extensions}',
      '{"levelId":"number","phase":"string","schemaVersion":"string"}') ||
      jsonb_build_object('tenantId',p_tenant_id,'userId',p_user_id,'sessionId',p_session_id)),
    'result',private.academic_xapi_fields(p_statement->'result','{"success":"boolean"}') || jsonb_build_object(
      'score',private.academic_xapi_fields(p_statement#>'{result,score}','{"scaled":"number","raw":"number"}'),
      'extensions',private.academic_xapi_fields(p_statement#>'{result,extensions}',
        '{"technique":"string","ruleVersion":"string","evidenceVersion":"string","terminalOutcome":"string",
          "turnId":"string","sourceTurnId":"string","field":"string","attemptSeed":"string","persona":"string",
          "personaMood":"string","personaDisc":"string","bossTitle":"string","methodology":"string","flashcardId":"string",
          "aiFallbackReason":"string","applicableCriteria":"strings","failureCodes":"strings","evidenceIds":"strings","aiFailureModels":"strings",
          "levelId":"number","messageCount":"number","activeElapsedMs":"number","promptTokens":"number","completionTokens":"number",
          "totalTokens":"number","estimatedCostUsd":"number","ttfbMs":"number","modelLatencyMs":"number","crmVersion":"number",
          "valueLength":"number","flashcardsReviewed":"number","matchScore":"number","matchTotal":"number",
          "required":"boolean","completed":"boolean","rawValueStoredInTelemetry":"boolean","crmPracticed":"boolean","assessmentAiUsed":"boolean"}') ||
        jsonb_build_object('sessionId',p_session_id))
  ) || private.academic_xapi_fields(p_statement,'{"timestamp":"string"}');
$$;

-- Lead frozen in the seller's latest other attempt on the same level, so the
-- next draw can avoid repeating its first name and DiSC profile.
create function public.get_previous_simulation_lead(
  p_tenant_id uuid,
  p_user_id uuid,
  p_level_id integer,
  p_session_id uuid
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  previous_lead jsonb;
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

  select jsonb_build_object(
    'name', c.scenario_snapshot #>> '{persona,persona,name}',
    'disc', c.scenario_snapshot #>> '{persona,persona,disc}'
  ) into previous_lead
  from public.simulation_sessions s
  join private.simulation_session_context c on c.session_id = s.id
  where s.tenant_id = p_tenant_id
    and s.user_id = p_user_id
    and s.level_id = p_level_id
    and s.id is distinct from p_session_id
    and jsonb_typeof(c.scenario_snapshot #> '{persona,persona}') = 'object'
  order by s.started_at desc, s.id desc
  limit 1;

  return previous_lead;
end;
$$;

revoke all on function private.boss_time_limit_ms() from public, anon, authenticated;
grant execute on function private.boss_time_limit_ms() to service_role;
revoke all on function public.get_previous_simulation_lead(uuid, uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.get_previous_simulation_lead(uuid, uuid, integer, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
