-- C02: private immutable staging; source rows are captured by one INSERT/CTE snapshot.
-- Typed allowlist excludes arbitrary free text/objects before staging is written.
create function private.academic_xapi_fields(p_value jsonb,p_fields jsonb) returns jsonb
language sql immutable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(item.key,item.value),'{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p_value)='object' then p_value else '{}'::jsonb end) item
  join jsonb_each_text(p_fields) allowed on allowed.key=item.key
  where jsonb_typeof(item.value)='null' or jsonb_typeof(item.value)=allowed.value
    or (allowed.value='strings' and jsonb_typeof(item.value)='array' and not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(item.value)='array' then item.value else '[]'::jsonb end) entry
      where jsonb_typeof(entry)<>'string'
    ));
$$;
create function private.academic_xapi_projection(p_statement jsonb,p_tenant_id uuid,p_user_id uuid,p_session_id uuid) returns jsonb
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
          "personaMood":"string","bossTitle":"string","methodology":"string","flashcardId":"string",
          "aiFallbackReason":"string","applicableCriteria":"strings","failureCodes":"strings","evidenceIds":"strings","aiFailureModels":"strings",
          "levelId":"number","patience":"number","patienceDelta":"number","promptTokens":"number","completionTokens":"number",
          "totalTokens":"number","estimatedCostUsd":"number","ttfbMs":"number","modelLatencyMs":"number","crmVersion":"number",
          "valueLength":"number","flashcardsReviewed":"number","matchScore":"number","matchTotal":"number","initialPatience":"number",
          "required":"boolean","completed":"boolean","rawValueStoredInTelemetry":"boolean","crmPracticed":"boolean","assessmentAiUsed":"boolean"}') ||
        jsonb_build_object('sessionId',p_session_id))
  ) || private.academic_xapi_fields(p_statement,'{"timestamp":"string"}');
$$;
revoke all on function private.academic_xapi_fields(jsonb,jsonb), private.academic_xapi_projection(jsonb,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.academic_xapi_fields(jsonb,jsonb), private.academic_xapi_projection(jsonb,uuid,uuid,uuid) to service_role;

create table private.academic_export_snapshots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  owner_id uuid not null references public.users(id) on delete cascade,
  snapshot_at timestamptz not null,
  expires_at timestamptz not null,
  range_from timestamptz,
  range_to_exclusive timestamptz,
  schema_version text not null default 'academic-v2',
  totals jsonb not null
);
create index academic_export_expiry on private.academic_export_snapshots(expires_at);
create table private.academic_export_rows (
  export_id uuid not null references private.academic_export_snapshots(id) on delete cascade,
  ordinal bigint not null check (ordinal > 0),
  source text not null check (source in ('telemetry','aiUsage','sessions','journeys','tamResponses')),
  data jsonb not null,
  primary key (export_id, ordinal)
);
alter table private.academic_export_snapshots enable row level security;
alter table private.academic_export_rows enable row level security;
revoke all on private.academic_export_snapshots, private.academic_export_rows from public, anon, authenticated;
grant select, insert, delete on private.academic_export_snapshots, private.academic_export_rows to service_role;
-- Row locks used by read/cleanup require UPDATE privilege; no update RPC is exposed.
grant update on private.academic_export_snapshots to service_role;

create function private.cleanup_academic_exports() returns void
language sql volatile security invoker set search_path = '' as $$
  delete from private.academic_export_snapshots where id in (
    select id from private.academic_export_snapshots where expires_at <= clock_timestamp()
    order by expires_at, id limit 10 for update skip locked
  );
$$;
revoke all on function private.cleanup_academic_exports() from public, anon, authenticated;
grant execute on function private.cleanup_academic_exports() to service_role;

