-- Company offer conditions (warranty, instalments, delivery) that level 3 plays with.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Section 1: column and format check, up to 8 texts of 3 to 120 characters.
create or replace function private.is_valid_offer_conditions(p_conditions jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(p_conditions) is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(p_conditions) > 8 then
    return false;
  end if;

  return not exists (
    select 1 from jsonb_array_elements(p_conditions) e
    where jsonb_typeof(e) is distinct from 'string' or char_length(e #>> '{}') not between 3 and 120
  );
end;
$$;

alter table public.tenant_config add column offer_conditions jsonb not null default '[]'::jsonb;
alter table public.tenant_config add constraint tenant_config_offer_conditions_valid
  check (private.is_valid_offer_conditions(offer_conditions));

-- Section 2: tenant configuration save persists the conditions; a save without the key keeps them.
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
    icp_criteria,
    offer_conditions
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
    nullif(p_config -> 'icp_criteria', 'null'::jsonb),
    coalesce(p_config -> 'offer_conditions', '[]'::jsonb)
  )
  on conflict (tenant_id) do update
  set sales_framework = excluded.sales_framework,
      ideal_customer_profile = excluded.ideal_customer_profile,
      product_pain_points = excluded.product_pain_points,
      common_objections = excluded.common_objections,
      average_ticket = excluded.average_ticket,
      market = excluded.market,
      decision_criteria = excluded.decision_criteria,
      icp_criteria = excluded.icp_criteria,
      offer_conditions = case
        when p_config ? 'offer_conditions' then excluded.offer_conditions
        else public.tenant_config.offer_conditions
      end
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

-- Section 3: scenario snapshot carries the criteria and the conditions; level 1 requires the criteria.
create or replace function private.attach_icp_criteria_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_icp jsonb;
  v_offer_conditions jsonb;
  v_session public.simulation_sessions%rowtype;
begin
  select * into v_session
  from public.simulation_sessions
  where id = new.session_id;

  select icp_criteria into v_icp
  from public.tenant_config
  where tenant_id = new.tenant_id;

  select offer_conditions into v_offer_conditions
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
    new.scenario_snapshot := jsonb_set(
      new.scenario_snapshot,
      '{tenantConfig,offerConditions}',
      coalesce(v_offer_conditions, '[]'::jsonb)
    );
  end if;
  return new;
end;
$$;

revoke all on function private.attach_icp_criteria_snapshot() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
