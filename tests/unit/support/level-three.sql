-- Run only in the disposable PostgreSQL fixture after the level 3 negotiation migration.
-- The rows from before the migration and the scenario attempts are inserted by the test; all new data here is rolled back.
-- No hosted Supabase project is used.
begin;

create function pg_temp.check(p_condition boolean, p_message text) returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then raise exception '%', p_message; end if;
end;
$$;

create function pg_temp.uid(p_number integer) returns uuid language sql immutable as $$
select ('00000000-0000-4000-8000-' || lpad(p_number::text, 12, '0'))::uuid
$$;

create function pg_temp.new_session(p_id uuid, p_user uuid, p_level integer, p_started timestamptz, p_opening text) returns void language plpgsql as $$
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused, started_at, completed_at)
    values (p_id, pg_temp.uid(1), p_user, p_level, 'simulation', 'completed', 2, now(), true, p_started, p_started);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (p_id, p_user, pg_temp.uid(1), jsonb_build_object('opening', jsonb_build_object('text', p_opening, 'model', 'fixture')), '{}'::jsonb);
end;
$$;

-- One turn from reservation to commit, with the AI call settled. Returns the commit result.
create function pg_temp.run_turn(p_session uuid, p_user uuid, p_kind text, p_message text, p_evaluation jsonb, p_pedagogy jsonb) returns jsonb language plpgsql as $$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_version integer;
  v_state integer;
  r jsonb;
  v_commit jsonb;
begin
  select version into v_version from public.user_journey where user_id = p_user and tenant_id = v_tenant;
  select state_version into v_state from public.simulation_sessions where id = p_session;
  r := public.reserve_simulation_turn(v_tenant, p_user, p_session, gen_random_uuid(), v_state, p_message, 'fixture-model', 60000, p_kind);
  if r ->> 'kind' <> 'reserved' then return r; end if;
  perform public.settle_ai_attempt(v_tenant, p_user, (r ->> 'attemptId')::uuid, 11, 7, 0.0025, 900, 100);
  v_commit := public.commit_simulation_turn(v_tenant, p_user, (r ->> 'turnId')::uuid, v_version, v_state, 'active',
    p_evaluation, private.simulation_journey_view(p_user, v_tenant), p_pedagogy, '[]'::jsonb);
  return v_commit || jsonb_build_object('turnId', r ->> 'turnId');
end;
$$;

-- Section 1: the views of levels 1 and 2 and the journey are the same as before the migration.
do $$
begin
  perform pg_temp.check((select count(*) from level_three_before) = 2 and (select count(*) from level_three_after) = 2
    and not exists(select label, view from level_three_before except select label, view from level_three_after),
    'The view of a level 1 or 2 attempt changed');
  perform pg_temp.check(not exists(select journey from level_three_journey_before except select journey from level_three_journey_after),
    'The journey changed with the migration');
end $$;
\echo level-three-unchanged-verified

-- Section 2: the level 3 attempt still running ends as abandoned, its pending turn fails, and the rest stays.
do $$
begin
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = pg_temp.uid(201)
    and status = 'abandoned' and completed_at is not null and clock_paused), 'The unfinished level 3 attempt was not abandoned');
  perform pg_temp.check(exists(select 1 from public.simulation_turns where session_id = pg_temp.uid(201) and status = 'failed'),
    'The pending level 3 turn was not failed');
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = pg_temp.uid(103) and status = 'active'),
    'The unfinished level 2 attempt changed');
  perform pg_temp.check(exists(select 1 from public.user_journey where user_id = pg_temp.uid(5) and current_level = 3 and phase = 'simulation'),
    'The journey of the abandoned level 3 attempt changed');
end $$;
\echo level-three-abandon-verified

-- Section 3: the material keeps one text per level and company; the old rows stay at level 2.
do $$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_repeated boolean := false;
  v_out_of_range boolean := false;
begin
  perform pg_temp.check(exists(select 1 from public.level_two_material where tenant_id = v_tenant and level_id = 2),
    'The existing material did not keep level 2');
  insert into public.level_two_material(tenant_id, config_version, content, level_id) values (v_tenant, now(), '{"fixture":true}', 3);
  begin
    insert into public.level_two_material(tenant_id, config_version, content, level_id) values (v_tenant, now(), '{}', 3);
  exception when unique_violation then v_repeated := true;
  end;
  perform pg_temp.check(v_repeated, 'The same company accepted two level 3 materials');
  begin
    insert into public.level_two_material(tenant_id, config_version, content, level_id) values (v_tenant, now(), '{}', 4);
  exception when check_violation then v_out_of_range := true;
  end;
  perform pg_temp.check(v_out_of_range, 'Material accepted a level outside 2 and 3');
  perform pg_temp.check((select count(*) from public.level_two_material where tenant_id = v_tenant) = 2, 'Material rows are not one per level');
  perform pg_temp.check((select pg_get_constraintdef(oid) from pg_constraint where conname = 'ai_generation_attempts_activity_check')
    like '%level-three-material%', 'The activity check does not accept the level 3 material');
