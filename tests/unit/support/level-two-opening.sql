-- Run only in the disposable PostgreSQL fixture after the level 2 migration.
-- The rows from before the migration are inserted by the test; all new data is rolled back.
-- No hosted Supabase project is used.
begin;

create function pg_temp.check(p_condition boolean, p_message text) returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then raise exception '%', p_message; end if;
end;
$$;

-- The seller starts a new level 2 attempt after the migration closed the unfinished one.
do $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_old uuid := '00000000-0000-4000-8000-000000000201';
  v_level_three uuid := '00000000-0000-4000-8000-000000000202';
  v_persona jsonb := '{"attemptSeed":"s","behaviorDirectives":[],"persona":{"name":"Carla Dias","role":"Gerente administrativa","disc":"S","mood":"curioso"}}';
  v_journey jsonb;
  v_result jsonb;
  v_session uuid;
  v_view jsonb;
  v_ai_attempt uuid := gen_random_uuid();
  v_ai_retry uuid := gen_random_uuid();
begin
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = v_old and status = 'abandoned'
    and clock_paused and completed_at is not null)
    and exists(select 1 from public.simulation_turns where session_id = v_old and status = 'committed'),
    'Unfinished level 2 attempt was not closed as abandoned with its messages');
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = v_level_three and status = 'active'),
    'Level 3 attempt was closed by the level 2 migration');
  perform pg_temp.check(exists(select 1 from public.simulation_turns where session_id = v_old and ordinal = 2 and status = 'failed'),
    'Pending level 2 turn was not failed by the migration');
  perform pg_temp.check(exists(select 1 from public.user_journey where user_id = '00000000-0000-4000-8000-000000000003'
    and current_level = 2 and consecutive_simulation_wins = 2 and recovery_wins_needed = 1),
    'Level 2 migration changed the journey level or wins');
  -- The journey guard blocks every journey update while a turn is pending; this one must pass.
  update public.user_journey set phase = 'boss' where user_id = '00000000-0000-4000-8000-000000000003';
  update public.user_journey set phase = 'simulation' where user_id = '00000000-0000-4000-8000-000000000003';

  v_journey := private.simulation_journey_view(v_seller, v_tenant);
  v_result := public.start_simulation_attempt(v_tenant, v_seller, gen_random_uuid(), (v_journey ->> 'version')::integer, 'simulation');
  v_session := (v_result #>> '{attempt,id}')::uuid;
  perform pg_temp.check((select clock_paused from public.simulation_sessions where id = v_session)
    and v_result #> '{attempt,messages}' = '[]', 'New level 2 attempt did not start paused and without messages');

  v_result := public.reserve_simulation_turn(v_tenant, v_seller, v_session, gen_random_uuid(), 0, 'Olá', 'fixture-model', 60000);
  perform pg_temp.check(v_result ->> 'kind' = 'rejected' and v_result ->> 'code' = 'state-conflict'
    and not exists(select 1 from public.simulation_turns where session_id = v_session), 'Seller turn reserved before the lead opening');

  v_result := public.prepare_simulation_opening(v_tenant, v_seller, v_session);
  perform pg_temp.check(v_result ->> 'kind' = 'pending', 'Level 2 opening is not pending');

  -- A first opening that failed to commit is settled; the retry with the same model is admitted.
  perform pg_temp.check((public.admit_ai_attempt(v_tenant, v_seller, v_ai_attempt, 'fixture/opening-model', 'simulation', v_session, 60000) ->> 'admitted')::boolean,
    'First AI opening of level 2 was not admitted');
  perform public.settle_ai_attempt(v_tenant, v_seller, v_ai_attempt, 11, 7, 0.0025, 900, 100);
  perform pg_temp.check((public.admit_ai_attempt(v_tenant, v_seller, v_ai_retry, 'fixture/opening-model', 'simulation', v_session, 60000) ->> 'admitted')::boolean,
    'Level 2 opening retry with the same model was refused after settlement');
  perform public.settle_ai_attempt(v_tenant, v_seller, v_ai_retry, 11, 7, 0.0025, 900, 100);

  v_result := public.commit_simulation_opening(v_tenant, v_seller, v_session, v_persona,
    '{"id":"diagnosis","diagnosis":{"impact":{"text":"vendas perdidas"}}}', '{"text":"Oi, o que traz vocês aqui?","model":"fixture"}');
  perform pg_temp.check(v_result ->> 'kind' = 'opened'
    and v_result #>> '{attempt,messages,0,content}' = 'Oi, o que traz vocês aqui?'
    and v_result #>> '{attempt,lead,role}' = 'Gerente administrativa', 'Level 2 opening did not show the lead role: ' || v_result::text);
  perform pg_temp.check((select pedagogy_state #>> '{scenario,diagnosis,impact,text}' from private.simulation_session_context where session_id = v_session) = 'vendas perdidas',
    'Level 2 case was not stored in the pedagogy state');
  perform pg_temp.check(v_result #> '{attempt,checklist}' = '[
    {"id":"cause","label":"Causa","state":"pending","answer":null},
    {"id":"consequence","label":"Consequência","state":"pending","answer":null},
    {"id":"impact","label":"Prejuízo em número","state":"pending","answer":null},
    {"id":"summary","label":"Resumo confirmado","state":"pending","answer":null}]'::jsonb,
    'Level 2 checklist is wrong before any evidence: ' || v_result::text);

  insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
    values (v_session, v_tenant, v_seller, gen_random_uuid(), 1, 'fixture', 'committed', 'Qual o problema de vocês?', 'Entendi.',
      '{"disclosures":[{"factId":"pain-cause","quote":"As máquinas são antigas."}]}', '{}', now());
  update private.simulation_session_context set pedagogy_state = jsonb_set(pedagogy_state, '{evidence}',
    '[{"kind":"observed","factIds":["pain-cause"]}]'::jsonb) where session_id = v_session;

  v_view := private.simulation_attempt_view(v_session, v_seller, v_tenant);
  perform pg_temp.check(v_view #>> '{checklist,0,state}' = 'answered' and v_view #>> '{checklist,0,answer}' = 'As máquinas são antigas.'
    and v_view #>> '{checklist,1,state}' = 'pending', 'Observed level 2 cause was not answered with the lead quote');
  perform pg_temp.check(not (v_view ? 'diagnosisNotices') and v_view::text not like '%vendas perdidas%',
    'Active level 2 attempt exposed the notices or the case');

  insert into public.simulation_turns(session_id, tenant_id, user_id, request_id, ordinal, payload_hash, status, message, response, evaluation, result, committed_at)
    values (v_session, v_tenant, v_seller, gen_random_uuid(), 2, 'fixture', 'committed', 'Quanto custa?', 'Uns',
      '{"failureCodes":["violated:early-offer"]}', '{}', now()),
    (v_session, v_tenant, v_seller, gen_random_uuid(), 3, 'fixture', 'committed', 'Obrigado', 'De nada',
      '{"failureCodes":["violated:wrong-summary"]}', '{}', now()),
    (v_session, v_tenant, v_seller, gen_random_uuid(), 4, 'fixture', 'committed', 'Até logo', 'Tchau',
      '{"failureCodes":["violated:wrong-summary","violated:confrontation"]}', '{}', now());
  update public.simulation_sessions set status = 'completed', completed_at = now() where id = v_session;
  v_view := private.simulation_attempt_view(v_session, v_seller, v_tenant);
  perform pg_temp.check(v_view -> 'diagnosisNotices' = '{"earlyOffer":1,"earlySummary":0,"incompleteSummary":0,"wrongSummary":2,"confrontation":1}'::jsonb,
    'Finished level 2 attempt has wrong diagnosis notices: ' || coalesce(v_view ->> 'diagnosisNotices', 'none'));
  perform pg_temp.check(v_view #>> '{checklist,0,state}' = 'answered' and v_view #>> '{checklist,0,answer}' = 'As máquinas são antigas.',
    'Finished level 2 attempt lost the answered checklist');
  perform pg_temp.check(exists(select 1 from public.user_journey where user_id = v_seller
    and current_level = 2 and consecutive_simulation_wins = 2 and recovery_wins_needed = 1),
    'Finished level 2 attempt changed the journey level or wins');
  perform pg_temp.check(v_view::text not like '%vendas perdidas%', 'Level 2 case leaked into the finished attempt view');
end $$;

rollback;
\echo level-two-opening-verified
