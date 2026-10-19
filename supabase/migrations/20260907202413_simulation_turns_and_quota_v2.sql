-- B02. All old usage and legacy RPC signatures are retained.
alter table public.simulation_turns
 add column expected_journey_version integer,
 add column expected_state_version integer,
 add column crm_version integer,
 add column crm_snapshot jsonb,
 add column expires_at timestamptz,
 add constraint simulation_turn_identity unique(id,session_id,user_id,tenant_id);
alter table public.ai_generation_attempts add column related_turn_id uuid,
 add check(related_turn_id is null or related_session_id is not null),
 add constraint ai_attempt_turn_owner foreign key(related_turn_id,related_session_id,user_id,tenant_id)
 references public.simulation_turns(id,session_id,user_id,tenant_id);
alter table public.ai_usage add column related_turn_id uuid,
 add check(related_turn_id is null or related_session_id is not null),
 add constraint ai_usage_turn_owner foreign key(related_turn_id,related_session_id,user_id,tenant_id)
 references public.simulation_turns(id,session_id,user_id,tenant_id);
create index ai_attempt_turn_idx on public.ai_generation_attempts(related_turn_id) where related_turn_id is not null;

-- The caller owns the user's NO KEY UPDATE mutex throughout decision and insertion.
create function private.ai_admission_decision(p_tenant_id uuid,p_user_id uuid,p_attempt_id uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_start timestamptz; v_end timestamptz; v_limit bigint; v_used bigint; v_code text; v_pending text;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 v_start=date_trunc('month',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
 v_end=(date_trunc('month',now() at time zone 'America/Sao_Paulo')+interval '1 month') at time zone 'America/Sao_Paulo';
 select monthly_token_limit into v_limit from public.personal_ai_limits where user_id=p_user_id and tenant_id=p_tenant_id;
 select coalesce(sum(prompt_tokens::bigint+completion_tokens),0) into v_used from public.ai_usage where user_id=p_user_id and tenant_id=p_tenant_id and created_at>=v_start and created_at<v_end;
 update public.ai_generation_attempts set state='uncertain' where user_id=p_user_id and state='active' and expires_at<=now();
 select state into v_pending from public.ai_generation_attempts where user_id=p_user_id and state in ('active','uncertain');
 if v_pending is not null then v_code=case when v_pending='active' then 'ai-operation-active' else 'ai-usage-pending' end;
 elsif exists(select 1 from public.ai_generation_attempts where id=p_attempt_id) then v_code='ai-usage-pending';
 elsif v_limit is not null and v_used>=v_limit then v_code='ai-limit-reached'; end if;
 return jsonb_build_object('admitted',v_code is null,'code',v_code,'limit',v_limit,'used',v_used,'renewsAt',v_end);
end;
$$;
create or replace function public.admit_ai_attempt(p_tenant_id uuid,p_user_id uuid,p_attempt_id uuid,p_model text,p_activity text,p_session_id uuid,p_lease_ms integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare decision jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 if p_lease_ms is null or p_lease_ms not between 1 and 60000 then raise exception 'Invalid lease'; end if;
 if p_session_id is not null then
  perform 1 from public.simulation_sessions where id=p_session_id and user_id=p_user_id and tenant_id=p_tenant_id and schema_version=1;
  if not found then raise exception 'Invalid legacy session'; end if;
  if exists(select 1 from public.ai_usage where session_id=p_session_id) then raise exception 'Session already committed'; end if;

 end if;
 decision=private.ai_admission_decision(p_tenant_id,p_user_id,p_attempt_id);
 if not (decision->>'admitted')::boolean then return decision; end if;
 if p_session_id is not null and exists(select 1 from public.ai_generation_attempts where related_session_id=p_session_id and model=p_model and state<>'cancelled') then return decision||jsonb_build_object('admitted',false,'code','ai-usage-pending'); end if;
 insert into public.ai_generation_attempts(id,user_id,tenant_id,related_session_id,model,activity,expires_at)
 values(p_attempt_id,p_user_id,p_tenant_id,p_session_id,p_model,p_activity,now()+p_lease_ms*interval '1 millisecond');
 return decision;
end;
$$;

-- Copy the relation from the authorized technical attempt, never from caller input.
create function private.copy_usage_turn() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 select related_turn_id into new.related_turn_id from public.ai_generation_attempts where id=new.id and user_id=new.user_id and tenant_id=new.tenant_id;
 return new;
end;
$$;
create trigger copy_usage_turn before insert on public.ai_usage for each row execute function private.copy_usage_turn();

create function private.simulation_journey_view(p_user uuid,p_tenant uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object('id',id,'userId',user_id,'version',version,'currentLevel',current_level,'phase',phase,
'bossFightsUnlocked',boss_fights_unlocked,'recoveryWinsNeeded',recovery_wins_needed,'consecutiveSimulationWins',consecutive_simulation_wins,'completedLevels',completed_levels)
from public.user_journey where user_id=p_user and tenant_id=p_tenant;
$$;

-- A failed request is terminal; a new request may proceed only after safe settlement.
create function private.close_simulation_turn(p_turn uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare t public.simulation_turns%rowtype; pending boolean;
begin
 select * into t from public.simulation_turns where id=p_turn for update;
 if t.status not in ('reserved','uncertain') then return; end if;
 select exists(select 1 from public.ai_generation_attempts where related_turn_id=t.id and state in ('active','uncertain')) into pending;
 update public.simulation_turns set status=case when pending then 'uncertain' else 'failed' end where id=t.id;
 -- Uncertain consumption keeps the mutex and the paused clock.
 update public.simulation_sessions set clock_paused=false,clock_started_at=now() where id=t.session_id and status='active' and not pending;
end;
$$;

create function public.reserve_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_session_id uuid,p_request_id uuid,p_expected_state_version integer,p_message text,p_model text,p_lease_ms integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.user_journey%rowtype; s public.simulation_sessions%rowtype; t public.simulation_turns%rowtype;
 payload text; decision jsonb; attempt_id uuid=gen_random_uuid(); turn_id uuid=gen_random_uuid(); context jsonb; ordinal integer;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role in ('sdr','admin') for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 if p_request_id is null or p_message is null or length(btrim(p_message)) not between 1 and 4000 or p_lease_ms is null or p_lease_ms not between 1 and 60000 then raise exception 'Invalid turn'; end if;
 select * into j from public.user_journey where user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Missing journey'; end if;
 select * into s from public.simulation_sessions where id=p_session_id and user_id=p_user_id and tenant_id=p_tenant_id and schema_version=2 for update;
 if not found then raise exception 'Invalid session'; end if;
 -- Canonical JSONB text is collision-free and includes the complete authoritative request.
 payload=jsonb_build_object('sessionId',p_session_id,'expectedStateVersion',p_expected_state_version,'message',p_message)::text;
 select * into t from public.simulation_turns where user_id=p_user_id and tenant_id=p_tenant_id and request_id=p_request_id for update;
 if found then
  if t.payload_hash<>payload then return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id)); end if;
  if t.status='committed' then return jsonb_build_object('kind','replay','result',t.result); end if;
  if t.expires_at<=now() then perform private.close_simulation_turn(t.id); end if;
  return jsonb_build_object('kind','rejected','code','turn-not-replayable','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
 end if;
 if s.status<>'active' or s.state_version is distinct from p_expected_state_version or j.current_level<>s.level_id or j.phase<>s.phase or exists(select 1 from public.simulation_turns where session_id=s.id and status in ('reserved','uncertain')) then
  return jsonb_build_object('kind','rejected','code','state-conflict','attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id));
 end if;
 decision=private.ai_admission_decision(p_tenant_id,p_user_id,attempt_id);
 if not (decision->>'admitted')::boolean then return decision||jsonb_build_object('kind','rejected'); end if;
 select coalesce(max(st.ordinal),0)+1 into ordinal from public.simulation_turns st where session_id=s.id;
 insert into public.simulation_turns(id,session_id,user_id,tenant_id,request_id,ordinal,payload_hash,status,message,expected_journey_version,expected_state_version,crm_version,crm_snapshot,expires_at)
 values(turn_id,s.id,p_user_id,p_tenant_id,p_request_id,ordinal,payload,'reserved',p_message,j.version,s.state_version,s.crm_version,s.crm_state,now()+p_lease_ms*interval '1 millisecond');
 insert into public.ai_generation_attempts(id,user_id,tenant_id,related_session_id,related_turn_id,model,activity,expires_at)
 values(attempt_id,p_user_id,p_tenant_id,s.id,turn_id,p_model,'simulation',now()+p_lease_ms*interval '1 millisecond');
 update public.simulation_sessions set active_elapsed_ms=active_elapsed_ms+case when clock_paused then 0 else greatest(0,floor(extract(epoch from(now()-clock_started_at))*1000))::bigint end,clock_paused=true where id=s.id;
 select jsonb_build_object('scenarioSnapshot',scenario_snapshot,'pedagogyState',pedagogy_state) into context from private.simulation_session_context where session_id=s.id;
 return jsonb_build_object('kind','reserved','turnId',turn_id,'attemptId',attempt_id,'model',p_model,'ordinal',ordinal,
 'attempt',private.simulation_attempt_view(s.id,p_user_id,p_tenant_id),'journey',private.simulation_journey_view(p_user_id,p_tenant_id),'context',context,'crmSnapshot',s.crm_state,'crmVersion',s.crm_version);
end;
$$;

create function public.admit_simulation_fallback(p_tenant_id uuid,p_user_id uuid,p_turn_id uuid,p_attempt_id uuid,p_model text,p_lease_ms integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.simulation_turns%rowtype; decision jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select * into t from public.simulation_turns where id=p_turn_id and user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found or t.status<>'reserved' or p_lease_ms is null or p_lease_ms not between 1 and 60000 then raise exception 'Invalid turn'; end if;
 if exists(select 1 from public.ai_generation_attempts where related_turn_id=t.id and (state<>'settled' or model=p_model)) then raise exception 'Previous invocation not settled'; end if;
 decision=private.ai_admission_decision(p_tenant_id,p_user_id,p_attempt_id);
 if not (decision->>'admitted')::boolean then return decision; end if;
 insert into public.ai_generation_attempts(id,user_id,tenant_id,related_session_id,related_turn_id,model,activity,expires_at)
 values(p_attempt_id,p_user_id,p_tenant_id,t.session_id,t.id,p_model,'simulation',now()+p_lease_ms*interval '1 millisecond');
 update public.simulation_turns set expires_at=now()+p_lease_ms*interval '1 millisecond' where id=t.id;
 return decision;
end;
$$;

create function public.fail_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_turn_id uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare sid uuid;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select session_id into sid from public.simulation_turns where id=p_turn_id and user_id=p_user_id and tenant_id=p_tenant_id;
 if not found then raise exception 'Invalid turn'; end if;
 perform 1 from public.simulation_sessions where id=sid for update;
 perform private.close_simulation_turn(p_turn_id);
end;
$$;

create function public.commit_simulation_turn(p_tenant_id uuid,p_user_id uuid,p_turn_id uuid,p_expected_journey_version integer,p_expected_state_version integer,p_terminal_outcome text,p_evaluation jsonb,p_journey jsonb,p_pedagogy_state jsonb,p_telemetry jsonb) returns jsonb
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
 update public.simulation_sessions set patience_current=(p_evaluation->>'currentPatience')::integer,status=terminal,state_version=state_version+1,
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

-- All journey writers, including old service-role writes, respect the pending turn.
create function private.guard_pending_simulation_journey() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.simulation_turns where user_id=old.user_id and tenant_id=old.tenant_id and status in ('reserved','uncertain')) then raise exception 'state-conflict'; end if;
 return new;
end;
$$;
create trigger guard_pending_simulation_journey before update on public.user_journey for each row execute function private.guard_pending_simulation_journey();

revoke all on function private.ai_admission_decision(uuid,uuid,uuid), private.copy_usage_turn(),private.simulation_journey_view(uuid,uuid),private.close_simulation_turn(uuid),private.guard_pending_simulation_journey() from public,anon,authenticated;
grant execute on function private.ai_admission_decision(uuid,uuid,uuid), private.copy_usage_turn(),private.simulation_journey_view(uuid,uuid),private.close_simulation_turn(uuid),private.guard_pending_simulation_journey() to service_role;
revoke all on function public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer),public.admit_simulation_fallback(uuid,uuid,uuid,uuid,text,integer),public.fail_simulation_turn(uuid,uuid,uuid),public.commit_simulation_turn(uuid,uuid,uuid,integer,integer,text,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer),public.admit_simulation_fallback(uuid,uuid,uuid,uuid,text,integer),public.fail_simulation_turn(uuid,uuid,uuid),public.commit_simulation_turn(uuid,uuid,uuid,integer,integer,text,jsonb,jsonb,jsonb,jsonb) to service_role;

-- Initialized once from the reserved server seed; shared by all messages and reloads.
create function public.freeze_simulation_persona(p_tenant_id uuid,p_user_id uuid,p_turn_id uuid,p_persona jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare sid uuid; persona jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select session_id into sid from public.simulation_turns where id=p_turn_id and user_id=p_user_id and tenant_id=p_tenant_id and status='reserved';
 if not found then raise exception 'Invalid turn'; end if;
 if jsonb_typeof(p_persona) is distinct from 'object' then raise exception 'Invalid persona'; end if;
 update private.simulation_session_context set scenario_snapshot=jsonb_set(scenario_snapshot,'{persona}',p_persona)
 where session_id=sid and (scenario_snapshot->'persona'='null'::jsonb or not scenario_snapshot ? 'persona');
 select scenario_snapshot->'persona' into persona from private.simulation_session_context where session_id=sid;
 return persona;
end;
$$;
revoke all on function public.freeze_simulation_persona(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.freeze_simulation_persona(uuid,uuid,uuid,jsonb) to service_role;

-- Reload/sync has its own recovery transaction. Quota-denied admission remains read-only
-- for instructional/session state, even when an older settled lease has expired.
create or replace function public.read_simulation_attempt(p_tenant_id uuid,p_user_id uuid,p_session_id uuid) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare t public.simulation_turns%rowtype;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 perform 1 from public.simulation_sessions where id=p_session_id and user_id=p_user_id and tenant_id=p_tenant_id and schema_version=2 for update;
 if not found then return null; end if;
 select * into t from public.simulation_turns where session_id=p_session_id and status in ('reserved','uncertain') and expires_at<=now() for update;
 if found and exists(select 1 from public.ai_generation_attempts where related_turn_id=t.id)
    and not exists(select 1 from public.ai_generation_attempts where related_turn_id=t.id and state not in ('settled','cancelled')) then
  perform private.close_simulation_turn(t.id);
 end if;
 return private.simulation_attempt_view(p_session_id,p_user_id,p_tenant_id);
end;
$$;
-- Active-attempt reload uses the same scoped reconciliation as explicit clock sync.
create or replace function public.get_active_simulation_attempt(p_tenant_id uuid,p_user_id uuid) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare sid uuid;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select id into sid from public.simulation_sessions where tenant_id=p_tenant_id and user_id=p_user_id and schema_version=2 and status='active';
 if not found then return null; end if;
 return public.read_simulation_attempt(p_tenant_id,p_user_id,sid);
end;
$$;
