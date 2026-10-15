begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  created_at timestamptz not null default now(),
  constraint waitlist_signups_email_length_check
    check (char_length(email) between 3 and 254),
  constraint waitlist_signups_email_normalized_check
    check (email = lower(btrim(email))),
  constraint waitlist_signups_email_key unique (email)
);

alter table public.waitlist_signups enable row level security;
alter table public.waitlist_signups force row level security;

revoke all privileges on table public.waitlist_signups
  from public, anon, authenticated, service_role;
grant usage on schema public to service_role;
grant insert on table public.waitlist_signups to service_role;

commit;
