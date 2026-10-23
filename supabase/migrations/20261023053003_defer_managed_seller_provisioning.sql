begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- GoTrue writes admin-supplied app_metadata after INSERT, in the same
-- transaction. Provision the public profile only once those writes finish.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_tenant_id uuid;
  tenant_name text;
  managed_metadata jsonb;
begin
  select raw_app_meta_data into managed_metadata from auth.users where id = new.id;
  if not found then return new; end if;

  if managed_metadata ? 'cernify_tenant_id' then
    if managed_metadata ->> 'cernify_role' is distinct from 'sdr' then
      raise exception 'Invalid managed seller role';
    end if;
    new_tenant_id := (managed_metadata ->> 'cernify_tenant_id')::uuid;
    if not exists (select 1 from public.tenants where id = new_tenant_id) then
      raise exception 'Invalid managed seller tenant';
    end if;
    insert into public.users (id, tenant_id, role, email, full_name)
    values (new.id, new_tenant_id, 'sdr', lower(coalesce(new.email, '')),
      nullif(new.raw_user_meta_data ->> 'full_name', ''));
    return new;
  end if;

  tenant_name := coalesce(nullif(split_part(new.email, '@', 2), ''), 'Tenant');
  insert into public.tenants (name) values (tenant_name) returning id into new_tenant_id;
  insert into public.users (id, tenant_id, role, email, full_name)
  values (new.id, new_tenant_id, 'admin', coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'full_name', ''));
  insert into public.tenant_config (
    tenant_id, ideal_customer_profile, product_pain_points,
    common_objections, decision_criteria
  ) values (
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

drop trigger on_auth_user_created on auth.users;
create constraint trigger on_auth_user_created
after insert on auth.users
deferrable initially deferred
for each row execute function private.handle_new_auth_user();

-- Recover incomplete admin-created sellers using server-controlled metadata.
-- Confirmed accounts and profiles with sessions or training stay untouched.
update public.users p
set tenant_id = t.id, role = 'sdr'
from auth.users a
join public.tenants t on t.id::text = (a.raw_app_meta_data ->> 'cernify_tenant_id')
where p.id = a.id
  and p.role = 'admin'
  and p.tenant_id <> t.id
  and p.removed_at is null
  and a.email_confirmed_at is null
  and a.invited_at is null
  and a.raw_app_meta_data ->> 'cernify_role' = 'sdr'
  and a.raw_app_meta_data ->> 'cernify_invitation_pending' = 'true'
  and not exists (select 1 from auth.sessions s where s.user_id = a.id)
  and not exists (select 1 from public.user_journey j where j.user_id = a.id)
  and not exists (select 1 from public.simulation_sessions s where s.user_id = a.id);

notify pgrst, 'reload schema';
commit;
