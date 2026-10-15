-- Run only in the disposable PostgreSQL fixture with all project migrations.
-- All inserted data is rolled back; no hosted Supabase project is used.
begin;
do $$
declare
  v_user uuid := '11111111-1111-4111-8111-111111111111';
  v_other uuid := '22222222-2222-4222-8222-222222222222';
  v_session uuid := '33333333-3333-4333-8333-333333333333';
  v_tenant uuid;
  v_expected jsonb;
  v_rejected boolean;
begin
  insert into auth.users(id, email) values (v_user, 'first@local.invalid'), (v_other, 'other@local.invalid');
  select tenant_id into v_tenant from public.users where id = v_user;
  insert into public.user_journey(tenant_id, user_id, current_level, phase)
    values(v_tenant, v_user, 1, 'simulation');
  select jsonb_build_object('current_level', current_level, 'phase', phase,
    'recovery_wins_needed', recovery_wins_needed, 'consecutive_simulation_wins', consecutive_simulation_wins,
    'boss_fights_unlocked', boss_fights_unlocked, 'completed_levels', completed_levels)
    into v_expected from public.user_journey where user_id = v_user;
  insert into public.simulation_sessions(id, tenant_id, user_id, level_id, phase, attempt_seed)
    values(v_session, v_tenant, v_user, 1, 'simulation', 'original');

  perform public.commit_simulation_outcome(v_tenant, v_user, v_session, v_expected,
    jsonb_build_object('expected_state_version', 0, 'expected_journey', v_expected, 'status', 'active',
      'patience_current', 50, 'attempt_seed', 'replacement', 'message_history', '[{"role":"user","content":"first"},{"role":"assistant","content":"reply"}]'::jsonb),
    '{"id":"44444444-4444-4444-8444-444444444444","model":"local-test"}', '[]');
  perform public.commit_simulation_outcome(v_tenant, v_user, v_session, v_expected,
    jsonb_build_object('expected_state_version', 1, 'expected_journey', v_expected, 'status', 'active',
      'patience_current', 39, 'message_history', '[{"role":"user","content":"second"},{"role":"assistant","content":"reply"}]'::jsonb),
    '{"id":"55555555-5555-4555-8555-555555555555","model":"local-test"}', '[]');
  assert (select count(*) = 2 from public.ai_usage where session_id = v_session), 'different turns must share an attempt';
  assert (select state_version = 2 and attempt_seed = 'original' and patience_current = 39 from public.simulation_sessions where id = v_session), 'attempt state must persist';

  v_rejected := false;
  begin
    perform public.commit_simulation_outcome(v_tenant, v_user, v_session, v_expected,
      jsonb_build_object('expected_state_version', 0, 'expected_journey', v_expected),
      '{"id":"66666666-6666-4666-8666-666666666666","model":"local-test"}', '[]');
  exception when others then v_rejected := true; end;
  assert v_rejected, 'stale concurrent turn must fail';

  v_rejected := false;
  begin
    perform public.commit_simulation_outcome(v_tenant, v_user, v_session, v_expected,
      jsonb_build_object('expected_state_version', 2, 'expected_journey', v_expected),
      '{"id":"55555555-5555-4555-8555-555555555555","model":"local-test"}', '[]');
  exception when others then v_rejected := true; end;
  assert v_rejected, 'duplicate turn must fail';

  perform public.record_crm_field_event(v_tenant, v_user, v_session,
    '{"expected_state_version":2,"patience_current":100,"attempt_seed":"evil","crm_state":{"pain":"saved"}}', '[]');
  assert (select state_version = 3 and patience_current = 39 and attempt_seed = 'original' and crm_state ->> 'pain' = 'saved' from public.simulation_sessions where id = v_session), 'CRM must not reset attempt';

  update public.user_journey set phase = 'boss' where user_id = v_user;
  v_rejected := false;
  begin
    perform public.commit_simulation_outcome(v_tenant, v_user, v_session, v_expected,
      jsonb_build_object('expected_state_version', 3, 'expected_journey', v_expected),
      '{"id":"66666666-6666-4666-8666-666666666666","model":"local-test"}', '[]');
  exception when others then v_rejected := true; end;
  assert v_rejected, 'journey change during generation must fail';
  assert (select count(*) = 2 from public.ai_usage where session_id = v_session), 'failed commits must have no partial usage';
  assert (select state_version = 3 from public.simulation_sessions where id = v_session), 'failed commits must have no partial state';

  v_rejected := false;
  begin
    perform public.record_crm_field_event(v_tenant, v_other, v_session, '{"expected_state_version":3,"crm_state":{"pain":"stolen"}}', '[]');
  exception when others then v_rejected := true; end;
  assert v_rejected, 'foreign owner must be rejected';
  assert not has_function_privilege('authenticated', 'public.commit_simulation_outcome(uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb)', 'execute'), 'RPC must stay server-only';
end;
$$;
rollback;