create function public.create_academic_export_snapshot(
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
  -- All five sources, row ordinals and totals share this single statement's MVCC snapshot.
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
        'schema_version',s.schema_version,'patience_current',s.patience_current,'attempt_seed',s.attempt_seed,
        'persona_context',jsonb_build_object('attemptSeed',s.persona_context->'attemptSeed',
          'persona',jsonb_build_object('name',s.persona_context#>'{persona,name}','mood',s.persona_context#>'{persona,mood}'),
          'bossContext',jsonb_build_object('title',s.persona_context#>'{bossContext,title}')),
        'completed_at',s.completed_at,'started_at',s.started_at)
    from public.simulation_sessions s where s.tenant_id=p_tenant_id
      and (p_from is null or s.started_at>=p_from) and (p_to_exclusive is null or s.started_at<p_to_exclusive)
    union all
    select 'journeys',null::timestamptz,j.user_id::text,
      jsonb_build_object('user_id',j.user_id,'current_level',j.current_level,'completed_levels',j.completed_levels)
    from public.user_journey j where j.tenant_id=p_tenant_id
    union all
    select 'tamResponses',r.created_at,r.id::text,
      jsonb_build_object('id',r.id,'tenant_id',r.tenant_id,'user_id',r.user_id,'perceived_usefulness',r.perceived_usefulness,
        'perceived_ease_of_use',r.perceived_ease_of_use,'behavioral_intention',r.behavioral_intention,
        'comments',r.comments,'created_at',r.created_at)
    from public.tam_responses r where r.tenant_id=p_tenant_id
      and (p_from is null or r.created_at>=p_from) and (p_to_exclusive is null or r.created_at<p_to_exclusive)
  ), totals as (
    select jsonb_build_object('rows',count(*),'telemetry',count(*) filter(where source='telemetry'),
      'aiUsage',count(*) filter(where source='aiUsage'),'sessions',count(*) filter(where source='sessions'),
      'journeys',count(*) filter(where source='journeys'),'tamResponses',count(*) filter(where source='tamResponses'),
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

create function public.read_academic_export_page(
  p_tenant_id uuid,p_user_id uuid,p_export_id uuid,p_after_ordinal bigint default 0,p_page_size integer default 500
) returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare snapshot record; result jsonb;
begin
  if not exists(select 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role='admin')
    or p_after_ordinal is null or p_after_ordinal<0 or p_page_size is null or p_page_size not between 1 and 500 then
    raise exception 'Invalid academic export';
  end if;
  select * into snapshot from private.academic_export_snapshots
    where id=p_export_id and tenant_id=p_tenant_id and owner_id=p_user_id;
  if not found then raise exception 'Invalid academic export'; end if;
  if snapshot.expires_at<=clock_timestamp() then
    -- Return no data instead of raising: an exception would roll back expiry cleanup.
    perform private.cleanup_academic_exports(); return null;
  end if;
  if p_after_ordinal>(snapshot.totals->>'rows')::bigint then raise exception 'Invalid academic export'; end if;
  perform private.cleanup_academic_exports();
  with page as materialized (
    select ordinal,source,data from private.academic_export_rows where export_id=p_export_id and ordinal>p_after_ordinal
    order by ordinal limit p_page_size
  ) select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('ordinal',ordinal,'source',source,'data',data) order by ordinal),'[]'::jsonb),
    'nextCursor',case when max(ordinal)<(snapshot.totals->>'rows')::bigint then max(ordinal) else null end) into result from page;
  if snapshot.expires_at<=clock_timestamp() then return null; end if;
  return result;
end;
$$;

create function public.release_academic_export_snapshot(p_tenant_id uuid,p_user_id uuid,p_export_id uuid)
returns boolean language plpgsql volatile security invoker set search_path = '' as $$
begin
  if not exists(select 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role='admin') then
    raise exception 'Invalid academic export';
  end if;
  delete from private.academic_export_snapshots where id=p_export_id and tenant_id=p_tenant_id and owner_id=p_user_id;
  return true;
end;
$$;
revoke all on function public.create_academic_export_snapshot(uuid,uuid,timestamptz,timestamptz,integer) from public,anon,authenticated;
revoke all on function public.read_academic_export_page(uuid,uuid,uuid,bigint,integer) from public,anon,authenticated;
revoke all on function public.release_academic_export_snapshot(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.create_academic_export_snapshot(uuid,uuid,timestamptz,timestamptz,integer) to service_role;
grant execute on function public.read_academic_export_page(uuid,uuid,uuid,bigint,integer) to service_role;
grant execute on function public.release_academic_export_snapshot(uuid,uuid,uuid) to service_role;
