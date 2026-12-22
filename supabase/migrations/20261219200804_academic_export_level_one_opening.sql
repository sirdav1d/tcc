-- Link the N1 opening generation to the active v2 session without broadening
-- session-scoped admission for later turns or other simulation levels.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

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
        or session_row.level_id <> 1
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
  -- The initial lead opening is included; later transcript, turn messages/responses,
  -- CRM free text and credentials remain excluded.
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
        'lead_opening',c.scenario_snapshot#>>'{opening,text}',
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

revoke all on function public.create_academic_export_snapshot(uuid, uuid, timestamptz, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.create_academic_export_snapshot(uuid, uuid, timestamptz, timestamptz, integer) to service_role;

commit;