end $$;
\echo level-three-material-verified

-- Section 4: a new level 3 attempt waits for the opening. The same model may answer again once the
-- earlier call of the attempt is settled; level 1 keeps blocking it.
do $$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_user uuid := pg_temp.uid(14);
  v_session uuid := pg_temp.uid(301);
  v_control uuid := pg_temp.uid(15);
  v_control_session uuid := pg_temp.uid(303);
  a1 uuid := gen_random_uuid();
  a2 uuid := gen_random_uuid();
  a3 uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid();
  c2 uuid := gen_random_uuid();
  r jsonb;
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
    values (v_session, v_tenant, v_user, 3, 'simulation', 'active', 2, now(), false);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (v_session, v_user, v_tenant, '{}'::jsonb, '{}'::jsonb);
  perform pg_temp.check((select clock_paused from public.simulation_sessions where id = v_session), 'A new level 3 attempt does not wait for the opening');
  perform pg_temp.check(public.prepare_simulation_opening(v_tenant, v_user, v_session) ->> 'kind' = 'pending', 'The level 3 opening is not pending');

  r := public.admit_ai_attempt(v_tenant, v_user, a1, 'fixture-model', 'simulation', v_session, 60000);
  perform pg_temp.check((r ->> 'admitted')::boolean, 'The first level 3 call was refused: ' || r::text);
  r := public.admit_ai_attempt(v_tenant, v_user, a2, 'fixture-model', 'simulation', v_session, 60000);
  perform pg_temp.check(r ->> 'admitted' = 'false' and r ->> 'code' = 'ai-operation-active', 'A second call ran while the first one was active: ' || r::text);
  perform public.settle_ai_attempt(v_tenant, v_user, a1, 11, 7, 0.0025, 900, 100);
  r := public.admit_ai_attempt(v_tenant, v_user, a3, 'fixture-model', 'simulation', v_session, 60000);
  perform pg_temp.check(r ->> 'admitted' = 'true', 'A settled level 3 call blocked the same model: ' || r::text);
  perform public.settle_ai_attempt(v_tenant, v_user, a3, 11, 7, 0.0025, 900, 100);

  -- Control: a settled level 1 call still blocks the same model.
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
    values (v_control_session, v_tenant, v_control, 1, 'simulation', 'active', 2, now(), false);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (v_control_session, v_control, v_tenant, '{}'::jsonb, '{}'::jsonb);
  r := public.admit_ai_attempt(v_tenant, v_control, c1, 'fixture-model', 'simulation', v_control_session, 60000);
  perform pg_temp.check((r ->> 'admitted')::boolean, 'The first level 1 call was refused: ' || r::text);
  perform public.settle_ai_attempt(v_tenant, v_control, c1, 11, 7, 0.0025, 900, 100);
  r := public.admit_ai_attempt(v_tenant, v_control, c2, 'fixture-model', 'simulation', v_control_session, 60000);
  perform pg_temp.check(r ->> 'admitted' = 'false' and r ->> 'code' = 'ai-usage-pending', 'A settled level 1 call did not block the same model: ' || r::text);
end $$;
\echo level-three-admission-verified

-- Section 5: the opening is written once; the seller's message and diagnosis wait for it; level 4 stays refused.
do $$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_user uuid := pg_temp.uid(14);
  v_session uuid := pg_temp.uid(301);
  r jsonb;
