-- Structured ICP criteria used by the level 1 simulation scenario.

-- Section 1: column and format check.
create or replace function private.is_valid_icp_criteria(p_criteria jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_segments jsonb;
  v_size jsonb;
  v_flags jsonb;
begin
  if p_criteria is null then
    return true;
  end if;
  if jsonb_typeof(p_criteria) <> 'object' then
    return false;
  end if;

  v_segments := p_criteria -> 'segments';
  if jsonb_typeof(v_segments) is distinct from 'array'
    or jsonb_array_length(v_segments) not between 1 and 2
    or exists (
      select 1 from jsonb_array_elements(v_segments) e
      where jsonb_typeof(e) is distinct from 'string' or e #>> '{}' not in ('B2B', 'B2C')
    )
    or (select count(distinct e) from jsonb_array_elements(v_segments) e)
      <> jsonb_array_length(v_segments) then
    return false;
  end if;

  if not p_criteria ? 'size' then
    return false;
  end if;
  v_size := p_criteria -> 'size';
  if jsonb_typeof(v_size) <> 'null' then
    if jsonb_typeof(v_size) <> 'object'
      or jsonb_typeof(v_size -> 'label') is distinct from 'string'
      or char_length(v_size ->> 'label') not between 2 and 60
      or jsonb_typeof(v_size -> 'minimum') is distinct from 'number'
      or (v_size ->> 'minimum')::numeric <> trunc((v_size ->> 'minimum')::numeric)
      or (v_size ->> 'minimum')::numeric <= 0 then
      return false;
    end if;
  end if;

  v_flags := p_criteria -> 'redFlags';
  if jsonb_typeof(v_flags) is distinct from 'array'
    or jsonb_array_length(v_flags) > 3
    or exists (
      select 1 from jsonb_array_elements(v_flags) e
      where jsonb_typeof(e) is distinct from 'string' or char_length(e #>> '{}') not between 2 and 160
    ) then
    return false;
  end if;

  return true;
end;
$$;

alter table public.tenant_config add column icp_criteria jsonb;
alter table public.tenant_config add constraint tenant_config_icp_criteria_valid
  check (private.is_valid_icp_criteria(icp_criteria));

-- Section 2: tenant configuration save persists the criteria.
create or replace function public.save_tenant_config_with_audit(
  p_tenant_id uuid,
  p_user_id uuid,
  p_config jsonb
)
returns table(config jsonb, audit_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous jsonb;
  v_config public.tenant_config%rowtype;
  v_audit_id uuid;
begin
  if not exists (
    select 1
    from public.users
    where id = p_user_id
      and tenant_id = p_tenant_id
      and role = 'admin'
  ) then
    raise exception 'O usuário não administra o tenant informado.';
  end if;

  select to_jsonb(tenant_config)
  into v_previous
  from public.tenant_config
  where tenant_id = p_tenant_id;

  insert into public.tenant_config (
    tenant_id,
    sales_framework,
    ideal_customer_profile,
    product_pain_points,
    common_objections,
    average_ticket,
    market,
    decision_criteria,
    icp_criteria
  )
  values (
    p_tenant_id,
    p_config ->> 'sales_framework',
    p_config ->> 'ideal_customer_profile',
    p_config -> 'product_pain_points',
    p_config -> 'common_objections',
    (p_config ->> 'average_ticket')::numeric,
    p_config ->> 'market',
    p_config -> 'decision_criteria',
    nullif(p_config -> 'icp_criteria', 'null'::jsonb)
  )
  on conflict (tenant_id) do update
  set sales_framework = excluded.sales_framework,
      ideal_customer_profile = excluded.ideal_customer_profile,
      product_pain_points = excluded.product_pain_points,
      common_objections = excluded.common_objections,
      average_ticket = excluded.average_ticket,
      market = excluded.market,
      decision_criteria = excluded.decision_criteria,
      icp_criteria = excluded.icp_criteria
  returning * into v_config;

  insert into public.tenant_config_audit (
    tenant_id,
    user_id,
    previous_config,
    next_config
  )
  values (
    p_tenant_id,
    p_user_id,
    v_previous,
    to_jsonb(v_config)
  )
  returning id into v_audit_id;

  return query select to_jsonb(v_config), v_audit_id;
end;
$$;

revoke all on function public.save_tenant_config_with_audit(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_tenant_config_with_audit(uuid, uuid, jsonb)
  to service_role;

-- Section 3: scenario snapshot carries the criteria; level 1 requires them.
create or replace function private.attach_icp_criteria_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_icp jsonb;
  v_session public.simulation_sessions%rowtype;
begin
  select * into v_session
  from public.simulation_sessions
  where id = new.session_id;

  select icp_criteria into v_icp
  from public.tenant_config
  where tenant_id = new.tenant_id;

  if v_session.level_id = 1 and v_session.phase in ('simulation', 'boss') and v_icp is null then
    raise exception 'Missing ICP criteria';
  end if;

  if jsonb_typeof(new.scenario_snapshot -> 'tenantConfig') = 'object' then
    new.scenario_snapshot := jsonb_set(
      new.scenario_snapshot,
      '{tenantConfig,icpCriteria}',
      coalesce(v_icp, 'null'::jsonb)
    );
  end if;
  return new;
end;
$$;

revoke all on function private.attach_icp_criteria_snapshot() from public, anon, authenticated;

create trigger attach_icp_criteria_snapshot
  before insert on private.simulation_session_context
  for each row execute function private.attach_icp_criteria_snapshot();

-- Level 1 asks the same model to classify and then to reply on one turn, so the reply
-- admission only requires that the previous invocation of the turn was settled.
create function public.admit_simulation_reply(p_tenant_id uuid,p_user_id uuid,p_turn_id uuid,p_attempt_id uuid,p_model text,p_lease_ms integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.simulation_turns%rowtype; decision jsonb;
begin
 perform 1 from public.users where id=p_user_id and tenant_id=p_tenant_id for no key update;
 if not found then raise exception 'Invalid actor'; end if;
 select * into t from public.simulation_turns where id=p_turn_id and user_id=p_user_id and tenant_id=p_tenant_id for update;
 if not found or t.status<>'reserved' or p_lease_ms is null or p_lease_ms not between 1 and 60000 then raise exception 'Invalid turn'; end if;
 if exists(select 1 from public.ai_generation_attempts where related_turn_id=t.id and state<>'settled') then raise exception 'Previous invocation not settled'; end if;
 decision=private.ai_admission_decision(p_tenant_id,p_user_id,p_attempt_id);
 if not (decision->>'admitted')::boolean then return decision; end if;
 insert into public.ai_generation_attempts(id,user_id,tenant_id,related_session_id,related_turn_id,model,activity,expires_at)
 values(p_attempt_id,p_user_id,p_tenant_id,t.session_id,t.id,p_model,'simulation',now()+p_lease_ms*interval '1 millisecond');
 update public.simulation_turns set expires_at=now()+p_lease_ms*interval '1 millisecond' where id=t.id;
 return decision;
end;
$$;

revoke all on function public.admit_simulation_reply(uuid,uuid,uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.admit_simulation_reply(uuid,uuid,uuid,uuid,text,integer) to service_role;
