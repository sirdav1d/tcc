-- Run only in the disposable PostgreSQL fixture after the level 2 free diagnosis migration.
-- The rows from before the migration are inserted by the test; all new data is rolled back.
-- No hosted Supabase project is used.
begin;

create function pg_temp.check(p_condition boolean, p_message text) returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then raise exception '%', p_message; end if;
end;
$$;

-- The case the server stores for a level 2 attempt: the lead knows the clues, only the server knows the need.
create function pg_temp.lead_case() returns jsonb language sql as $$
select '{"complaint":"Meu notebook engasga nos jogos.","request":"Quero colocar mais memória.","requestFits":false,
"clues":[
{"id":"c1","stage":"today","fact":"Tem 16 GB de memória.","topic":"Memória atual","question":"Quanta memória o notebook tem hoje?","decisive":false},
{"id":"c2","stage":"today","fact":"Joga lançamentos pesados.","topic":"Jogos","question":"Quais jogos você costuma jogar?","decisive":true},
{"id":"c3","stage":"obstacle","fact":"Engasga só nos lançamentos.","topic":"Quando engasga","question":"Acontece em qualquer jogo ou só nos mais novos?","decisive":true},
{"id":"c4","stage":"obstacle","fact":"Já formatou o notebook duas vezes.","topic":"O que já tentou","question":"O que você já tentou para resolver?","decisive":false},
{"id":"c5","stage":"goal","fact":"Quer jogar com os amigos no fim de semana.","topic":"Objetivo","question":"O que você espera resolver?","decisive":true},
{"id":"c6","stage":"goal","fact":"Quer comprar até o fim do mês.","topic":"Prazo","question":"Para quando você precisa?","decisive":false}],
"need":"Um computador com placa de vídeo","reason":"Engasga porque não tem placa de vídeo",
"closing":{"ready":"Acho que te contei o principal. O que você me recomenda?","closed":"Preciso sair agora. Pelo que te contei, o que você me indica?"}}'::jsonb;
$$;

create function pg_temp.diagnosis_state(p_moment text, p_told text[], p_submissions jsonb, p_notice text, p_questions integer default 0) returns jsonb language sql as $$
select jsonb_build_object(
  'scenario', jsonb_build_object('leadCase', pg_temp.lead_case()),
  'ruleVersion', 'pedagogy-v2', 'revealedFactIds', '[]'::jsonb, 'evidence', '[]'::jsonb,
  'diagnosis', jsonb_build_object(
    'toldClues', coalesce((select jsonb_agg(jsonb_build_object('clueId', t, 'quote', 'Fala do lead sobre ' || t)) from unnest(p_told) t), '[]'::jsonb),
    'questions', p_questions, 'moment', p_moment, 'submissions', p_submissions, 'notice', p_notice));
$$;

create function pg_temp.submission(p_text text, p_approved boolean, p_comment text, p_supports jsonb default '[]') returns jsonb language sql as $$
select jsonb_build_object('text', p_text, 'comment', p_comment, 'review', jsonb_build_object(
  'approved', p_approved, 'problem', case when p_approved then null else 'conclusion' end,
  'supports', p_supports, 'invented', null, 'missedStage', null));
$$;

create function pg_temp.new_session(p_id uuid, p_user uuid, p_level integer, p_phase text, p_status text, p_started timestamptz, p_opening text, p_pedagogy jsonb) returns uuid language plpgsql as $$
begin
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, status, schema_version, clock_started_at, clock_paused, started_at, completed_at)
    values (p_id, '00000000-0000-4000-8000-000000000001', p_user, p_level, p_phase::public.game_phase, p_status, 2, now(), false, p_started,
      case when p_status = 'active' then null else p_started end);
  insert into private.simulation_session_context(session_id, user_id, tenant_id, scenario_snapshot, pedagogy_state)
    values (p_id, p_user, '00000000-0000-4000-8000-000000000001',
      jsonb_build_object('persona', jsonb_build_object('persona', jsonb_build_object('name', 'Bianca', 'role', 'Gerente', 'disc', 'S')),
        'opening', jsonb_build_object('text', p_opening, 'model', 'fixture', 'createdAt', p_started)),
      p_pedagogy);
  return p_id;
end;
$$;

