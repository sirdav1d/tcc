-- Level 3 (negotiation) joins the lead opening, like levels 1 and 2. The attempt view shows the
-- negotiation progress and, once the attempt ends, the case; the level 3 attempts still running end as abandoned.
-- Level 2 keeps its view, its turns and its material; the material now has one text per level.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Section 1: the negotiation progress the browser may see. The case never leaves the server while the
-- attempt is active; the reason, the answer and the sign appear only in the finished result.
create or replace function private.level_three_negotiation_view(
  p_phase text,
  p_status text,
  p_pedagogy jsonb
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with progress as (
  select case when jsonb_typeof(p_pedagogy -> 'negotiation') = 'object' then p_pedagogy -> 'negotiation' else '{}'::jsonb end as p,
    p_pedagogy #> '{scenario,negotiation}' as n
), conditions as (
  select c.item ->> 'id' as id, c.item ->> 'text' as text, c.position
  from progress
  cross join lateral jsonb_array_elements(case when jsonb_typeof(progress.n -> 'conditions') = 'array'
    then progress.n -> 'conditions' else '[]'::jsonb end) with ordinality as c(item, position)
), stages as (
  -- jsonb_typeof of a missing key is null, so each stage is coerced to a boolean.
  select coalesce(jsonb_typeof(progress.p -> 'acknowledged') = 'object', false) as acknowledged,
    coalesce(jsonb_typeof(progress.p #> '{told,reason}') = 'object', false) as reason,
    coalesce(jsonb_typeof(progress.p -> 'convinced') = 'object', false) as answer
  from progress
)
select jsonb_build_object(
  'offer', jsonb_build_object('product', progress.n #>> '{offer,product}', 'price', progress.n #> '{offer,price}'),
  'conditions', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'text', k.text) order by k.position) from conditions k), '[]'::jsonb),
  'fictional', progress.n -> 'fictional',
  'stages', jsonb_build_array(
    jsonb_build_object('id', 'acknowledge', 'done', stages.acknowledged),
    jsonb_build_object('id', 'reason', 'done', stages.reason),
    jsonb_build_object('id', 'answer', 'done', stages.answer)),
  -- The hint is the idea of the current stage, and only while a seller can still act on it in a simulation.
  'hint', case when p_status = 'active' and p_phase = 'simulation' then
    case when not stages.acknowledged then progress.n #>> '{hints,acknowledge}'
      when not stages.reason then progress.n #>> '{hints,reason}' end
  end,
  'notice', case when jsonb_typeof(progress.p -> 'notice') = 'string' then progress.p ->> 'notice' end,
  'result', case when p_status <> 'active' then jsonb_build_object(
    'objection', progress.n ->> 'objection',
    'literal', progress.n -> 'literal',
    'reason', progress.n ->> 'reason',
    'answer', coalesce((select k.text from conditions k where k.id = progress.n ->> 'answerId' limit 1), ''),
    'quotes', jsonb_build_object(
      'acknowledge', progress.p #>> '{acknowledged,quote}',
      'reason', progress.p #>> '{told,reason,quote}',
      'answer', progress.p #>> '{convinced,quote}'),
    'mistakes', coalesce((
      select jsonb_agg(jsonb_build_object('kind', m.item ->> 'kind', 'quote', m.item ->> 'quote') order by m.position)
      from jsonb_array_elements(case when jsonb_typeof(progress.p -> 'mistakes') = 'array'
        then progress.p -> 'mistakes' else '[]'::jsonb end) with ordinality as m(item, position)
    ), '[]'::jsonb)
  ) end
)
from progress, stages;
$$;

revoke all on function private.level_three_negotiation_view(text, text, jsonb) from public, anon, authenticated;
grant execute on function private.level_three_negotiation_view(text, text, jsonb) to service_role;

-- Section 2: the attempt view. A level 3 attempt with a stored case gets the negotiation key; the other keys are unchanged.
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
    c.pedagogy_state #> '{scenario,icp}' as icp,
    c.scenario_snapshot -> 'opening' as opening,
    c.pedagogy_state as pedagogy,
    p.level_id = 2 and not coalesce(jsonb_typeof(c.pedagogy_state #> '{scenario,diagnosis}') = 'object', false) as free_two
  from projected p
  left join private.simulation_session_context c on c.session_id = p.id
), answers as (
  select distinct on (d.item ->> 'factId') d.item ->> 'factId' as fact_id, d.item ->> 'quote' as quote
  from public.simulation_turns t
  cross join lateral jsonb_array_elements(case when jsonb_typeof(t.evaluation -> 'disclosures') = 'array'
    then t.evaluation -> 'disclosures' else '[]'::jsonb end) as d(item)
  where t.session_id = p_id and t.user_id = p_user and t.tenant_id = p_tenant and t.status = 'committed'
  order by d.item ->> 'factId', t.ordinal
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
  'checklist', case when s.level_id not in (1, 2) or s.free_two then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', item.id, 'label', item.label,
      'state', case
        when not seen.observed then 'pending'
        when s.level_id = 2 then 'answered'
        when s.phase = 'boss' and s.status = 'active' then 'answered'
        when s.icp->>'failing' = item.ref then 'verified-blocking'
        else 'verified-ok' end,
      'answer', case when seen.observed then a.quote end)
      order by item.position)
    from (
      select 1 as position, 'segment' as id, 'Segmento' as label, 'customer-segment' as fact_id, 'segment' as ref
      where s.level_id = 1 and jsonb_typeof(s.icp) = 'object'
      union all
      select 2, 'size', 'Porte mínimo', 'sales-team-size', 'size'
      where s.level_id = 1 and jsonb_typeof(s.icp #> '{criteria,size}') = 'object'
      union all
      select 2 + flags.ordinality::integer, 'red-flag:' || (flags.ordinality - 1)::text, flags.flag,
        'red-flag:' || (flags.ordinality - 1)::text, 'redFlag:' || (flags.ordinality - 1)::text
      from jsonb_array_elements_text(coalesce(s.icp #> '{criteria,redFlags}','[]'::jsonb)) with ordinality as flags(flag, ordinality)
      where s.level_id = 1
      union all
      select 1, 'cause', 'Causa', 'pain-cause', 'cause'
      where s.level_id = 2
      union all
      select 2, 'consequence', 'Consequência', 'pain-consequence', 'consequence'
      where s.level_id = 2
      union all
      select 3, 'impact', 'Prejuízo em número', 'pain-impact', 'impact'
      where s.level_id = 2
      union all
      select 4, 'summary', 'Resumo confirmado', 'pain-summary', 'summary'
      where s.level_id = 2
    ) item
    cross join lateral (select coalesce(s.evidence,'[]'::jsonb)
      @> jsonb_build_array(jsonb_build_object('factIds', jsonb_build_array(item.fact_id))) as observed) seen
    left join answers a on a.fact_id = item.fact_id
  ), '[]'::jsonb) end,
  'observedCriteria', case when s.status = 'active' then '[]'::jsonb else coalesce((
    select jsonb_agg(distinct e ->> 'criterionId' order by e ->> 'criterionId')
    from jsonb_array_elements(
      case when jsonb_typeof(s.evidence) = 'array' then s.evidence else '[]'::jsonb end
    ) e
    where e ->> 'kind' = 'observed' and e ->> 'criterionId' is not null
  ), '[]'::jsonb) end,
  'decisionNotices', case when s.level_id = 1 and s.status <> 'active' then (
    select jsonb_build_object(
      'incomplete', count(*) filter (where t.evaluation #>> '{levelOne,decisionNotice}' = 'incomplete'),
      'mismatch', count(*) filter (where t.evaluation #>> '{levelOne,decisionNotice}' = 'mismatch'))
    from public.simulation_turns t where t.session_id = s.id and t.status = 'committed') end,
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
      where t.session_id = s.id and t.status = 'committed' and t.kind = 'message'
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
      where t.session_id = s.id and t.status = 'committed' and t.kind = 'message'
      union all
      -- The lead's closing line comes right after the reply. A diagnosis is never a message.
      select
        t.ordinal,
        2,
        jsonb_build_object(
          'id', t.id::text || ':closing',
          'role', 'assistant',
          'content', t.evaluation ->> 'closingText'
        )
      from public.simulation_turns t
      where t.session_id = s.id and t.status = 'committed' and t.kind = 'message'
        and nullif(t.evaluation ->> 'closingText', '') is not null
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
) || case when s.level_id = 2 and s.status <> 'active' and not s.free_two then jsonb_build_object(
  -- Legacy level 2 attempts keep their notices; the free conversation has none.
  'diagnosisNotices', (
    select jsonb_build_object(
      'earlyOffer', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:early-offer'),
      'earlySummary', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:early-summary'),
      'incompleteSummary', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:incomplete-summary'),
      'wrongSummary', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:wrong-summary'),
      'confrontation', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:confrontation'))
    from public.simulation_turns t where t.session_id = s.id and t.status = 'committed')
) else '{}'::jsonb end || case when s.free_two then jsonb_build_object(
  'diagnosis', private.level_two_diagnosis_view(s.id, s.phase::text, s.status, s.pedagogy)
) else '{}'::jsonb end
|| case when s.level_id = 3 and jsonb_typeof(s.pedagogy #> '{scenario,negotiation}') = 'object' then jsonb_build_object(
  'negotiation', private.level_three_negotiation_view(s.phase::text, s.status, s.pedagogy)
) else '{}'::jsonb end
from visible s;
$$;

-- Section 3: a new level 1, 2 or 3 attempt waits, with the clock paused, for the lead opening.
create or replace function private.pause_level_one_clock()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.level_id in (1, 2, 3) and new.phase in ('simulation', 'boss') then
    new.clock_paused := true;
  end if;
  return new;
end;
$$;

revoke all on function private.pause_level_one_clock() from public, anon, authenticated;

-- Section 4: the server reads whether the opening is still pending, and its scenario.
create or replace function public.prepare_simulation_opening(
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
  if s.level_id not in (1, 2, 3)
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

revoke all on function public.prepare_simulation_opening(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.prepare_simulation_opening(uuid, uuid, uuid) to service_role;

-- Section 5: the first opening written wins; it freezes the lead and starts the clock.
-- Callers hold locks in the shared user -> session order.
create or replace function public.commit_simulation_opening(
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
  if s.level_id not in (1, 2, 3)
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

revoke all on function public.commit_simulation_opening(uuid, uuid, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.commit_simulation_opening(uuid, uuid, uuid, jsonb, jsonb, jsonb) to service_role;

-- Section 6: the seller's turn is a message or a diagnosis. Level 3 has messages only.
create or replace function public.reserve_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_state_version integer,p_message text,p_model text,p_lease_ms integer,p_kind text default 'message') returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
 j public.user_journey%rowtype;
 s public.simulation_sessions%rowtype;
 progress jsonb;
 submitted integer;
 reserved jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('sdr','admin') for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 if j.current_level not between 1 and 5 or j.phase not in ('simulation','boss') then
  return jsonb_build_object('kind','rejected','code','state-conflict','journeyVersion',j.version);
 end if;
 if p_kind is null or p_kind not in ('message','diagnosis') then raise exception 'Invalid turn'; end if;
 if exists(select 1 from public.simulation_sessions ss left join private.simulation_session_context c on c.session_id=ss.id
  where ss.id=p_session_id and ss.user_id=p_user_id and ss.tenant_id=p_tenant_id and ss.schema_version=2 and ss.level_id in (1,2,3)
  and jsonb_typeof(c.scenario_snapshot->'opening') is distinct from 'object'
  and not exists(select 1 from public.simulation_turns t where t.session_id=ss.id and t.status='committed')) then
  return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(p_session_id,p_user_id,p_tenant_id));
 end if;
 select * into s from public.simulation_sessions
  where id=p_session_id and user_id=p_user_id and tenant_id=p_tenant_id and schema_version=2 for update;
 if found then
  progress := coalesce((select case when jsonb_typeof(c.pedagogy_state -> 'diagnosis') = 'object'
    then c.pedagogy_state -> 'diagnosis' else '{}'::jsonb end
    from private.simulation_session_context c where c.session_id = s.id), '{}'::jsonb);
  submitted := case when jsonb_typeof(progress -> 'submissions') = 'array' then jsonb_array_length(progress -> 'submissions') else 0 end;
  if p_kind = 'diagnosis' then
   -- The submissions per phase follow DIAGNOSIS_SUBMISSIONS in src/constants/pedagogy.ts: 2 in simulation, 1 in the challenge.
   if s.level_id <> 2
    or coalesce(progress ->> 'moment', 'conversation') = 'conversation'
    or submitted >= (case when s.phase = 'boss' then 1 else 2 end) then
    return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
   end if;
   if char_length(p_message) > 600 then raise exception 'Invalid turn'; end if;
  elsif s.level_id = 2 and progress ->> 'moment' = 'closed' then
   return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
  end if;
 end if;
 reserved := private.reserve_simulation_turn(p_tenant_id,p_user_id,p_session_id,p_request_id,p_expected_state_version,p_message,p_model,p_lease_ms);
 if reserved ->> 'kind' = 'reserved' then
  update public.simulation_turns set kind = p_kind where id = (reserved ->> 'turnId')::uuid;
 end if;
 return reserved;
end;
$$;

revoke all on function public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer,text) to service_role;

-- Section 7: the AI opening admission. At levels 2 and 3 a settled call does not block a new one,
-- so an opening that failed to commit can be generated again.
create or replace function public.admit_ai_attempt(
  p_tenant_id uuid,
  p_user_id uuid,
  p_attempt_id uuid,
  p_model text,
  p_activity text,
  p_session_id uuid,
  p_lease_ms integer
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  decision jsonb;
  session_row public.simulation_sessions%rowtype;
  v_scenario_snapshot jsonb;
begin
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id for no key update;
  if not found then raise exception 'Invalid actor'; end if;
  if p_lease_ms is null or p_lease_ms not between 1 and 60000 then raise exception 'Invalid lease'; end if;

  if p_session_id is not null then
    select * into session_row
    from public.simulation_sessions
    where id = p_session_id and user_id = p_user_id and tenant_id = p_tenant_id
    for update;
    if not found then raise exception 'Invalid legacy session'; end if;

    if session_row.schema_version = 1 then
      if exists(select 1 from public.ai_usage where session_id = p_session_id) then
        raise exception 'Session already committed';
      end if;
    elsif session_row.schema_version = 2 then
      select context.scenario_snapshot into v_scenario_snapshot
      from private.simulation_session_context context
      where session_id = p_session_id;
      if not found
        or p_activity <> 'simulation'
        or session_row.level_id not in (1, 2, 3)
        or session_row.status <> 'active'
        or session_row.phase not in ('simulation', 'boss')
        or jsonb_typeof(v_scenario_snapshot) is distinct from 'object'
        or jsonb_typeof(v_scenario_snapshot -> 'opening') = 'object'
        or exists(select 1 from public.simulation_turns where session_id = p_session_id) then
        raise exception 'Invalid simulation session';
      end if;
    else
      raise exception 'Invalid legacy session';
    end if;
  end if;

  decision = private.ai_admission_decision(p_tenant_id, p_user_id, p_attempt_id);
  if not (decision ->> 'admitted')::boolean then return decision; end if;
  if p_session_id is not null and exists(
    select 1 from public.ai_generation_attempts
    where related_session_id = p_session_id and model = p_model and state <> 'cancelled'
      and not (session_row.schema_version = 2 and session_row.level_id in (2, 3) and state = 'settled')
  ) then
    return decision || jsonb_build_object('admitted', false, 'code', 'ai-usage-pending');
  end if;
  insert into public.ai_generation_attempts(id, user_id, tenant_id, related_session_id, model, activity, expires_at)
  values(p_attempt_id, p_user_id, p_tenant_id, p_session_id, p_model, p_activity, now() + p_lease_ms * interval '1 millisecond');
  return decision;
end;
$$;

revoke all on function public.admit_ai_attempt(uuid, uuid, uuid, text, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.admit_ai_attempt(uuid, uuid, uuid, text, text, uuid, integer) to service_role;

-- Section 8: up to three openings of this seller's attempts at the level in play, most recent first, without the current attempt.
create or replace function public.get_recent_lead_openings(p_tenant_id uuid, p_user_id uuid, p_session_id uuid) returns text[]
language plpgsql security invoker set search_path = '' as $$
begin
 perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id and role in ('sdr','admin');
 if not found then raise exception 'Invalid actor'; end if;
 return coalesce((
  select array_agg(recent.opening order by recent.started_at desc, recent.id desc)
  from (
   select s.id, s.started_at, c.scenario_snapshot #>> '{opening,text}' as opening
   from public.simulation_sessions s
   join private.simulation_session_context c on c.session_id = s.id
   where s.user_id = p_user_id and s.tenant_id = p_tenant_id and s.level_id = (select cur.level_id from public.simulation_sessions cur where cur.id = p_session_id and cur.user_id = p_user_id and cur.tenant_id = p_tenant_id) and s.schema_version = 2
     and s.id <> p_session_id and jsonb_typeof(c.scenario_snapshot -> 'opening') = 'object'
   order by s.started_at desc, s.id desc
   limit 3
  ) recent
 ), '{}'::text[]);
end;
$$;

revoke all on function public.get_recent_lead_openings(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_recent_lead_openings(uuid, uuid, uuid) to service_role;

-- Section 9: level 3 attempts still running have no case the seller can continue, so they end as
-- abandoned like the level 2 ones did. Their pending turns fail first, because the journey guard blocks
-- journey updates while a turn of the user is reserved or uncertain. The journey is not changed.
update public.simulation_turns t
set status = 'failed'
from public.simulation_sessions s
where t.session_id = s.id
  and s.level_id = 3
  and s.status = 'active'
  and s.schema_version = 2
  and t.status in ('reserved', 'uncertain');

update public.simulation_sessions
set status = 'abandoned',
    completed_at = now(),
    state_version = state_version + 1,
    active_elapsed_ms = active_elapsed_ms + case
      when clock_paused then 0
      else greatest(
        0,
        floor(extract(epoch from (now() - clock_started_at)) * 1000)
      )::bigint
    end,
    clock_paused = true
where level_id = 3
  and status = 'active'
  and schema_version = 2;

-- Section 10: the company material has one text per level. Level 2 rows keep level 2.
alter table public.level_two_material
  add column level_id integer not null default 2 check (level_id in (2, 3));
alter table public.level_two_material drop constraint level_two_material_pkey;
alter table public.level_two_material add primary key (tenant_id, level_id);

alter table public.ai_generation_attempts drop constraint ai_generation_attempts_activity_check;
alter table public.ai_generation_attempts add constraint ai_generation_attempts_activity_check
  check (activity in ('simulation', 'level-zero-examples', 'tenant-configuration', 'level-two-material', 'level-three-material'));

notify pgrst, 'reload schema';
commit;
