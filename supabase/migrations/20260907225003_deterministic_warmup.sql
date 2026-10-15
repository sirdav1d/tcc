begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table private.warmup_completions (
 tenant_id uuid not null, user_id uuid not null, level_id integer not null check(level_id between 1 and 5),
 rule_version text not null, completed_at timestamptz not null default now(),
 primary key(tenant_id,user_id,level_id,rule_version),
 foreign key(user_id,tenant_id) references public.users(id,tenant_id) on delete cascade
);
alter table private.warmup_completions enable row level security;
alter table private.warmup_completions force row level security;
revoke all on private.warmup_completions from public,anon,authenticated;
grant select,insert on private.warmup_completions to service_role;

create or replace function private.simulation_journey_view(p_user uuid,p_tenant uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object('id',j.id,'userId',j.user_id,'version',j.version,'currentLevel',j.current_level,'phase',j.phase,
'bossFightsUnlocked',j.boss_fights_unlocked,'recoveryWinsNeeded',j.recovery_wins_needed,'consecutiveSimulationWins',j.consecutive_simulation_wins,'completedLevels',j.completed_levels,
'warmupCompletedLevels',coalesce((select jsonb_agg(c.level_id order by c.level_id) from private.warmup_completions c where c.user_id=p_user and c.tenant_id=p_tenant and c.rule_version='warmup-v1'),'[]'::jsonb))
from public.user_journey j where j.user_id=p_user and j.tenant_id=p_tenant;
$$;

-- Only the authenticated server action grades answers. No public role can call this RPC.
create function public.complete_warmup_v1(p_tenant_id uuid,p_user_id uuid,p_level_id integer,p_expected_version integer,p_rule_version text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('admin','sdr') for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 if p_level_id is null or p_level_id not between 1 and 5 or p_rule_version is distinct from 'warmup-v1' then raise exception 'Invalid warmup'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 if exists(select 1 from private.warmup_completions where tenant_id=p_tenant_id and user_id=p_user_id and level_id=p_level_id and rule_version=p_rule_version) then
  return private.journey_mutation_result(p_user_id,p_tenant_id,false,true);
 end if;
 if j.version is distinct from p_expected_version or j.current_level<>p_level_id or j.phase<>'warmup'
 or not private.lock_journey_sessions(p_user_id,p_tenant_id) then
  return private.journey_mutation_result(p_user_id,p_tenant_id,true);
 end if;
 insert into private.warmup_completions(tenant_id,user_id,level_id,rule_version) values(p_tenant_id,p_user_id,p_level_id,p_rule_version);
 -- Compatibility evidence for the existing B04 transition, keyed once per level.
 insert into private.journey_level_completions(tenant_id,user_id,level_id,kind,request_id,evidence)
 values(p_tenant_id,p_user_id,p_level_id,'warmup',gen_random_uuid(),jsonb_build_object('version',p_rule_version,'assessmentAiUsed',false))
 on conflict(tenant_id,user_id,level_id,kind) do nothing;
 update public.user_journey set version=version+1 where tenant_id=p_tenant_id and user_id=p_user_id and version=p_expected_version;
 if not found then raise exception 'state-conflict'; end if;
 return private.journey_mutation_result(p_user_id,p_tenant_id,false);
end;
$$;

-- Keep the rubric version enforced even when older completion evidence exists.
create function private.guard_warmup_transition() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.phase='warmup' and new.phase='simulation'
 and exists(select 1 from public.users where id=new.user_id and tenant_id=new.tenant_id and role='sdr')
 and not exists(select 1 from private.warmup_completions where user_id=new.user_id and tenant_id=new.tenant_id and level_id=new.current_level and rule_version='warmup-v1') then
  raise exception 'Warmup incomplete';
 end if;
 return new;
end;
$$;
create trigger guard_warmup_transition before update of phase on public.user_journey
for each row execute function private.guard_warmup_transition();

-- Preserve B07 admission/clock implementation byte-for-byte behind a guarded entry point.
alter function public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer) set schema private;
create function public.reserve_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_state_version integer,p_message text,p_model text,p_lease_ms integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('sdr','admin') for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 if j.current_level not between 1 and 5 or j.phase not in ('simulation','boss') then
  return jsonb_build_object('kind','rejected','code','state-conflict','journeyVersion',j.version);
 end if;
 return private.reserve_simulation_turn(p_tenant_id,p_user_id,p_session_id,p_request_id,p_expected_state_version,p_message,p_model,p_lease_ms);
end;
$$;
revoke all on function public.complete_warmup_v1(uuid,uuid,integer,integer,text),private.guard_warmup_transition(),public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer),private.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer) from public,anon,authenticated;
grant execute on function public.complete_warmup_v1(uuid,uuid,integer,integer,text),private.guard_warmup_transition(),public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer),private.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer) to service_role;
commit;
