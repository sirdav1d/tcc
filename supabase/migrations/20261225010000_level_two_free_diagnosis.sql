-- Level 2 free conversation: the diagnosis is a turn of its own, the attempt view shows its progress
-- and the lead's closing line, and the level 2 attempts still running end as abandoned.
-- Level 1 keeps its view and its turns; legacy level 2 attempts keep their checklist and notices.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Section 1: a turn is a message from the seller or a written diagnosis.
alter table public.simulation_turns
  add column kind text not null default 'message' check (kind in ('message', 'diagnosis'));

-- Section 2: the diagnosis progress the browser may see. The case itself never leaves the server
-- while the attempt is active; need, reason and the decisive clues appear only in the finished result.
create or replace function private.level_two_diagnosis_view(
  p_session_id uuid,
  p_phase text,
  p_status text,
  p_pedagogy jsonb
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with progress as (
  select case when jsonb_typeof(p_pedagogy -> 'diagnosis') = 'object' then p_pedagogy -> 'diagnosis' else '{}'::jsonb end as d
), told as (
  select coalesce(array_agg(t.value ->> 'clueId'), '{}'::text[]) as ids
  from progress
  cross join lateral jsonb_array_elements(case when jsonb_typeof(progress.d -> 'toldClues') = 'array'
    then progress.d -> 'toldClues' else '[]'::jsonb end) t
), clues as (
  select c.item, c.position, c.item ->> 'id' as id, c.item ->> 'stage' as stage,
    (c.item ->> 'decisive')::boolean as decisive,
    not (c.item ->> 'id' = any(told.ids)) as untold
  from told
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p_pedagogy #> '{scenario,leadCase,clues}') = 'array'
    then p_pedagogy #> '{scenario,leadCase,clues}' else '[]'::jsonb end) with ordinality as c(item, position)
), last_submission as (
  select progress.d -> 'submissions' -> -1 as item
  from progress
  where jsonb_typeof(progress.d -> 'submissions') = 'array' and jsonb_array_length(progress.d -> 'submissions') > 0
)
select jsonb_build_object(
  'moment', case when progress.d ->> 'moment' in ('conversation', 'ready', 'closed') then progress.d ->> 'moment' else 'conversation' end,
  'questions', case when jsonb_typeof(progress.d -> 'questions') = 'number' then (progress.d ->> 'questions')::integer else 0 end,
  -- A stage is done when it has decisive clues and the lead has told all of them.
  'stages', (
    select jsonb_agg(jsonb_build_object('id', st.id, 'done',
      exists(select 1 from clues k where k.stage = st.id and k.decisive)
      and not exists(select 1 from clues k where k.stage = st.id and k.decisive and k.untold)) order by st.rank)
    from (values ('today', 1), ('obstacle', 2), ('goal', 3)) st(id, rank)
  ),
  -- Hints exist only in an active simulation: the clues not told yet, in an order the seller cannot predict.
  'hints', coalesce((
    select jsonb_agg(jsonb_build_object('topic', k.item ->> 'topic', 'question', k.item ->> 'question')
      order by md5(p_session_id::text || k.id))
    from clues k
    -- Only stages that still miss a decisive clue: the other clue of a done stage would waste a question.
    where k.untold and p_status = 'active' and p_phase = 'simulation'
      and exists(select 1 from clues pending where pending.stage = k.stage and pending.decisive and pending.untold)
  ), '[]'::jsonb),
  'submissionsLeft', greatest(0, case when p_phase = 'boss' then 1 else 2 end
    - case when jsonb_typeof(progress.d -> 'submissions') = 'array' then jsonb_array_length(progress.d -> 'submissions') else 0 end),
  'notice', case when jsonb_typeof(progress.d -> 'notice') = 'string' then progress.d ->> 'notice' end,
  'draft', (select ls.item ->> 'text' from last_submission ls),
  'result', case when p_status <> 'active' and jsonb_typeof(p_pedagogy #> '{scenario,leadCase}') = 'object' then jsonb_build_object(
    'need', p_pedagogy #>> '{scenario,leadCase,need}',
    'reason', p_pedagogy #>> '{scenario,leadCase,reason}',
    'diagnosis', coalesce((select ls.item ->> 'text' from last_submission ls), ''),
    'supports', coalesce((
      select jsonb_agg(jsonb_build_object('diagnosisQuote', sup.item ->> 'diagnosisQuote', 'leadQuote', sup.item ->> 'leadQuote'))
      from last_submission ls
      cross join lateral jsonb_array_elements(case when jsonb_typeof(ls.item #> '{review,supports}') = 'array'
        then ls.item #> '{review,supports}' else '[]'::jsonb end) sup(item)
    ), '[]'::jsonb),
    'missed', coalesce((select jsonb_agg(k.item ->> 'fact' order by k.position) from clues k where k.decisive and k.untold), '[]'::jsonb),
    'comment', coalesce((select ls.item ->> 'comment' from last_submission ls), '')
  ) end
)
from progress;
$$;

revoke all on function private.level_two_diagnosis_view(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function private.level_two_diagnosis_view(uuid, text, text, jsonb) to service_role;

-- Section 3: the attempt view. Level 2 of the free conversation gets the diagnosis key, an empty checklist
-- and no diagnosis notices; the lead's closing line is a message; diagnosis turns stay out of the messages.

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
from visible s;
$$;

-- Section 4: the seller's turn is a message or a diagnosis. The server refuses a diagnosis before the
-- first conversation ends or when no submission is left, a message after the tenth question, and a
-- diagnosis longer than 600 characters. The turn kind is stored on the reserved turn.
-- The journey and the session are locked in the order the reservation already uses.
drop function public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer);

create function public.reserve_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_state_version integer,p_message text,p_model text,p_lease_ms integer,p_kind text default 'message') returns jsonb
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
  where ss.id=p_session_id and ss.user_id=p_user_id and ss.tenant_id=p_tenant_id and ss.schema_version=2 and ss.level_id in (1,2)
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

-- Section 5: up to three openings of this seller's level 2 attempts, most recent first, without the current attempt.
-- The server gives them to the lead generator so that a new case does not repeat them.
create function public.get_recent_lead_openings(p_tenant_id uuid, p_user_id uuid, p_session_id uuid) returns text[]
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
   where s.user_id = p_user_id and s.tenant_id = p_tenant_id and s.level_id = 2 and s.schema_version = 2
     and s.id <> p_session_id and jsonb_typeof(c.scenario_snapshot -> 'opening') = 'object'
   order by s.started_at desc, s.id desc
   limit 3
  ) recent
 ), '{}'::text[]);
end;
$$;

revoke all on function public.get_recent_lead_openings(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_recent_lead_openings(uuid, uuid, uuid) to service_role;

-- Section 6: level 2 attempts still running have no case stored in the free flow and cannot continue.
-- Their pending turns fail as the existing close path does, because the journey guard blocks every
-- journey update while any turn of the user is reserved or uncertain. They end as abandoned with the
-- fields a restart writes; the journey is not changed.
update public.simulation_turns t
set status = 'failed'
from public.simulation_sessions s
where t.session_id = s.id
  and s.level_id = 2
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
where level_id = 2
  and status = 'active'
  and schema_version = 2;

-- Section 7: commit_simulation_turn, redefined only so that a refused diagnosis is not recorded as manipulation.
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
 -- A turn ends the attempt as lost on severe prompt injection or on a refused diagnosis; time expiry is server-side.
 update public.simulation_sessions set status=terminal,termination_reason=case when p_terminal_outcome='lost' and coalesce((p_evaluation->>'promptInjectionDetected')::boolean,false) then 'prompt_injection' end,state_version=state_version+1,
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

notify pgrst, 'reload schema';
commit;