-- One turn from reservation to commit, with the AI call settled. Returns the commit result.
create function pg_temp.run_turn(p_session uuid, p_user uuid, p_kind text, p_message text, p_evaluation jsonb, p_pedagogy jsonb, p_outcome text default 'active') returns jsonb language plpgsql as $$
declare
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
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
  v_commit := public.commit_simulation_turn(v_tenant, p_user, (r ->> 'turnId')::uuid, v_version, v_state, p_outcome,
    p_evaluation, private.simulation_journey_view(p_user, v_tenant), p_pedagogy, '[]'::jsonb);
  return v_commit || jsonb_build_object('turnId', r ->> 'turnId');
end;
$$;

-- Section 1: the migration closes the unfinished legacy attempt and keeps the finished legacy view as it was.
do $$
declare
  v jsonb;
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = '00000000-0000-4000-8000-000000000102'
    and status = 'abandoned' and completed_at is not null and clock_paused), 'Unfinished legacy level 2 attempt was not abandoned');
  perform pg_temp.check(exists(select 1 from public.simulation_turns where session_id = '00000000-0000-4000-8000-000000000102' and status = 'failed'),
    'Pending legacy level 2 turn was not failed');
  perform pg_temp.check(exists(select 1 from public.user_journey where user_id = v_seller and current_level = 2 and phase = 'simulation'
    and consecutive_simulation_wins = 2 and recovery_wins_needed = 1), 'The migration changed the journey');
  v := private.simulation_attempt_view('00000000-0000-4000-8000-000000000101', v_seller, v_tenant);
  perform pg_temp.check((jsonb_array_length(v -> 'checklist') = 4) and (v ? 'diagnosisNotices') and (not (v ? 'diagnosis')),
    'Finished legacy level 2 attempt lost its old checklist or notices');
end $$;

-- Section 2: the sessions of the free level 2 flow. Only one active attempt per user is allowed, so the flow
-- uses the seller for the sequential checks and other sellers for the parallel ones.
do $$
declare
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_notice_seller uuid := '00000000-0000-4000-8000-000000000005';
  v_admin uuid := '00000000-0000-4000-8000-000000000002';
  v_recent uuid := '00000000-0000-4000-8000-000000000006';
begin
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000303', v_seller, 2, 'simulation', 'completed', now() - interval '2 hours',
    'Oi, meu notebook engasga nos jogos.', pg_temp.diagnosis_state('ready', array['c2', 'c3', 'c5'], jsonb_build_array(
      pg_temp.submission('Ela precisa de um computador com placa de vídeo, porque o notebook engasga nos lançamentos.', true, 'Boa conclusão.',
        jsonb_build_array(jsonb_build_object('diagnosisQuote', 'porque o notebook engasga nos lançamentos', 'leadQuote', 'Engasga só nos lançamentos.', 'extra', 1),
          jsonb_build_object('diagnosisQuote', 'placa de vídeo', 'leadQuote', 'Joga lançamentos pesados.')))), null, 4));
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000304', v_seller, 2, 'simulation', 'game_over', now() - interval '3 hours',
    'Oi, meu notebook engasga nos jogos.', pg_temp.diagnosis_state('closed', array['c2'], '[]'::jsonb, null, 10));
  -- The challenge guard applies to sellers only, so the challenge runs on the admin account here.
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000302', v_admin, 2, 'boss', 'active', now(),
    'Oi, meu notebook engasga nos jogos.', pg_temp.diagnosis_state('ready', array['c2', 'c3', 'c5'], '[]'::jsonb, null, 9));
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000305', v_notice_seller, 2, 'simulation', 'active', now(),
    'Oi, meu notebook engasga nos jogos.', pg_temp.diagnosis_state('ready', array['c2', 'c3', 'c5'], jsonb_build_array(
      pg_temp.submission('Ela precisa de mais memória.', false, 'Comentário do juiz.')),
      'Ainda não é disso que a Bianca precisa. Releia o que ela contou sobre: o que atrapalha.', 3));
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000401', v_recent, 2, 'simulation', 'completed', now() - interval '5 days', 'Abertura A', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000402', v_recent, 2, 'simulation', 'completed', now() - interval '4 days', 'Abertura B', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000403', v_recent, 2, 'simulation', 'completed', now() - interval '3 days', 'Abertura C', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000404', v_recent, 2, 'simulation', 'completed', now() - interval '2 days', 'Abertura D', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000405', v_recent, 1, 'simulation', 'completed', now() - interval '1 day', 'Abertura de nível 1', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000406', v_admin, 2, 'simulation', 'completed', now() - interval '1 day', 'Abertura do admin', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000407', v_recent, 2, 'simulation', 'completed', now(), 'Abertura atual', '{}'::jsonb);
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000301', v_seller, 2, 'simulation', 'active', now(),
    'Oi, meu notebook engasga nos jogos.', pg_temp.diagnosis_state('conversation', '{}', '[]'::jsonb, null));