begin
  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = v_session), 'Oi, tudo bem?', 'fixture-model', 60000, 'message');
  perform pg_temp.check(r ->> 'kind' = 'rejected' and r ->> 'code' = 'state-conflict', 'A level 3 message was accepted before the opening: ' || r::text);

  r := public.commit_simulation_opening(v_tenant, v_user, v_session,
    '{"name":"Bianca","role":"Gerente","disc":"S"}'::jsonb,
    jsonb_build_object('negotiation', pg_temp.negotiation_case()),
    '{"text":"Achei caro.","model":"fixture-model"}'::jsonb);
  perform pg_temp.check(r ->> 'kind' = 'opened', 'The level 3 opening was not written: ' || r::text);
  perform pg_temp.check(exists(select 1 from jsonb_array_elements(r #> '{attempt,messages}') m
    where m ->> 'role' = 'assistant' and m ->> 'content' = 'Achei caro.'), 'The lead opening is not the first message of the attempt');
  perform pg_temp.check(public.prepare_simulation_opening(v_tenant, v_user, v_session) ->> 'kind' = 'opened', 'A written opening is not reported as opened');

  r := public.reserve_simulation_turn(v_tenant, v_user, v_session, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = v_session), 'Ela precisa de algo.', 'fixture-model', 60000, 'diagnosis');
  perform pg_temp.check(r ->> 'kind' = 'rejected' and r ->> 'code' = 'state-conflict', 'A level 3 diagnosis turn was accepted');

  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused)
    values (pg_temp.uid(302), v_tenant, pg_temp.uid(16), 4, 'simulation', 'active', 2, now(), false);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (pg_temp.uid(302), pg_temp.uid(16), v_tenant, '{}'::jsonb, '{}'::jsonb);
  perform pg_temp.check(public.prepare_simulation_opening(v_tenant, pg_temp.uid(16), pg_temp.uid(302)) ->> 'code' = 'state-conflict',
    'Level 4 accepted the lead opening');
end $$;
\echo level-three-opening-verified

-- Section 6: after the opening the seller's message is reserved and committed, with the lead's line in the attempt.
do $$
declare
  v_user uuid := pg_temp.uid(14);
  v_session uuid := pg_temp.uid(301);
  r jsonb;
begin
  r := pg_temp.run_turn(v_session, v_user, 'message', 'Oi, tudo bem?', '{"leadReplyText":"Tudo bem, pode falar."}'::jsonb,
    pg_temp.negotiation_state('{"messages":1,"acknowledged":null,"told":{},"offeredIds":[],"mistakes":[],"notice":null,"convinced":null}'::jsonb));
  perform pg_temp.check(r ->> 'kind' = 'committed', 'A level 3 message was refused after the opening: ' || r::text);
end $$;
\echo level-three-reservation-verified

-- Section 7: the openings of the last three attempts of the level in play, most recent first, without the current one.
select pg_temp.new_session(pg_temp.uid(401), pg_temp.uid(6), 2, now() - interval '5 days', 'Abertura A');
select pg_temp.new_session(pg_temp.uid(402), pg_temp.uid(6), 2, now() - interval '4 days', 'Abertura B');
select pg_temp.new_session(pg_temp.uid(403), pg_temp.uid(6), 2, now() - interval '3 days', 'Abertura C');
select pg_temp.new_session(pg_temp.uid(404), pg_temp.uid(6), 2, now() - interval '2 days', 'Abertura D');
select pg_temp.new_session(pg_temp.uid(405), pg_temp.uid(6), 1, now() - interval '1 day', 'Abertura de nível 1');
select pg_temp.new_session(pg_temp.uid(407), pg_temp.uid(6), 2, now(), 'Abertura atual de nível 2');
select pg_temp.new_session(pg_temp.uid(411), pg_temp.uid(6), 3, now() - interval '4 days', 'Abertura L3 A');
select pg_temp.new_session(pg_temp.uid(412), pg_temp.uid(6), 3, now() - interval '1 day', 'Abertura L3 B');
select pg_temp.new_session(pg_temp.uid(413), pg_temp.uid(6), 3, now(), 'Abertura atual de nível 3');

do $$
declare
  v_tenant uuid := pg_temp.uid(1);
  v_user uuid := pg_temp.uid(6);
begin
  perform pg_temp.check(public.get_recent_lead_openings(v_tenant, v_user, pg_temp.uid(407)) = array['Abertura D', 'Abertura C', 'Abertura B'],
    'Level 2 openings are not the last three of level 2: ' || public.get_recent_lead_openings(v_tenant, v_user, pg_temp.uid(407))::text);
  perform pg_temp.check(public.get_recent_lead_openings(v_tenant, v_user, pg_temp.uid(413)) = array['Abertura L3 B', 'Abertura L3 A'],
    'Level 3 openings are not the last two of level 3: ' || public.get_recent_lead_openings(v_tenant, v_user, pg_temp.uid(413))::text);
end $$;
\echo level-three-recent-verified

rollback;
\echo level-three-verified
