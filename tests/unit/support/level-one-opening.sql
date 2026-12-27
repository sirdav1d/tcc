-- Run only in the disposable PostgreSQL fixture after every project migration.
-- All inserted data is rolled back; no hosted Supabase project is used.
begin;

create function pg_temp.check(p_condition boolean, p_message text) returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then raise exception '%', p_message; end if;
end;
$$;

insert into public.tenants(id, name) values ('00000000-0000-4000-8000-000000000001', 'Company');
insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-000000000002', 'admin@example.test'),
  ('00000000-0000-4000-8000-000000000003', 'seller@example.test');
insert into public.users(id, tenant_id, role, email) values
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'admin', 'admin@example.test'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'sdr', 'seller@example.test');
insert into public.tenant_config(tenant_id, ideal_customer_profile, market, product_pain_points, icp_criteria)
  values ('00000000-0000-4000-8000-000000000001', 'Empresas B2B', 'Computadores', '["Editar vídeo"]', '{"segments":["B2B"],"size":null,"redFlags":[]}');
insert into public.user_journey(tenant_id, user_id, current_level, phase)
  values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 1, 'simulation');

-- The lead opens a new level 1 attempt before the seller writes, and the first opening wins.
do $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_persona jsonb := '{"attemptSeed":"s","behaviorDirectives":[],"persona":{"name":"Carla Dias","role":"Gerente administrativa","disc":"S","mood":"curioso"}}';
  v_journey jsonb;
  v_result jsonb;
  v_session uuid;
  v_ai_attempt uuid := gen_random_uuid();
  v_ai_admission jsonb;
  v_export jsonb;
