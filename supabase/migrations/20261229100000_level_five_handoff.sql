-- Level 5 is the level 4 sale plus the handoff: the seller keeps the CRM, writes a report and books the closer.
-- The lead opens it, like the other levels. While it runs the seller gets no help: no checklist, stages or ideas.
-- The level 5 attempts still running end as abandoned; levels 1 to 4 and the older level 5 attempts keep their view.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Section 1: the handoff the browser may see. Which times fit is never told; what the seller got wrong appears only in the result.
create function private.handoff_view(p_phase text, p_status text, p_pedagogy jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
with progress as (
  select
    coalesce(p_pedagogy #>> '{sale,moment}', '') = 'handoff' as reached,
    p_status = 'active' and coalesce(p_pedagogy #>> '{sale,gate}', '') = 'schedule' as choosing,
    case when jsonb_typeof(p_pedagogy #> '{handoff,reports}') = 'array' then p_pedagogy #> '{handoff,reports}' else '[]'::jsonb end as reports,
    case when jsonb_typeof(p_pedagogy #> '{handoff,crm}') = 'array' then p_pedagogy #> '{handoff,crm}' else '[]'::jsonb end as crm,
    case when jsonb_typeof(p_pedagogy #> '{handoff,triedSlotIds}') = 'array' then p_pedagogy #> '{handoff,triedSlotIds}' else '[]'::jsonb end as tried,
    p_pedagogy #>> '{handoff,slotId}' as slot_id
), slots as (
  select t.item ->> 'id' as id, t.item ->> 'label' as label, t.position
  from jsonb_array_elements(case when jsonb_typeof(p_pedagogy #> '{scenario,sale,meeting,slots}') = 'array'
    then p_pedagogy #> '{scenario,sale,meeting,slots}' else '[]'::jsonb end) with ordinality as t(item, position)
)
select jsonb_build_object(
  'slots', case when progress.choosing then (select jsonb_agg(jsonb_build_object('id', k.id, 'label', k.label) order by k.position) from slots k) end,
  'handoff', case when progress.reached then jsonb_build_object(
    -- The reports per phase are the ones reserve_simulation_turn accepts: 2 in simulation, 1 in the challenge.
    'reportsLeft', greatest(0, case when p_phase = 'boss' then 1 else 2 end - jsonb_array_length(progress.reports)),
    'notice', case when progress.reports -> -1 -> 'approved' = 'false'::jsonb then progress.reports -> -1 ->> 'notice' end,
    'result', case when p_status <> 'active' then jsonb_build_object(
      'crm', coalesce((select jsonb_agg(jsonb_build_object('field', f.item ->> 'field', 'verdict', f.item ->> 'verdict') order by f.position)
        from jsonb_array_elements(progress.crm) with ordinality as f(item, position)), '[]'::jsonb),
      'report', progress.reports -> -1 ->> 'text',
      'wrongTimes', jsonb_array_length(progress.tried),
      'meeting', (select k.label from slots k where k.id = progress.slot_id limit 1)
    ) end
  ) end
)
from progress;
$$;

revoke all on function private.handoff_view(text, text, jsonb) from public, anon, authenticated;
grant execute on function private.handoff_view(text, text, jsonb) to service_role;

-- Section 2: the attempt view. A level 5 attempt with a stored sale is shown as the level 4 one, plus the handoff;
-- while it runs, without the checklist, the diagnosis and the stages. The other attempts are unchanged.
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
    p.level_id = 2 and not coalesce(jsonb_typeof(c.pedagogy_state #> '{scenario,diagnosis}') = 'object', false) as free_two,
    k.sale,
    p.level_id = 1 or k.sale is not null as has_profile,
    p.level_id = 5 and p.status = 'active' as unaided
  from projected p
  left join private.simulation_session_context c on c.session_id = p.id
  cross join lateral (select case when p.level_id in (4, 5) and jsonb_typeof(c.pedagogy_state #> '{scenario,sale}') = 'object'
    then private.sale_view(p.status, c.pedagogy_state)
      || case when p.level_id = 5 then private.handoff_view(p.phase::text, p.status, c.pedagogy_state) else '{}'::jsonb end
    end as sale) k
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
  'bossTimeLimitMs', private.boss_time_limit_ms(s.level_id),
  'terminationReason', s.termination_reason,
  -- The DiSC profile and the assessment stay server-side until the attempt ends.
  'lead', case when jsonb_typeof(s.lead) = 'object' then jsonb_build_object(
    'name', s.lead ->> 'name',
    'role', case when s.status = 'active' and s.has_profile then null else s.lead ->> 'role' end,
    'disc', case when s.status = 'active' then null else s.lead ->> 'disc' end
  ) end,
  'checklist', case when s.free_two or s.unaided or not (s.has_profile or s.level_id = 2) then '[]'::jsonb else coalesce((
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
      where s.has_profile and jsonb_typeof(s.icp) = 'object'
      union all
      select 2, 'size', 'Porte mínimo', 'sales-team-size', 'size'
      where s.has_profile and jsonb_typeof(s.icp #> '{criteria,size}') = 'object'
      union all
      select 2 + flags.ordinality::integer, 'red-flag:' || (flags.ordinality - 1)::text, flags.flag,
        'red-flag:' || (flags.ordinality - 1)::text, 'redFlag:' || (flags.ordinality - 1)::text
      from jsonb_array_elements_text(coalesce(s.icp #> '{criteria,redFlags}','[]'::jsonb)) with ordinality as flags(flag, ordinality)
      where s.has_profile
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
  'decisionNotices', case when s.has_profile and s.status <> 'active' then (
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
      -- The lead's closing line comes right after the reply. A diagnosis is never a message, but at level 5 the
      -- lead answers an approved report with a closing line.
      select
        t.ordinal,
        2,
        jsonb_build_object(
          'id', t.id::text || ':closing',
          'role', 'assistant',
          'content', t.evaluation ->> 'closingText'
        )
      from public.simulation_turns t
      where t.session_id = s.id and t.status = 'committed' and (t.kind = 'message' or (s.level_id = 5 and s.sale is not null))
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
) else '{}'::jsonb end || case when s.free_two or (s.sale ->> 'moment' <> 'profile' and not s.unaided) then jsonb_build_object(
  'diagnosis', private.level_two_diagnosis_view(s.id, s.phase::text, s.status, s.pedagogy)
) else '{}'::jsonb end
|| case when (s.level_id = 3 or s.sale ->> 'moment' in ('offer', 'handoff')) and jsonb_typeof(s.pedagogy #> '{scenario,negotiation}') = 'object' then jsonb_build_object(
  'negotiation', private.level_three_negotiation_view(s.phase::text, s.status, s.pedagogy)
    || case when s.unaided then '{"stages": [], "hint": null}'::jsonb else '{}'::jsonb end
) else '{}'::jsonb end
|| case when s.sale is not null then jsonb_build_object('sale', s.sale) else '{}'::jsonb end
from visible s;
$$;

-- Section 3: every new attempt of levels 1 to 5 waits, with the clock paused, for the lead opening.
create or replace function private.pause_level_one_clock()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.level_id in (1, 2, 3, 4, 5) and new.phase in ('simulation', 'boss') then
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
  if s.level_id not in (1, 2, 3, 4, 5)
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
  if s.level_id not in (1, 2, 3, 4, 5)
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

-- Section 6: the seller's turn waits for the opening. The level 5 report is a turn of kind diagnosis, accepted only
-- while the report is open.
create or replace function public.reserve_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_state_version integer,p_message text,p_model text,p_lease_ms integer,p_kind text default 'message') returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
 j public.user_journey%rowtype;
 s public.simulation_sessions%rowtype;
 v_state jsonb;
 progress jsonb;
 sent jsonb;
 submitted integer;
 may_write boolean;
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
  where ss.id=p_session_id and ss.user_id=p_user_id and ss.tenant_id=p_tenant_id and ss.schema_version=2 and ss.level_id in (1,2,3,4,5)
  and jsonb_typeof(c.scenario_snapshot->'opening') is distinct from 'object'
  and not exists(select 1 from public.simulation_turns t where t.session_id=ss.id and t.status='committed')) then
  return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(p_session_id,p_user_id,p_tenant_id));
 end if;
 select * into s from public.simulation_sessions
  where id=p_session_id and user_id=p_user_id and tenant_id=p_tenant_id and schema_version=2 for update;
 -- Only a new request is checked: a repeated one gets its own answer below, even after it closed the report.
 if found and not exists(select 1 from public.simulation_turns where user_id=p_user_id and tenant_id=p_tenant_id and request_id=p_request_id) then
  select c.pedagogy_state into v_state from private.simulation_session_context c where c.session_id = s.id;
  progress := case when jsonb_typeof(v_state -> 'diagnosis') = 'object' then v_state -> 'diagnosis' else '{}'::jsonb end;
  if p_kind = 'diagnosis' then
   -- The submissions per phase follow DIAGNOSIS_SUBMISSIONS in src/constants/pedagogy.ts: 2 in simulation, 1 in the challenge.
   -- Level 2 counts its diagnoses, and level 5 its reports.
   sent := case s.level_id when 2 then progress -> 'submissions' when 5 then v_state #> '{handoff,reports}' end;
   submitted := case when jsonb_typeof(sent) = 'array' then jsonb_array_length(sent) else 0 end;
   may_write := case s.level_id
    when 2 then coalesce(progress ->> 'moment', 'conversation') <> 'conversation'
    when 5 then coalesce(v_state #>> '{sale,gate}', '') = 'report'
    else false end;
   if not may_write or submitted >= (case when s.phase = 'boss' then 1 else 2 end) then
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

-- Section 7: the AI opening admission. From level 2 on a settled call does not block a new one,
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
        or session_row.level_id not in (1, 2, 3, 4, 5)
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
      and not (session_row.schema_version = 2 and session_row.level_id in (2, 3, 4, 5) and state = 'settled')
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

-- Section 8: scenario snapshot carries the criteria and the conditions; levels 1, 4 and 5 require the criteria.
create or replace function private.attach_icp_criteria_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_icp jsonb;
  v_offer_conditions jsonb;
  v_session public.simulation_sessions%rowtype;
begin
  select * into v_session
  from public.simulation_sessions
  where id = new.session_id;

  select icp_criteria into v_icp
  from public.tenant_config
  where tenant_id = new.tenant_id;

  select offer_conditions into v_offer_conditions
  from public.tenant_config
  where tenant_id = new.tenant_id;

  if v_session.level_id in (1, 4, 5) and v_session.phase in ('simulation', 'boss') and v_icp is null then
    raise exception 'Missing ICP criteria';
  end if;

  if jsonb_typeof(new.scenario_snapshot -> 'tenantConfig') = 'object' then
    new.scenario_snapshot := jsonb_set(
      new.scenario_snapshot,
      '{tenantConfig,icpCriteria}',
      coalesce(v_icp, 'null'::jsonb)
    );
    new.scenario_snapshot := jsonb_set(
      new.scenario_snapshot,
      '{tenantConfig,offerConditions}',
      coalesce(v_offer_conditions, '[]'::jsonb)
    );
  end if;
  return new;
end;
$$;

revoke all on function private.attach_icp_criteria_snapshot() from public, anon, authenticated;

-- Section 9: once the report is approved the CRM is closed, with the answer a finished attempt gives.
create or replace function public.patch_simulation_crm(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_crm_version integer,p_patch jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare s public.simulation_sessions%rowtype; saved private.simulation_attempt_requests%rowtype; payload jsonb; result jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid attempt'; end if;
 if jsonb_typeof(p_patch) is distinct from 'object' or exists(select 1 from jsonb_each(p_patch) e where e.key not in ('company','contactName','authority','pain','budget','timing','nextStep','scheduledAt','notes') or jsonb_typeof(e.value)<>'string' or length(e.value #>> '{}')>5000) then raise exception 'Invalid CRM'; end if;
 payload=jsonb_build_object('operation','crm','sessionId',p_session_id,'version',p_expected_crm_version,'patch',p_patch);
 select * into saved from private.simulation_attempt_requests where tenant_id=p_tenant_id and user_id=p_user_id and request_id=p_request_id;
 if found then
   if saved.payload<>payload then return jsonb_build_object('code','state-conflict'); end if;
   return saved.result;
 end if;
 select * into s from public.simulation_sessions where id=p_session_id and user_id=p_user_id and tenant_id=p_tenant_id and schema_version=2 for update;
 if not found then raise exception 'Invalid attempt'; end if;
 if s.status<>'active' or s.crm_version is distinct from p_expected_crm_version
  or exists(select 1 from private.simulation_session_context c where c.session_id=s.id and c.pedagogy_state #>> '{sale,gate}'='schedule') then return jsonb_build_object('code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id)); end if;
 update public.simulation_sessions set crm_state=crm_state||p_patch,crm_version=crm_version+1 where id=s.id;
 result=jsonb_build_object('attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
 insert into private.simulation_attempt_requests values(p_tenant_id,p_user_id,p_request_id,payload,result);
 return result;
end;
$$;

revoke all on function public.patch_simulation_crm(uuid, uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.patch_simulation_crm(uuid, uuid, uuid, uuid, integer, jsonb) to service_role;

-- Section 10: level 5 attempts still running have no case the seller can continue, so they end as
-- abandoned like the level 4 ones did. Their pending turns fail first, because the journey guard blocks
-- journey updates while a turn of the user is reserved or uncertain. The journey is not changed.
update public.simulation_turns t
set status = 'failed'
from public.simulation_sessions s
where t.session_id = s.id
  and s.level_id = 5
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
where level_id = 5
  and status = 'active'
  and schema_version = 2;

notify pgrst, 'reload schema';
commit;
