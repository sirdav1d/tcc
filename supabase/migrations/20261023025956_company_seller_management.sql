begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.users add column removed_at timestamptz;

-- Managed accounts are assigned only by service-controlled app_metadata.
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
  if new.raw_app_meta_data ? 'cernify_tenant_id' then
    if new.raw_app_meta_data ->> 'cernify_role' is distinct from 'sdr' then
      raise exception 'Invalid managed seller role';
    end if;
    new_tenant_id := (new.raw_app_meta_data ->> 'cernify_tenant_id')::uuid;
    if not exists (select 1 from public.tenants where id = new_tenant_id) then
      raise exception 'Invalid managed seller tenant';
    end if;
    insert into public.users (id, tenant_id, role, email, full_name)
    values (new.id, new_tenant_id, 'sdr', lower(coalesce(new.email, '')),
      nullif(new.raw_user_meta_data ->> 'full_name', ''));
    return new;
  end if;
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

create or replace function private.current_tenant_id()
returns uuid language sql security definer set search_path = '' as $$
  select tenant_id from public.users where id = (select auth.uid()) and removed_at is null limit 1
$$;
create or replace function private.current_user_role()
returns public.user_role language sql security definer set search_path = '' as $$
  select role from public.users where id = (select auth.uid()) and removed_at is null limit 1
$$;

create function private.remove_company_seller_access(p_tenant_id uuid, p_seller_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.users set removed_at = now() where id = p_seller_id
    and tenant_id = p_tenant_id and role = 'sdr' and removed_at is null;
  if not found then raise exception 'Seller unavailable' using errcode = '42501'; end if;
  -- Keep the profile and all training foreign keys. Block fresh and existing access.
  update auth.users set banned_until = now() + interval '100 years'
    where id = p_seller_id;
  delete from auth.sessions where user_id = p_seller_id;
  delete from auth.refresh_tokens where user_id::text = p_seller_id::text;
end;
$$;

revoke all on function private.remove_company_seller_access(uuid, uuid) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.remove_company_seller_access(uuid, uuid) to service_role;

create function public.remove_company_seller_access(p_tenant_id uuid, p_seller_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select private.remove_company_seller_access(p_tenant_id, p_seller_id)
$$;
revoke all on function public.remove_company_seller_access(uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_company_seller_access(uuid, uuid) to service_role;
notify pgrst, 'reload schema';
commit;