begin
  v_journey := private.simulation_journey_view(v_seller, v_tenant);
  v_result := public.start_simulation_attempt(v_tenant, v_seller, gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
  v_session := (v_result #>> '{attempt,id}')::uuid;
  perform pg_temp.check((select clock_paused from public.simulation_sessions where id = v_session)
    and v_result #> '{attempt,messages}' = '[]', 'New level 1 attempt did not start paused and without messages');

  v_result := public.reserve_simulation_turn(v_tenant, v_seller, v_session, gen_random_uuid(), 0, 'Olá', 'fixture-model', 60000);
  perform pg_temp.check(v_result ->> 'kind' = 'rejected' and v_result ->> 'code' = 'state-conflict'
    and not exists(select 1 from public.simulation_turns where session_id = v_session), 'Seller turn reserved before the lead opening');

  v_result := public.prepare_simulation_opening(v_tenant, v_seller, v_session);
  perform pg_temp.check(v_result ->> 'kind' = 'pending' and v_result #>> '{context,scenarioSnapshot,seed}' is not null,
    'Opening is not pending with the scenario snapshot');

  v_ai_admission := public.admit_ai_attempt(v_tenant, v_seller, v_ai_attempt, 'fixture/opening-model', 'simulation', v_session, 60000);
  perform pg_temp.check((v_ai_admission ->> 'admitted')::boolean, 'AI opening was not linked to the pending session');
  perform public.settle_ai_attempt(v_tenant, v_seller, v_ai_attempt, 11, 7, 0.0025, 900, 100);

  v_result := public.commit_simulation_opening(v_tenant, v_seller, v_session, v_persona, '{"id":"exercise"}',
    '{"text":"Oi, vocês montam PC?","model":"fixture"}');
  perform pg_temp.check(v_result ->> 'kind' = 'opened'
    and v_result #> '{attempt,messages,0}' = jsonb_build_object('id', v_session::text || ':opening', 'role', 'assistant', 'content', 'Oi, vocês montam PC?')
    and v_result #>> '{attempt,lead,name}' = 'Carla Dias' and v_result #> '{attempt,lead,role}' = 'null'
    and v_result #> '{attempt,clockPaused}' = 'false' and (v_result #>> '{attempt,stateVersion}')::integer = 1,
    'Committed opening returned an unexpected attempt: ' || v_result::text);
  perform pg_temp.check(exists(select 1 from private.simulation_session_context where session_id = v_session
    and scenario_snapshot -> 'persona' = v_persona and pedagogy_state -> 'scenario' = '{"id":"exercise"}'
    and scenario_snapshot #>> '{opening,model}' = 'fixture'), 'Opening did not freeze the persona, the scenario and the model');

  v_export := public.create_academic_export_snapshot(v_tenant, '00000000-0000-4000-8000-000000000002');
  perform pg_temp.check((v_export #>> '{totals,tokens}')::integer = 18
    and exists(select 1 from private.academic_export_rows where export_id = (v_export ->> 'exportId')::uuid
      and source = 'sessions' and data ->> 'id' = v_session::text and data ->> 'lead_opening' = 'Oi, vocês montam PC?'),
    'Academic snapshot omitted the lead opening or AI usage tokens');
  perform pg_temp.check(exists(select 1 from private.academic_export_rows where export_id = (v_export ->> 'exportId')::uuid
    and source = 'aiUsage' and data ->> 'related_session_id' = v_session::text and data ->> 'evidence_version' = 'session-link-v2'
    and data ->> 'prompt_tokens' = '11' and data ->> 'completion_tokens' = '7' and (data ->> 'estimated_cost_usd')::numeric = 0.0025),
    'Academic snapshot did not attribute the opening AI usage to its session');

  begin
    perform public.admit_ai_attempt(v_tenant, v_seller, gen_random_uuid(), 'fixture/after-opening', 'simulation', v_session, 60000);
    raise exception 'AI generation remained admitted after the opening';
  exception when others then
    if sqlerrm <> 'Invalid simulation session' then raise; end if;
  end;

  v_result := public.commit_simulation_opening(v_tenant, v_seller, v_session, v_persona, '{"id":"exercise"}', '{"text":"Outra","model":"fixture"}');
  perform pg_temp.check(v_result ->> 'kind' = 'opened' and v_result #>> '{attempt,messages,0,content}' = 'Oi, vocês montam PC?'
    and (select state_version from public.simulation_sessions where id = v_session) = 1, 'A second opening replaced the first');
  perform pg_temp.check(public.prepare_simulation_opening(v_tenant, v_seller, v_session) ->> 'kind' = 'opened', 'Opened attempt asked for a new opening');

  v_result := public.reserve_simulation_turn(v_tenant, v_seller, v_session, gen_random_uuid(), 1, 'Olá', 'fixture-model', 60000);
  perform pg_temp.check(v_result ->> 'kind' = 'reserved', 'Seller turn refused after the lead opening: ' || v_result::text);

  begin
    perform public.commit_simulation_opening(v_tenant, v_seller, v_session, v_persona, '{"id":"exercise"}', '{"text":"  ","model":"fixture"}');
    raise exception 'Blank opening accepted';
  exception when others then
    if sqlerrm <> 'Invalid opening' then raise; end if;
  end;

  update public.simulation_sessions set status = 'completed' where id = v_session;
  perform pg_temp.check(private.simulation_attempt_view(v_session, v_seller, v_tenant) #>> '{lead,role}' = 'Gerente administrativa',
    'Finished level 1 attempt hides the lead role');
end $$;

-- Attempts created before the opening keep their running clock; only the levels the lead opens are paused.
do $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_legacy uuid := '00000000-0000-4000-8000-000000000101';
  v_level_zero uuid := '00000000-0000-4000-8000-000000000102';
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
    values (v_legacy, v_tenant, v_seller, 1, 'simulation', 'active', 2, now(), false);
  -- The insert trigger pauses every new level 1 attempt; a row from before the migration kept its clock running.
  update public.simulation_sessions set clock_paused = false where id = v_legacy;
  insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
    values (v_legacy, v_tenant, v_seller, gen_random_uuid(), 1, 'fixture', 'committed', 'Olá', 'Oi', '{}', '{}', now());
  perform pg_temp.check(public.prepare_simulation_opening(v_tenant, v_seller, v_legacy) ->> 'kind' = 'opened'
    and not (select clock_paused from public.simulation_sessions where id = v_legacy), 'Legacy level 1 attempt was not treated as opened');
  update public.ai_generation_attempts set state = 'settled', settled_at = now() where state in ('active', 'uncertain');
  perform pg_temp.check(public.reserve_simulation_turn(v_tenant, v_seller, v_legacy, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = v_legacy), 'Oi de novo', 'fixture-model', 60000) ->> 'kind' = 'reserved',
    'Legacy level 1 attempt refused the next seller turn');

  -- The server dies in the middle of that turn: its AI call and its message stay open past their deadlines.
  update public.ai_generation_attempts set expires_at = now() - interval '5 minutes' where user_id = v_seller and state = 'active';
  update public.simulation_turns set expires_at = now() - interval '5 minutes' where session_id = v_legacy and status = 'reserved';
  perform public.sync_simulation_clock(v_tenant, v_seller, v_legacy);
  perform pg_temp.check(public.reserve_simulation_turn(v_tenant, v_seller, v_legacy, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = v_legacy), 'Tem alguém aí?', 'fixture-model', 60000) ->> 'code' = 'state-conflict',
    'The database now frees an abandoned call by itself: releaseAbandonedAiAttempt may be removed');
  -- What releaseAbandonedAiAttempt does (src/lib/supabase/ai-attempts.ts), then the message again.
  perform public.cancel_uninvoked_ai_attempt(v_tenant, v_seller, a.id) from public.ai_generation_attempts a
    where a.user_id = v_seller and a.tenant_id = v_tenant and a.state in ('active', 'uncertain') and a.expires_at < now() - interval '30 seconds'
      and a.related_session_id = v_legacy;
  perform public.sync_simulation_clock(v_tenant, v_seller, v_legacy);
  perform pg_temp.check(public.reserve_simulation_turn(v_tenant, v_seller, v_legacy, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = v_legacy), 'Tem alguém aí?', 'fixture-model', 60000) ->> 'kind' = 'reserved',
    'The conversation stayed blocked after its abandoned call was released');
  perform pg_temp.check((select jsonb_array_length(private.simulation_attempt_view(v_legacy, v_seller, v_tenant) -> 'messages')) = 2,
    'The interrupted message reached the conversation');

  -- Level 0 has no conversation to wait for. The admin holds this attempt because the seller already has an active one.
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
    values (v_level_zero, v_tenant, '00000000-0000-4000-8000-000000000002', 0, 'simulation', 'active', 2, now(), false);
  perform pg_temp.check(not (select clock_paused from public.simulation_sessions where id = v_level_zero), 'Level 0 attempt started paused');

  perform pg_temp.check(has_function_privilege('service_role', 'public.prepare_simulation_opening(uuid,uuid,uuid)', 'execute')
    and has_function_privilege('service_role', 'public.commit_simulation_opening(uuid,uuid,uuid,jsonb,jsonb,jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.prepare_simulation_opening(uuid,uuid,uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.commit_simulation_opening(uuid,uuid,uuid,jsonb,jsonb,jsonb)', 'execute'),
    'Opening RPC grants are wrong');
end $$;

rollback;
\echo level-one-opening-verified
