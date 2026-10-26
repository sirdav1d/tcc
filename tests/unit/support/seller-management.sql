create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
create type public.user_role as enum ('admin', 'sdr');
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table public.tenants(id uuid primary key default gen_random_uuid(), name text);
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}', banned_until timestamptz, email_confirmed_at timestamptz, invited_at timestamptz, email_change text, email_change_token_new text, email_change_token_current text, email_change_confirm_status smallint, email_change_sent_at timestamptz);
create table public.users(id uuid primary key references auth.users(id) on delete cascade, tenant_id uuid references public.tenants(id), role public.user_role, email text, full_name text);
create table public.tenant_config(tenant_id uuid, ideal_customer_profile text, product_pain_points jsonb, common_objections jsonb, decision_criteria jsonb);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id));
create table auth.refresh_tokens(user_id text);
create table public.training_records(user_id uuid references public.users(id) on delete cascade, result text);
create table public.user_journey(user_id uuid references public.users(id));
create table public.simulation_sessions(user_id uuid references public.users(id));

\ir ../../../supabase/migrations/20261023025956_company_seller_management.sql

create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_auth_user();
insert into public.tenants(id, name) values ('00000000-0000-4000-8000-000000000001', 'Company');

-- Reproduce already-created accounts from the previous immediate trigger.
begin;
insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000005', 'incomplete@example.test', null),
  ('00000000-0000-4000-8000-000000000006', 'confirmed@example.test', now()),
  ('00000000-0000-4000-8000-000000000007', 'active@example.test', null);
update auth.users set raw_app_meta_data = '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001", "cernify_role":"sdr", "cernify_invitation_pending":true}';
commit;
insert into auth.sessions(user_id) values ('00000000-0000-4000-8000-000000000007');

\ir ../../../supabase/migrations/20261023053003_defer_managed_seller_provisioning.sql

do $$ begin
  if not exists(select 1 from public.users where id = '00000000-0000-4000-8000-000000000005'
      and tenant_id = '00000000-0000-4000-8000-000000000001' and role = 'sdr') then
    raise exception 'Incomplete managed seller was not recovered';
  end if;
  if exists(select 1 from public.users where id in ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000007')
      and (tenant_id = '00000000-0000-4000-8000-000000000001' or role <> 'admin')) then
    raise exception 'Recovery changed a confirmed or active account';
  end if;
end $$;

insert into auth.users(id, email, raw_app_meta_data, raw_user_meta_data) values (
  '00000000-0000-4000-8000-000000000002', 'seller@example.test',
  '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001", "cernify_role":"sdr"}',
  '{"full_name":"Seller", "role":"admin", "tenant_id":"untrusted"}'
);
insert into auth.users(id, email, raw_user_meta_data) values (
  '00000000-0000-4000-8000-000000000003', 'owner@example.test',
  '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001", "role":"sdr"}'
);

-- GoTrue's admin create API inserts the user before updating app_metadata,
-- with both statements in the same transaction.
create temp table tenants_before_admin_create as select count(*) as total from public.tenants;
begin;
insert into auth.users(id, email, raw_user_meta_data) values (
  '00000000-0000-4000-8000-000000000004', 'managed-late@example.test', '{"full_name":"Managed seller"}'
);
update auth.users set raw_app_meta_data = '{"cernify_tenant_id":"00000000-0000-4000-8000-000000000001", "cernify_role":"sdr", "cernify_invitation_pending":true}'
where id = '00000000-0000-4000-8000-000000000004';
commit;
do $$ begin
  if not exists(select 1 from public.users where id = '00000000-0000-4000-8000-000000000004'
      and tenant_id = '00000000-0000-4000-8000-000000000001' and role = 'sdr') then
    raise exception 'Admin-created seller was assigned a separate tenant or admin role';
  end if;
  if (select count(*) from public.tenants) <> (select total from tenants_before_admin_create) then
    raise exception 'Admin-created seller created an unnecessary tenant';
  end if;
end $$;

insert into public.training_records values ('00000000-0000-4000-8000-000000000002', 'preserved');
insert into auth.sessions(user_id) values ('00000000-0000-4000-8000-000000000002');
insert into auth.refresh_tokens values ('00000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false);

do $$ begin
  if (select role from public.users where id = '00000000-0000-4000-8000-000000000002') <> 'sdr' then raise exception 'Managed user escalated role'; end if;
  if (select tenant_id from public.users where id = '00000000-0000-4000-8000-000000000003') = '00000000-0000-4000-8000-000000000001' then raise exception 'User metadata assigned company'; end if;
  if private.current_tenant_id() <> '00000000-0000-4000-8000-000000000001' then raise exception 'Active seller lost company'; end if;
  if has_function_privilege('authenticated', 'public.remove_company_seller_access(uuid,uuid)', 'execute') then raise exception 'Privileged RPC exposed'; end if;
  if not has_function_privilege('service_role', 'public.remove_company_seller_access(uuid,uuid)', 'execute') then raise exception 'Server RPC inaccessible'; end if;
  begin
    perform public.remove_company_seller_access('00000000-0000-4000-8000-000000000099', '00000000-0000-4000-8000-000000000002');
    raise exception 'Cross company removal accepted';
  exception when insufficient_privilege then null; end;
end $$;

select public.remove_company_seller_access('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');

do $$ begin
  if (select count(*) from public.training_records) <> 1 then raise exception 'Training history deleted'; end if;
  if (select removed_at from public.users where id = '00000000-0000-4000-8000-000000000002') is null then raise exception 'Removal not recorded'; end if;
  if exists(select 1 from auth.sessions where user_id = '00000000-0000-4000-8000-000000000002')
      or exists(select 1 from auth.refresh_tokens where user_id = '00000000-0000-4000-8000-000000000002') then raise exception 'Sessions not revoked'; end if;
  if not exists(select 1 from auth.sessions where user_id = '00000000-0000-4000-8000-000000000007') then raise exception 'Another account lost its session'; end if;
  if private.current_tenant_id() is not null or private.current_user_role() is not null then raise exception 'Existing token retained database access'; end if;
end $$;
select 'seller-management-verified';