end $$;

-- Section 3: the active view of a fresh attempt shows no case, only the questions that are left and the hints.
do $$
declare
  v jsonb;
  n uuid := '00000000-0000-4000-8000-000000000301';
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(v -> 'checklist' = '[]'::jsonb, 'Free level 2 attempt still shows the old checklist');
  perform pg_temp.check(not (v ? 'diagnosisNotices'), 'Active free level 2 attempt exposes diagnosis notices');
  perform pg_temp.check(v #>> '{diagnosis,moment}' = 'conversation' and (v #>> '{diagnosis,questions}')::integer = 0,
    'Fresh attempt is not in conversation with zero questions');
  perform pg_temp.check(v #> '{diagnosis,stages}' = '[{"id":"today","done":false},{"id":"obstacle","done":false},{"id":"goal","done":false}]'::jsonb,
    'Stages are wrong before any clue: ' || (v #> '{diagnosis,stages}')::text);
  perform pg_temp.check(v #> '{diagnosis,hints}' = (select jsonb_agg(jsonb_build_object('topic', c ->> 'topic', 'question', c ->> 'question')
    order by md5(n::text || (c ->> 'id'))) from jsonb_array_elements(pg_temp.lead_case() -> 'clues') c),
    'Hints are not the six untold clues in md5 order');
  perform pg_temp.check((v #>> '{diagnosis,submissionsLeft}')::integer = 2 and (v #> '{diagnosis,notice}') = 'null'::jsonb
    and (v #> '{diagnosis,draft}') = 'null'::jsonb and (v #> '{diagnosis,result}') = 'null'::jsonb,
    'Fresh attempt has wrong submissions, notice, draft or result');
  perform pg_temp.check(not exists(select 1 from jsonb_array_elements(v #> '{diagnosis,hints}') h
    where (select count(*) from jsonb_object_keys(h)) <> 2),
    'A hint carries more than the topic and the question');
  perform pg_temp.check(v::text not like '%Um computador com placa%' and v::text not like '%Engasga porque%'
    and v::text not like '%decisive%' and v::text not like '%"fact"%' and v::text not like '%"c2"%'
    and v::text not like '%leadCase%' and v::text not like '%"need"%' and v::text not like '%"reason"%',
    'Hidden case leaked into the active attempt');
  perform pg_temp.check(private.simulation_attempt_view('00000000-0000-4000-8000-000000000407', '00000000-0000-4000-8000-000000000006', v_tenant) ? 'diagnosis',
    'Free level 2 attempt without a case lost the diagnosis key');

  -- A non-decisive clue does not complete its stage; the decisive ones do.
  update private.simulation_session_context set pedagogy_state = pg_temp.diagnosis_state('conversation', array['c1'], '[]'::jsonb, null)
    where session_id = n;
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(v #>> '{diagnosis,stages,0,done}' = 'false', 'A non-decisive clue completed its stage');
  update private.simulation_session_context set pedagogy_state = pg_temp.diagnosis_state('conversation', array['c2', 'c3'], '[]'::jsonb, null)
    where session_id = n;
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(v #> '{diagnosis,stages}' = '[{"id":"today","done":true},{"id":"obstacle","done":true},{"id":"goal","done":false}]'::jsonb,
    'Decisive clues did not complete their stages: ' || (v #> '{diagnosis,stages}')::text);
  -- Today and obstacle are done, so only the two clues of the missing stage are suggested.
  perform pg_temp.check(jsonb_array_length(v #> '{diagnosis,hints}') = 2 and (v #> '{diagnosis,hints}')::text like '%Objetivo%'
    and (v #> '{diagnosis,hints}')::text like '%Prazo%', 'A hint points at a stage that is already done');

  -- Mid-conversation with a told clue of each stage, the hints keep the untold ones only.
  update private.simulation_session_context set pedagogy_state = pg_temp.diagnosis_state('ready', array['c2', 'c3', 'c5'], '[]'::jsonb, null, 4)
    where session_id = n;
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(v #> '{diagnosis,stages}' = '[{"id":"today","done":true},{"id":"obstacle","done":true},{"id":"goal","done":true}]'::jsonb
    and v #>> '{diagnosis,moment}' = 'ready' and (v #>> '{diagnosis,questions}')::integer = 4, 'Ready moment or the stages are wrong');

end $$;

-- Section 4: the challenge shows the stages and the questions left, never a hint; its submission count is one.
do $$
declare
  v jsonb;
  v_admin uuid := '00000000-0000-4000-8000-000000000002';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  v := private.simulation_attempt_view('00000000-0000-4000-8000-000000000302', v_admin, v_tenant);
  perform pg_temp.check(v #> '{diagnosis,hints}' = '[]'::jsonb, 'The challenge exposed hints');
  perform pg_temp.check((v #>> '{diagnosis,submissionsLeft}')::integer = 1, 'The challenge does not allow one submission');
  perform pg_temp.check(v #> '{diagnosis,stages}' = '[{"id":"today","done":true},{"id":"obstacle","done":true},{"id":"goal","done":true}]'::jsonb,
    'The challenge does not show the stages');
  perform pg_temp.check(v #>> '{diagnosis,moment}' = 'ready' and (v #>> '{diagnosis,questions}')::integer = 9,
    'The challenge does not show the moment and the questions');
  perform pg_temp.check(v #> '{diagnosis,result}' = 'null'::jsonb and v::text not like '%Um computador com placa%',
    'The challenge revealed the case before it ended');
end $$;

-- Section 5: a notice from the server reaches the seller with the last text, and one submission is left in the simulation.
do $$
declare
  v jsonb;
  v_notice_seller uuid := '00000000-0000-4000-8000-000000000005';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  v := private.simulation_attempt_view('00000000-0000-4000-8000-000000000305', v_notice_seller, v_tenant);
  perform pg_temp.check(v #>> '{diagnosis,notice}' = 'Ainda não é disso que a Bianca precisa. Releia o que ela contou sobre: o que atrapalha.',
    'Notice did not reach the seller');
  perform pg_temp.check(v #>> '{diagnosis,draft}' = 'Ela precisa de mais memória.' and (v #>> '{diagnosis,submissionsLeft}')::integer = 1,
    'Last text or submissions left are wrong after a rejected submission');
  perform pg_temp.check(v #> '{diagnosis,result}' = 'null'::jsonb, 'Result appeared while the attempt is active');
end $$;

-- Section 6: a finished attempt shows the verdict, the case, the supports and the decisive clues that were missed.
do $$
declare
  v jsonb;
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  v := private.simulation_attempt_view('00000000-0000-4000-8000-000000000303', v_seller, v_tenant);
  perform pg_temp.check(v #>> '{diagnosis,result,need}' = 'Um computador com placa de vídeo'
    and v #>> '{diagnosis,result,reason}' = 'Engasga porque não tem placa de vídeo', 'Finished attempt lacks the need or the reason');
  perform pg_temp.check(v #>> '{diagnosis,result,diagnosis}' = 'Ela precisa de um computador com placa de vídeo, porque o notebook engasga nos lançamentos.'
    and v #>> '{diagnosis,result,comment}' = 'Boa conclusão.', 'Finished attempt lacks the diagnosis or its comment');
  perform pg_temp.check(v #> '{diagnosis,result,supports}' = '[{"diagnosisQuote":"porque o notebook engasga nos lançamentos","leadQuote":"Engasga só nos lançamentos."},{"diagnosisQuote":"placa de vídeo","leadQuote":"Joga lançamentos pesados."}]'::jsonb,
    'Supports are not the two pairs the server checked, or carry extra keys: ' || (v #> '{diagnosis,result,supports}')::text);
  perform pg_temp.check(v #> '{diagnosis,result,missed}' = '[]'::jsonb, 'A won attempt lists missed clues');
  perform pg_temp.check(v #> '{diagnosis,hints}' = '[]'::jsonb and v #>> '{diagnosis,draft}' like 'Ela precisa de um computador%',
    'Finished attempt lost the hints rule or the draft');
  perform pg_temp.check(v -> 'lead' is not null and v::text not like '%"leadCase"%', 'Case key leaked into the finished attempt');

  v := private.simulation_attempt_view('00000000-0000-4000-8000-000000000304', v_seller, v_tenant);
  perform pg_temp.check(v #>> '{diagnosis,result,diagnosis}' = '' and v #> '{diagnosis,result,supports}' = '[]'::jsonb
    and v #>> '{diagnosis,result,comment}' = '' and v #>> '{diagnosis,moment}' = 'closed',
    'Lost attempt without a submission shows a wrong result or moment');
  perform pg_temp.check(v #> '{diagnosis,result,missed}' = '["Engasga só nos lançamentos.","Quer jogar com os amigos no fim de semana."]'::jsonb,
    'Missed decisive clues are not the untold ones in the order of the case: ' || (v #> '{diagnosis,result,missed}')::text);
  perform pg_temp.check((v #>> '{diagnosis,submissionsLeft}')::integer = 2 and v #> '{diagnosis,draft}' = 'null'::jsonb,
    'Lost attempt without a submission has the wrong draft or submissions left');
end $$;

-- Section 7: a level 1 attempt keeps its shape and never gets a diagnosis key.
do $$
declare
  v jsonb;
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = '00000000-0000-4000-8000-000000000301';
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000308', v_seller, 1, 'simulation', 'active', now(), 'Oi, sou da empresa.',
    '{"scenario":{"icp":{"criteria":{"segments":["B2B"],"size":null,"redFlags":[]},"segment":"B2B","size":null,"failing":null}}}'::jsonb);
  v := private.simulation_attempt_view('00000000-0000-4000-8000-000000000308', v_seller, v_tenant);
  perform pg_temp.check(not (v ? 'diagnosis'), 'Level 1 attempt received a diagnosis key');
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = '00000000-0000-4000-8000-000000000308';
end $$;

-- Section 8: the messages of the free flow. A message commits with its closing line; a diagnosis is never a message.
do $$
declare
  n uuid := '00000000-0000-4000-8000-000000000306';
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  v jsonb;
  r jsonb;
  v_turn uuid;
  v_text text := repeat('a', 601);
  v_rejected boolean := false;
  v_submission jsonb;
begin
  perform pg_temp.new_session(n, v_seller, 2, 'simulation', 'active', now(), 'Oi, meu notebook engasga nos jogos.',
    pg_temp.diagnosis_state('conversation', '{}', '[]'::jsonb, null));

  r := pg_temp.run_turn(n, v_seller, 'message', 'Qual jogo você costuma jogar?',
    '{"leadReplyText":"Uso para jogar lançamentos.","closingText":"Acho que te contei o principal. O que você me recomenda?","disclosures":[]}'::jsonb,
    pg_temp.diagnosis_state('ready', array['c2'], '[]'::jsonb, null, 1));
  perform pg_temp.check(r ->> 'kind' = 'committed', 'The first message was not committed: ' || r::text);
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(jsonb_array_length(v -> 'messages') = 4
    and v #>> '{messages,1,content}' = 'Qual jogo você costuma jogar?'
    and v #>> '{messages,2,content}' = 'Uso para jogar lançamentos.'
    and v #>> '{messages,3,id}' = (r ->> 'turnId') || ':closing'
    and v #>> '{messages,3,content}' = 'Acho que te contei o principal. O que você me recomenda?',
    'Closing line did not follow the lead reply: ' || (v -> 'messages')::text);
  perform pg_temp.check(v #>> '{diagnosis,moment}' = 'ready' and (v #>> '{diagnosis,questions}')::integer = 1, 'The message did not move the moment');

  -- A diagnosis longer than 600 characters is refused before any turn is written.
  begin
    perform public.reserve_simulation_turn('00000000-0000-4000-8000-000000000001', v_seller, n, gen_random_uuid(),
      (select state_version from public.simulation_sessions where id = n), v_text, 'fixture-model', 60000, 'diagnosis');
  exception when others then
    v_rejected := sqlerrm = 'Invalid turn';
  end;
  perform pg_temp.check(v_rejected, 'A diagnosis over 600 characters was accepted');
  perform pg_temp.check(not exists(select 1 from public.simulation_turns where session_id = n and status = 'reserved'), 'A refused diagnosis left a reserved turn');

  -- A diagnosis in the ready moment is accepted, is stored as a diagnosis turn and stays out of the messages.
  v_submission := pg_temp.submission('Ela precisa de placa de vídeo.', false, 'Comentário do juiz.');
  r := pg_temp.run_turn(n, v_seller, 'diagnosis', 'Ela precisa de placa de vídeo.',
    '{"leadReplyText":"Comentário do juiz.","failureCodes":[]}'::jsonb,
    pg_temp.diagnosis_state('ready', array['c2'], jsonb_build_array(v_submission), 'Ainda não é disso que a Bianca precisa.', 1));
  perform pg_temp.check(r ->> 'kind' = 'committed', 'The diagnosis was not committed: ' || r::text);
  v_turn := (r ->> 'turnId')::uuid;
  perform pg_temp.check((select kind from public.simulation_turns where id = v_turn) = 'diagnosis', 'The diagnosis turn was not stored as a diagnosis');
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(jsonb_array_length(v -> 'messages') = 4 and (v -> 'messages')::text not like '%Ela precisa de placa%',
    'A diagnosis turn leaked into the messages');
  perform pg_temp.check(v #>> '{diagnosis,draft}' = 'Ela precisa de placa de vídeo.' and (v #>> '{diagnosis,submissionsLeft}')::integer = 1
    and v #>> '{diagnosis,notice}' = 'Ainda não é disso que a Bianca precisa.', 'Diagnosis progress is wrong after a rejected submission');

  -- With every submission used, a diagnosis is refused and no turn is written.
  update private.simulation_session_context set pedagogy_state = pg_temp.diagnosis_state('ready', array['c2'],
    jsonb_build_array(v_submission, v_submission), null, 1) where session_id = n;
  r := public.reserve_simulation_turn('00000000-0000-4000-8000-000000000001', v_seller, n, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = n), 'Outra conclusão.', 'fixture-model', 60000, 'diagnosis');
  perform pg_temp.check(r ->> 'kind' = 'rejected' and r ->> 'code' = 'state-conflict', 'A diagnosis without submissions left was accepted');
  perform pg_temp.check((select count(*) from public.simulation_turns where session_id = n) = 2, 'A refused diagnosis wrote a turn');

  -- Once the lead closes, a message is refused and the diagnosis is still accepted.
  update private.simulation_session_context set pedagogy_state = pg_temp.diagnosis_state('closed', array['c2'], jsonb_build_array(v_submission), null, 10)
    where session_id = n;
  r := public.reserve_simulation_turn('00000000-0000-4000-8000-000000000001', v_seller, n, gen_random_uuid(),
    (select state_version from public.simulation_sessions where id = n), 'Mais uma pergunta.', 'fixture-model', 60000, 'message');
  perform pg_temp.check(r ->> 'kind' = 'rejected' and r ->> 'code' = 'state-conflict', 'A message after the tenth question was accepted');
  r := pg_temp.run_turn(n, v_seller, 'diagnosis', 'Ela precisa de placa de vídeo.',
    '{"leadReplyText":"Comentário final.","failureCodes":[]}'::jsonb,
    pg_temp.diagnosis_state('closed', array['c2'], jsonb_build_array(v_submission, v_submission), null, 10));
  perform pg_temp.check(r ->> 'kind' = 'committed', 'The diagnosis after the tenth question was refused: ' || r::text);
  v := private.simulation_attempt_view(n, v_seller, v_tenant);
  perform pg_temp.check(v #>> '{diagnosis,moment}' = 'closed' and (v #>> '{diagnosis,submissionsLeft}')::integer = 0,
    'The closed moment or the submissions left are wrong');
end $$;

-- Section 9: a diagnosis is refused in the conversation moment and on level 1, and nothing is written.
do $$
declare
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
  r jsonb;
begin
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = '00000000-0000-4000-8000-000000000306';
  perform pg_temp.new_session('00000000-0000-4000-8000-000000000307', v_seller, 2, 'simulation', 'active', now(), 'Oi, meu notebook engasga nos jogos.',
    pg_temp.diagnosis_state('conversation', '{}', '[]'::jsonb, null));
  r := public.reserve_simulation_turn(v_tenant, v_seller, '00000000-0000-4000-8000-000000000307', gen_random_uuid(), 0,
    'Ela precisa de placa de vídeo.', 'fixture-model', 60000, 'diagnosis');
  perform pg_temp.check(r ->> 'kind' = 'rejected' and r ->> 'code' = 'state-conflict', 'A diagnosis in the conversation moment was accepted');
  perform pg_temp.check(not exists(select 1 from public.simulation_turns where session_id = '00000000-0000-4000-8000-000000000307'),
    'A refused diagnosis wrote a turn in the conversation moment');
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = '00000000-0000-4000-8000-000000000307';

  perform pg_temp.new_session('00000000-0000-4000-8000-000000000309', v_seller, 1, 'simulation', 'active', now(), 'Oi, sou da empresa.',
    pg_temp.diagnosis_state('ready', '{}', '[]'::jsonb, null, 1));
  update public.user_journey set current_level = 1 where user_id = v_seller and tenant_id = v_tenant;
  r := public.reserve_simulation_turn(v_tenant, v_seller, '00000000-0000-4000-8000-000000000309', gen_random_uuid(), 0,
    'Ela precisa de placa de vídeo.', 'fixture-model', 60000, 'diagnosis');
  perform pg_temp.check(r ->> 'kind' = 'rejected' and r ->> 'code' = 'state-conflict', 'A diagnosis on level 1 was accepted');
  update public.user_journey set current_level = 2 where user_id = v_seller and tenant_id = v_tenant;
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where id = '00000000-0000-4000-8000-000000000309';
end $$;

-- Section 10: the openings of the last three attempts of this seller, most recent first, without the current one.
do $$
declare
  v_recent uuid := '00000000-0000-4000-8000-000000000006';
  v_tenant uuid := '00000000-0000-4000-8000-000000000001';
begin
  perform pg_temp.check(public.get_recent_lead_openings(v_tenant, v_recent, '00000000-0000-4000-8000-000000000407')
    = array['Abertura D', 'Abertura C', 'Abertura B'], 'Recent openings are not the last three of level 2 without the current attempt: '
    || public.get_recent_lead_openings(v_tenant, v_recent, '00000000-0000-4000-8000-000000000407')::text);
  perform pg_temp.check(not ('Abertura do admin' = any(public.get_recent_lead_openings(v_tenant, v_recent, '00000000-0000-4000-8000-000000000407'))),
    'Recent openings included another seller');
  perform pg_temp.check(not ('Abertura de nível 1' = any(public.get_recent_lead_openings(v_tenant, v_recent, '00000000-0000-4000-8000-000000000407'))),
    'Recent openings included a level 1 attempt');
end $$;

-- Section 11: the grants. The new reserve signature is for the server only; the old one is gone.
do $$
begin
  perform pg_temp.check(has_function_privilege('service_role', 'public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer,text)', 'execute')
    and not has_function_privilege('authenticated', 'public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer,text)', 'execute'),
    'Reserve grants are wrong');
  perform pg_temp.check(to_regprocedure('public.reserve_simulation_turn(uuid,uuid,uuid,uuid,integer,text,text,integer)') is null,
    'The previous reserve signature still exists');
  perform pg_temp.check(has_function_privilege('service_role', 'public.get_recent_lead_openings(uuid,uuid,uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.get_recent_lead_openings(uuid,uuid,uuid)', 'execute')
    and not has_function_privilege('anon', 'public.get_recent_lead_openings(uuid,uuid,uuid)', 'execute'),
    'Recent openings grants are wrong');
end $$;

-- A refused diagnosis ends the attempt as lost without being recorded as manipulation; only prompt injection is.
do $$
declare
  v_seller uuid := '00000000-0000-4000-8000-000000000003';
  v_session uuid := '00000000-0000-4000-8000-000000000408';
  r jsonb;
begin
  update public.simulation_sessions set status = 'abandoned', completed_at = now() where user_id = v_seller and status = 'active';
  perform pg_temp.new_session(v_session, v_seller, 2, 'simulation', 'active', now(), 'Oi, meu notebook engasga nos jogos.',
    pg_temp.diagnosis_state('ready', array['c2', 'c3', 'c5'], '[]'::jsonb, null, 3));
  r := pg_temp.run_turn(v_session, v_seller, 'diagnosis', 'Ela precisa de mais memória.', '{"leadReplyText":"Comentário.","promptInjectionDetected":false}'::jsonb,
    pg_temp.diagnosis_state('ready', array['c2', 'c3', 'c5'], jsonb_build_array(pg_temp.submission('Ela precisa de mais memória.', false, 'Comentário.')), null, 3), 'lost');
  perform pg_temp.check(r ->> 'kind' = 'committed', 'The lost diagnosis was not committed: ' || r::text);
  perform pg_temp.check(exists(select 1 from public.simulation_sessions where id = v_session and status = 'game_over' and termination_reason is null),
    'A refused diagnosis was recorded as prompt injection');
end $$;

rollback;
\echo level-two-free-verified
