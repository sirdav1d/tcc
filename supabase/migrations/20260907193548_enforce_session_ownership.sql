-- Containment for legacy preparation: insert only, then check the locked row.
-- The authenticated server derives p_user_id/p_tenant_id; clients cannot execute.
create function public.ensure_owned_simulation_session(
  p_session_id uuid,
  p_tenant_id uuid,
  p_user_id uuid,
  p_level_id integer,
  p_phase public.game_phase,
  p_current_patience integer,
  p_crm_state jsonb,
  p_attempt_seed text,
  p_persona_context jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session public.simulation_sessions%rowtype;
begin
  if not exists (
    select 1 from public.users where id = p_user_id and tenant_id = p_tenant_id
  ) then
    raise exception 'Invalid session';
  end if;

  insert into public.simulation_sessions (
    id, tenant_id, user_id, level_id, phase, patience_start, patience_current,
    status, crm_state, attempt_seed, persona_context
  ) values (
    p_session_id, p_tenant_id, p_user_id, p_level_id, p_phase,
    p_current_patience, p_current_patience, 'active',
    coalesce(p_crm_state, '{}'::jsonb), p_attempt_seed,
    coalesce(p_persona_context, '{}'::jsonb)
  ) on conflict (id) do nothing;

  select * into v_session
  from public.simulation_sessions
  where id = p_session_id
  for update;

  if not found
     or v_session.tenant_id is distinct from p_tenant_id
     or v_session.user_id is distinct from p_user_id
     or v_session.status is distinct from 'active' then
    raise exception 'Invalid session';
  end if;
end;
$$;

revoke all on function public.ensure_owned_simulation_session(
  uuid, uuid, uuid, integer, public.game_phase, integer, jsonb, text, jsonb
) from public, anon, authenticated;
grant execute on function public.ensure_owned_simulation_session(
  uuid, uuid, uuid, integer, public.game_phase, integer, jsonb, text, jsonb
) to service_role;

-- Defense in depth for all other writers, including service-role table updates.
create function public.prevent_simulation_session_reassignment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id
     or new.tenant_id is distinct from old.tenant_id then
    raise exception 'Invalid session';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_simulation_session_reassignment()
  from public, anon, authenticated;
grant execute on function public.prevent_simulation_session_reassignment()
  to service_role;

create trigger simulation_session_ownership_immutable
before update of user_id, tenant_id on public.simulation_sessions
for each row execute function public.prevent_simulation_session_reassignment();
