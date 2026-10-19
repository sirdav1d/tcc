begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table private.journey_level_completions (
 tenant_id uuid not null, user_id uuid not null, level_id integer not null,
 kind text not null, request_id uuid not null, evidence jsonb not null,
 completed_at timestamptz not null default now(),
 primary key(tenant_id,user_id,level_id,kind),
 foreign key(user_id,tenant_id) references public.users(id,tenant_id) on delete cascade,
 check ((kind='foundation' and level_id=0) or (kind='warmup' and level_id between 1 and 5)),
 check(jsonb_typeof(evidence)='object')
);
alter table private.journey_level_completions enable row level security;
alter table private.journey_level_completions force row level security;
revoke all on private.journey_level_completions from public,anon,authenticated;
grant select,insert on private.journey_level_completions to service_role;

-- Only new journeys change their initial unlocks; historical achievements remain intact.
alter table public.user_journey alter column boss_fights_unlocked set default '{"0":false,"1":false,"2":false,"3":false,"4":false,"5":false}'::jsonb;

create or replace function private.simulation_journey_view(p_user uuid,p_tenant uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object('id',j.id,'userId',j.user_id,'version',j.version,'currentLevel',j.current_level,'phase',j.phase,
'bossFightsUnlocked',j.boss_fights_unlocked,'recoveryWinsNeeded',j.recovery_wins_needed,'consecutiveSimulationWins',j.consecutive_simulation_wins,'completedLevels',j.completed_levels,
'warmupCompletedLevels',coalesce((select jsonb_agg(c.level_id order by c.level_id) from private.journey_level_completions c where c.user_id=p_user and c.tenant_id=p_tenant and c.kind='warmup'),'[]'::jsonb))
from public.user_journey j where j.user_id=p_user and j.tenant_id=p_tenant;
$$;
create function public.read_journey_v2(p_tenant_id uuid,p_user_id uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('sdr','admin')) then raise exception 'Invalid actor'; end if;
 return private.simulation_journey_view(p_user_id,p_tenant_id);
end;
$$;

create function private.journey_boss_eligible(p_user uuid,p_tenant uuid,p_level integer) returns boolean
language sql stable security invoker set search_path='' as $$
select exists(select 1 from public.user_journey j where j.user_id=p_user and j.tenant_id=p_tenant
 and j.recovery_wins_needed=0 and coalesce((j.boss_fights_unlocked->>p_level::text)::boolean,false))
 and exists(select 1 from public.simulation_sessions s where s.user_id=p_user and s.tenant_id=p_tenant
 and s.level_id=p_level and s.phase='simulation' and s.status='completed');
$$;

-- Called only after user and journey have been locked in that order.
create function private.lock_journey_sessions(p_user uuid,p_tenant uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.simulation_sessions where user_id=p_user and tenant_id=p_tenant and schema_version=2 and status='active' order by id for update;
 return not exists(select 1 from public.simulation_turns where user_id=p_user and tenant_id=p_tenant and status in ('reserved','uncertain'));
end;
$$;
create function private.journey_mutation_result(p_user uuid,p_tenant uuid,p_conflict boolean,p_already boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object('journey',private.simulation_journey_view(p_user,p_tenant),'alreadyCompleted',p_already)
 || case when p_conflict then jsonb_build_object('code','state-conflict') else '{}'::jsonb end;
$$;

create function public.transition_journey_v2(p_tenant_id uuid,p_user_id uuid,p_expected_version integer,p_level_id integer,p_phase public.game_phase,p_admin_override boolean default false) returns jsonb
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
 boss_fights_unlocked=case when p_admin_override and p_phase='boss' then jsonb_set(boss_fights_unlocked,array[p_level_id::text],'true'::jsonb) else boss_fights_unlocked end
 where user_id=p_user_id and tenant_id=p_tenant_id and version=p_expected_version;
 if not found then raise exception 'state-conflict'; end if;
 return private.journey_mutation_result(p_user_id,p_tenant_id,false);
end;
$$;

create function public.complete_level_zero_v2(p_tenant_id uuid,p_user_id uuid,p_request_id uuid,p_expected_version integer,p_telemetry jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('admin','sdr') for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 -- Check authoritative completion before CAS: concurrent completion is a replay, not a failure.
 if j.current_level<>0 or j.completed_levels @> '[0]'::jsonb
 or exists(select 1 from private.journey_level_completions where user_id=p_user_id and tenant_id=p_tenant_id and level_id=0 and kind='foundation') then
  return private.journey_mutation_result(p_user_id,p_tenant_id,false,true);
 end if;
 if j.version is distinct from p_expected_version or not private.lock_journey_sessions(p_user_id,p_tenant_id) then
  return private.journey_mutation_result(p_user_id,p_tenant_id,true);
 end if;
 if p_request_id is null or p_telemetry is null or jsonb_typeof(p_telemetry)<>'array' or jsonb_array_length(p_telemetry)=0 then raise exception 'Invalid evidence'; end if;
 if (select count(*) from jsonb_array_elements(p_telemetry) e where e#>>'{verb,id}'='completed-level-zero' and e#>>'{result,success}'='true')<>1 then raise exception 'Invalid evidence'; end if;
 insert into private.journey_level_completions(tenant_id,user_id,level_id,kind,request_id,evidence)
 values(p_tenant_id,p_user_id,0,'foundation',p_request_id,jsonb_build_object('version','level-zero-bant-v1','telemetry',p_telemetry));
 update public.user_journey set current_level=1,phase='briefing',recovery_wins_needed=0,consecutive_simulation_wins=0,
 boss_fights_unlocked=jsonb_set(boss_fights_unlocked,'{1}','false'::jsonb),completed_levels=completed_levels||'[0]'::jsonb
 where user_id=p_user_id and tenant_id=p_tenant_id and version=p_expected_version;
 if not found then raise exception 'state-conflict'; end if;
 insert into public.telemetry_xapi(tenant_id,user_id,session_id,xapi_statement)
 select p_tenant_id,p_user_id,null,e from jsonb_array_elements(p_telemetry) e;
 return private.journey_mutation_result(p_user_id,p_tenant_id,false);
end;
$$;

-- Defense in depth for old initial N1 unlocks: default true is not proof of a win.
create function private.guard_boss_attempt_entry() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.schema_version=2 and new.phase='boss'
 and exists(select 1 from public.users where id=new.user_id and tenant_id=new.tenant_id and role='sdr')
 and not private.journey_boss_eligible(new.user_id,new.tenant_id,new.level_id) then raise exception 'Invalid boss entry'; end if;
 return new;
end;
$$;
create trigger guard_boss_attempt_entry before insert on public.simulation_sessions for each row execute function private.guard_boss_attempt_entry();

revoke all on function public.read_journey_v2(uuid,uuid),public.transition_journey_v2(uuid,uuid,integer,integer,public.game_phase,boolean),public.complete_level_zero_v2(uuid,uuid,uuid,integer,jsonb),private.journey_boss_eligible(uuid,uuid,integer),private.lock_journey_sessions(uuid,uuid),private.journey_mutation_result(uuid,uuid,boolean,boolean),private.guard_boss_attempt_entry() from public,anon,authenticated;
grant execute on function public.read_journey_v2(uuid,uuid),public.transition_journey_v2(uuid,uuid,integer,integer,public.game_phase,boolean),public.complete_level_zero_v2(uuid,uuid,uuid,integer,jsonb),private.journey_boss_eligible(uuid,uuid,integer),private.lock_journey_sessions(uuid,uuid),private.journey_mutation_result(uuid,uuid,boolean,boolean),private.guard_boss_attempt_entry() to service_role;
commit;
