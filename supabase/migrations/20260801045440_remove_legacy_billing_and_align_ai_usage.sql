begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

drop function if exists public.record_ai_usage(
  uuid,
  uuid,
  uuid,
  text,
  text,
  integer,
  integer,
  integer,
  integer,
  numeric
);

drop function if exists public.debit_ai_credits(uuid, integer);

drop table if exists public.stripe_events;
drop table if exists public.tenant_retention_events;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_tenant_id uuid;
  tenant_name text;
begin
  tenant_name := coalesce(nullif(split_part(new.email, '@', 2), ''), 'Tenant');

  insert into public.tenants (name)
  values (tenant_name)
  returning id into new_tenant_id;

  insert into public.users (id, tenant_id, role, email, full_name)
  values (
    new.id,
    new_tenant_id,
    'admin',
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  );

  insert into public.tenant_config (
    tenant_id,
    ideal_customer_profile,
    product_pain_points,
    common_objections,
    decision_criteria
  )
  values (
    new_tenant_id,
    'Empresas B2B; complete o onboarding para personalizar o simulador.',
    '["Rampagem lenta de SDRs"]'::jsonb,
    '["Não temos budget agora"]'::jsonb,
    '["ROI", "tempo de implantação"]'::jsonb
  );

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

alter table public.ai_usage
  drop column if exists credits_debited;

alter table public.tenants
  drop column if exists stripe_customer_id,
  drop column if exists stripe_subscription_id,
  drop column if exists subscription_status,
  drop column if exists ai_credits_balance,
  drop column if exists seats,
  drop column if exists trial_ends_at,
  drop column if exists delinquent_since,
  drop column if exists blocked_reason;

drop type if exists public.subscription_status;

create or replace function public.record_ai_usage(
  p_tenant_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_provider text,
  p_model text,
  p_ttfb_ms integer default null,
  p_prompt_tokens integer default 0,
  p_completion_tokens integer default 0,
  p_estimated_cost_usd numeric default null
)
returns boolean
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if (select auth.uid()) is null or p_tenant_id <> private.current_tenant_id() then
    return false;
  end if;

  if p_user_id is not null and p_user_id <> (select auth.uid()) then
    return false;
  end if;

  insert into public.ai_usage (
    tenant_id,
    user_id,
    session_id,
    provider,
    model,
    prompt_tokens,
    completion_tokens,
    estimated_cost_usd,
    ttfb_ms
  )
  values (
    p_tenant_id,
    p_user_id,
    p_session_id,
    coalesce(nullif(p_provider, ''), 'groq'),
    p_model,
    coalesce(p_prompt_tokens, 0),
    coalesce(p_completion_tokens, 0),
    coalesce(p_estimated_cost_usd, 0),
    p_ttfb_ms
  );

  return true;
end;
$$;

revoke all on function public.record_ai_usage(
  uuid,
  uuid,
  uuid,
  text,
  text,
  integer,
  integer,
  integer,
  numeric
) from public, anon, authenticated;

grant execute on function public.record_ai_usage(
  uuid,
  uuid,
  uuid,
  text,
  text,
  integer,
  integer,
  integer,
  numeric
) to authenticated;

commit;
