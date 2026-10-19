-- V1 rows and their history remain unchanged. Only explicit starts create V2.
alter table public.user_journey add column version integer not null default 0 check (version >= 0);
alter table public.simulation_sessions
  add column schema_version integer not null default 1 check (schema_version in (1,2)),
  add column if not exists state_version integer not null default 0 check (state_version >= 0),
  add column crm_version integer not null default 0 check (crm_version >= 0),
  add column active_elapsed_ms bigint not null default 0 check (active_elapsed_ms >= 0),
  add column clock_started_at timestamptz,
  add column clock_paused boolean not null default true,
  add constraint simulation_session_identity unique (id,user_id,tenant_id);
create unique index simulation_one_active_v2 on public.simulation_sessions(tenant_id,user_id)
  where schema_version=2 and status='active';

create schema if not exists private;
-- Preserve existing USAGE for private RLS helpers. New objects deny all client access.
revoke create on schema private from public, anon, authenticated;
grant usage on schema private to service_role;
create table private.simulation_session_context (
  session_id uuid primary key, user_id uuid not null, tenant_id uuid not null,
  scenario_snapshot jsonb not null, pedagogy_state jsonb not null,
  foreign key(session_id,user_id,tenant_id) references public.simulation_sessions(id,user_id,tenant_id) on delete cascade
);
create table private.simulation_attempt_requests (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  request_id uuid not null, payload jsonb not null, result jsonb not null,
  primary key(tenant_id,user_id,request_id)
);
-- Reserved for B02: only confirmed rows enter the public transcript projection.
create table public.simulation_turns (
  id uuid primary key default gen_random_uuid(), session_id uuid not null,
  tenant_id uuid not null, user_id uuid not null, request_id uuid not null,
  ordinal integer not null check(ordinal > 0), payload_hash text not null,
  status text not null check(status in ('reserved','uncertain','committed','failed')),
  message text not null, response text, evaluation jsonb, result jsonb,
  rule_version text not null default 'attempt-v2-unconfigured', created_at timestamptz not null default now(),
  committed_at timestamptz,
  check(status<>'committed' or (response is not null and evaluation is not null and result is not null and committed_at is not null)),
  foreign key(session_id,user_id,tenant_id) references public.simulation_sessions(id,user_id,tenant_id) on delete cascade,
  unique(tenant_id,user_id,request_id), unique(session_id,ordinal)
);
create unique index simulation_one_pending_turn on public.simulation_turns(session_id) where status in ('reserved','uncertain');
alter table private.simulation_session_context enable row level security;
alter table private.simulation_session_context force row level security;
alter table private.simulation_attempt_requests enable row level security;
alter table private.simulation_attempt_requests force row level security;
alter table public.simulation_turns enable row level security;
alter table public.simulation_turns force row level security;
revoke all on private.simulation_session_context, private.simulation_attempt_requests, public.simulation_turns from public,anon,authenticated;
grant select,insert,update,delete on private.simulation_session_context, private.simulation_attempt_requests, public.simulation_turns to service_role;
-- Table-level SELECT would override any column-level restriction.
revoke select on public.simulation_sessions from public,anon,authenticated;
grant select(id,tenant_id,user_id,level_id,phase,patience_start,patience_current,status,crm_state,started_at,completed_at,schema_version,state_version,crm_version,active_elapsed_ms,clock_started_at,clock_paused) on public.simulation_sessions to authenticated;

create function private.simulation_attempt_view(p_id uuid,p_user uuid,p_tenant uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'id',s.id,'levelId',s.level_id,'phase',s.phase,'status',s.status,
 'stateVersion',s.state_version,'crmVersion',s.crm_version,'patience',s.patience_current,
 'crm',jsonb_build_object('company','','contactName','','authority','','pain','','budget','','timing','','nextStep','','scheduledAt','','notes','') || s.crm_state,
 'serverNow',now(),'activeElapsedMs',s.active_elapsed_ms + case when s.clock_paused then 0 else greatest(0, floor(extract(epoch from (now()-s.clock_started_at))*1000))::bigint end,
 'clockPaused',s.clock_paused,
 'messages',coalesce((select jsonb_agg(m.item order by m.ordinal,m.side) from (
   select t.ordinal,0 as side,jsonb_build_object('id',t.id::text||':user','role','user','content',t.message) item from public.simulation_turns t where t.session_id=s.id and t.status='committed'
   union all select t.ordinal,1,jsonb_build_object('id',t.id::text||':assistant','role','assistant','content',t.response) from public.simulation_turns t where t.session_id=s.id and t.status='committed'
 ) m),'[]'::jsonb))
