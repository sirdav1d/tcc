begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
-- Preserve explicit administrative boss access without inventing a simulation win.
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
 boss_fights_unlocked=case when p_admin_override and p_phase='boss' then jsonb_set(boss_fights_unlocked,array[p_level_id::text],'true'::jsonb) else boss_fights_unlocked end
 where user_id=p_user_id and tenant_id=p_tenant_id and version=p_expected_version;
 if not found then raise exception 'state-conflict'; end if;
 return private.journey_mutation_result(p_user_id,p_tenant_id,false);
end;
$$;

revoke all on function public.transition_journey_v2(uuid,uuid,integer,integer,public.game_phase,boolean) from public,anon,authenticated;
grant execute on function public.transition_journey_v2(uuid,uuid,integer,integer,public.game_phase,boolean) to service_role;
commit;
