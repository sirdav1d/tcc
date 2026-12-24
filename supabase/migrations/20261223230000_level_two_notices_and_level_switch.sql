-- Level 2 result counts rude messages, and opening another level no longer inherits wins from the previous one.
-- Both functions keep their contract: only the lines about these two points changed.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Section 1: the finished level 2 attempt also counts the rude messages.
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
    c.scenario_snapshot -> 'opening' as opening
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
  'checklist', case when s.level_id not in (1, 2) then '[]'::jsonb else coalesce((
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
) || case when s.level_id = 2 and s.status <> 'active' then jsonb_build_object(
  -- The key only exists in finished level 2 attempts.
  'diagnosisNotices', (
    select jsonb_build_object(
      'earlyOffer', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:early-offer'),
      'earlySummary', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:early-summary'),
      'incompleteSummary', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:incomplete-summary'),
      'wrongSummary', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:wrong-summary'),
      'confrontation', count(*) filter (where (t.evaluation -> 'failureCodes') ? 'violated:confrontation'))
    from public.simulation_turns t where t.session_id = s.id and t.status = 'committed')
) else '{}'::jsonb end
from visible s;
$$;

-- Section 2: a level change starts the new level without wins and without pending recovery.
create or replace function public.transition_journey_v2(p_tenant_id uuid,p_user_id uuid,p_expected_version integer,p_level_id integer,p_phase public.game_phase,p_admin_override boolean default false) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype; actor_role text; allowed boolean=false;
begin
 select role::text into actor_role from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found or actor_role not in ('admin','sdr') then raise exception 'Invalid actor'; end if;
 if p_admin_override is null or p_phase is null or p_level_id is null or p_level_id not between 1 and 5 then raise exception 'Invalid transition'; end if;
 if p_admin_override and actor_role<>'admin' then raise exception 'Invalid transition'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 if j.version is distinct from p_expected_version or not private.lock_journey_sessions(p_user_id,p_tenant_id) then
  return private.journey_mutation_result(p_user_id,p_tenant_id,true);
 end if;
 if p_admin_override then allowed=true;
 elsif p_level_id=j.current_level then
  allowed=case
   when j.phase='briefing' then p_phase='warmup'
   when j.phase='warmup' then p_phase='simulation' and exists(select 1 from private.journey_level_completions where user_id=p_user_id and tenant_id=p_tenant_id and level_id=p_level_id and kind='warmup')
   when j.phase='simulation' then p_phase='boss' and private.journey_boss_eligible(p_user_id,p_tenant_id,p_level_id)
   else false end;
 end if;
 if not allowed then return private.journey_mutation_result(p_user_id,p_tenant_id,true); end if;
 -- A phase change ends the previous active attempt without rewriting its outcome.
 update public.simulation_sessions set status='abandoned',completed_at=now(),state_version=state_version+1,
 active_elapsed_ms=active_elapsed_ms+case when clock_paused then 0 else greatest(0,floor(extract(epoch from(now()-clock_started_at))*1000))::bigint end,clock_paused=true
 where user_id=p_user_id and tenant_id=p_tenant_id and schema_version=2 and status='active';
 update public.user_journey set current_level=p_level_id,phase=p_phase,
 -- Only a manager can jump levels, and the wins belong to the level where they were earned.
 consecutive_simulation_wins=case when p_level_id<>j.current_level then 0 else consecutive_simulation_wins end,
 recovery_wins_needed=case when p_level_id<>j.current_level then 0 else recovery_wins_needed end,
 boss_fights_unlocked=case when p_admin_override and p_phase='boss' then jsonb_set(boss_fights_unlocked,array[p_level_id::text],'true'::jsonb) else boss_fights_unlocked end
 where user_id=p_user_id and tenant_id=p_tenant_id and version=p_expected_version;
 if not found then raise exception 'state-conflict'; end if;
 return private.journey_mutation_result(p_user_id,p_tenant_id,false);
end;
$$;

revoke all on function public.transition_journey_v2(uuid, uuid, integer, integer, public.game_phase, boolean) from public, anon, authenticated;
grant execute on function public.transition_journey_v2(uuid, uuid, integer, integer, public.game_phase, boolean) to service_role;

notify pgrst, 'reload schema';
commit;