from public.simulation_sessions s where s.id=p_id and s.user_id=p_user and s.tenant_id=p_tenant and s.schema_version=2;
$$;

create function public.get_active_simulation_attempt(p_tenant_id uuid,p_user_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select private.simulation_attempt_view(id,p_user_id,p_tenant_id) from public.simulation_sessions
where tenant_id=p_tenant_id and user_id=p_user_id and schema_version=2 and status='active';
$$;

create function public.start_simulation_attempt(p_tenant_id uuid,p_user_id uuid,p_request_id uuid,p_expected_journey_version integer,p_phase public.game_phase,p_restart_session_id uuid default null,p_expected_state_version integer default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 j public.user_journey%rowtype; s public.simulation_sessions%rowtype; restarting public.simulation_sessions%rowtype;
 saved private.simulation_attempt_requests%rowtype; payload jsonb; result jsonb;
 new_id uuid; seed uuid; config jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('sdr','admin') for no key update;
 if not found then raise exception 'Invalid attempt'; end if;
 payload=jsonb_build_object('operation','start','phase',p_phase,'journeyVersion',p_expected_journey_version,'restartSession',p_restart_session_id,'stateVersion',p_expected_state_version);
 select * into saved from private.simulation_attempt_requests where tenant_id=p_tenant_id and user_id=p_user_id and request_id=p_request_id;
 if found then
   if saved.payload<>payload then return jsonb_build_object('code','state-conflict'); end if;
   return saved.result;
 end if;
 select * into j from public.user_journey where tenant_id=p_tenant_id and user_id=p_user_id for update;
 if not found or j.current_level=0 or j.phase not in ('simulation','boss') or j.phase is distinct from p_phase then raise exception 'Invalid attempt'; end if;
 if p_phase='boss' and not coalesce((j.boss_fights_unlocked->>j.current_level::text)::boolean,false) then raise exception 'Invalid attempt'; end if;
 select * into s from public.simulation_sessions where tenant_id=p_tenant_id and user_id=p_user_id and schema_version=2 and status='active' for update;
 if j.version is distinct from p_expected_journey_version then return jsonb_build_object('code','state-conflict','journeyVersion',j.version,'attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id)); end if;
 if p_restart_session_id is not null then
   -- The requested terminal row is distinct from the optional active row.
   select * into restarting from public.simulation_sessions
   where id=p_restart_session_id and tenant_id=p_tenant_id and user_id=p_user_id and schema_version=2 for update;
   if not found then raise exception 'Invalid attempt'; end if;
   if s.id is not null and s.id<>restarting.id then return jsonb_build_object('code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id)); end if;
   if restarting.state_version is distinct from p_expected_state_version
      or restarting.status not in ('active','completed','game_over')
      or restarting.level_id<>j.current_level then
     return jsonb_build_object('code','state-conflict','attempt',private.simulation_attempt_view(restarting.id,p_user_id,p_tenant_id));
   end if;
   if exists(select 1 from public.simulation_turns where session_id=restarting.id and status in ('reserved','uncertain')) then return jsonb_build_object('code','state-conflict','attempt',private.simulation_attempt_view(restarting.id,p_user_id,p_tenant_id)); end if;
   if restarting.status='active' then
     update public.simulation_sessions set status='abandoned',completed_at=now(),state_version=state_version+1,
       active_elapsed_ms=active_elapsed_ms + case when clock_paused then 0 else greatest(0,floor(extract(epoch from (now()-clock_started_at))*1000))::bigint end,
       clock_paused=true
     where id=restarting.id;
   end if;
   -- Terminal attempts retain their complete historical row unchanged.
   s.id=null;
 end if;
 if s.id is not null and (s.level_id<>j.current_level or s.phase<>p_phase) then return jsonb_build_object('code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id)); end if;
 if s.id is null then
   new_id=gen_random_uuid(); seed=gen_random_uuid();
   select jsonb_build_object('id',id,'version',updated_at,'idealCustomerProfile',ideal_customer_profile,'productPainPoints',product_pain_points,'commonObjections',common_objections,'averageTicket',average_ticket,'market',market,'decisionCriteria',decision_criteria) into config from public.tenant_config where tenant_id=p_tenant_id;
   if config is null then raise exception 'Missing tenant configuration'; end if;
   insert into public.simulation_sessions(id,tenant_id,user_id,level_id,phase,patience_start,patience_current,status,crm_state,schema_version,clock_started_at,clock_paused)
   values(new_id,p_tenant_id,p_user_id,j.current_level,p_phase,70,70,'active','{}',2,now(),false);
   insert into private.simulation_session_context(session_id,user_id,tenant_id,scenario_snapshot,pedagogy_state)
   values(new_id,p_user_id,p_tenant_id,jsonb_build_object('schemaVersion',1,'id',new_id,'seed',seed,'levelId',j.current_level,'phase',p_phase,'tenantConfig',config,'catalogVersion',0,'facts','{}'::jsonb,'revealRules','[]'::jsonb,'criteria','[]'::jsonb,'persona',null,'expectedOutcome',null,'timeWindow',null),jsonb_build_object('ruleVersion','attempt-v2-unconfigured','revealedFactIds','[]'::jsonb,'evidence','[]'::jsonb,'claims','[]'::jsonb));
 else new_id=s.id;
 end if;
 result=jsonb_build_object('attempt',private.simulation_attempt_view(new_id,p_user_id,p_tenant_id));
 insert into private.simulation_attempt_requests values(p_tenant_id,p_user_id,p_request_id,payload,result);
 return result;
end;
$$;

create function public.patch_simulation_crm(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_crm_version integer,p_patch jsonb) returns jsonb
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
 if s.status<>'active' or s.crm_version is distinct from p_expected_crm_version then return jsonb_build_object('code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id)); end if;
 update public.simulation_sessions set crm_state=crm_state||p_patch,crm_version=crm_version+1 where id=s.id;
 result=jsonb_build_object('attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
 insert into private.simulation_attempt_requests values(p_tenant_id,p_user_id,p_request_id,payload,result);
 return result;
end;
$$;

create function public.read_simulation_attempt(p_tenant_id uuid,p_user_id uuid,p_session_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select private.simulation_attempt_view(p_session_id,p_user_id,p_tenant_id);
$$;

-- Existing RPC signatures remain intact; their writers may operate on V1 only.
do $guard$
declare f record; definition text; patched text; count_guarded integer=0;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('ensure_owned_simulation_session','commit_simulation_outcome','record_crm_field_event','complete_level_zero','admit_ai_attempt') loop
   definition=pg_get_functiondef(f.oid);
   patched=regexp_replace(definition,'\mBEGIN\M', E'BEGIN\n  if exists(select 1 from public.simulation_sessions where id=p_session_id and schema_version=2) then raise exception ''V2 requires turn protocol''; end if;', 'i');
   if patched=definition then raise exception 'Legacy guard injection failed'; end if;
   execute patched;
   count_guarded=count_guarded+1;
 end loop;
 if count_guarded<>5 then raise exception 'Expected exactly five legacy RPCs'; end if;
end;
$guard$;

-- Every historical writer now advances the CAS token; no history is rewritten.
create function public.advance_journey_version() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.version=old.version+1;
 return new;
end;
$$;
create trigger journey_version_before_update before update on public.user_journey for each row execute function public.advance_journey_version();

revoke all on function private.simulation_attempt_view(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.simulation_attempt_view(uuid,uuid,uuid) to service_role;
revoke all on function public.get_active_simulation_attempt(uuid,uuid), public.read_simulation_attempt(uuid,uuid,uuid), public.start_simulation_attempt(uuid,uuid,uuid,integer,public.game_phase,uuid,integer), public.patch_simulation_crm(uuid,uuid,uuid,uuid,integer,jsonb), public.advance_journey_version() from public,anon,authenticated;
grant execute on function public.get_active_simulation_attempt(uuid,uuid), public.read_simulation_attempt(uuid,uuid,uuid), public.start_simulation_attempt(uuid,uuid,uuid,integer,public.game_phase,uuid,integer), public.patch_simulation_crm(uuid,uuid,uuid,uuid,integer,jsonb), public.advance_journey_version() to service_role;
