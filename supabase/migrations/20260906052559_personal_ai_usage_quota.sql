begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- ai_usage is the sole source of token totals. Attempts control admission only.
alter table public.ai_usage
  alter column estimated_cost_usd drop not null,
  alter column estimated_cost_usd type numeric(16, 6),
  add column related_session_id uuid references public.simulation_sessions(id) on delete set null,
  add column activity text,
  add column duration_ms integer check (duration_ms >= 0);
create index ai_usage_personal_month_idx on public.ai_usage (user_id, tenant_id, created_at desc);

create table public.personal_ai_limits (
  user_id uuid primary key,
  tenant_id uuid not null,
  monthly_token_limit bigint check (monthly_token_limit between 0 and 2147483647),
  foreign key (user_id, tenant_id) references public.users(id, tenant_id) on delete cascade
);
create table public.ai_generation_attempts (
  id uuid primary key,
  user_id uuid not null,
  tenant_id uuid not null,
  related_session_id uuid references public.simulation_sessions(id) on delete set null,
  model text not null,
  activity text not null check (activity in ('simulation', 'level-zero-examples', 'tenant-configuration')),
  state text not null default 'active' check (state in ('active', 'uncertain', 'settled', 'cancelled')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  settled_at timestamptz,
  foreign key (user_id, tenant_id) references public.users(id, tenant_id) on delete cascade
);
create unique index ai_attempt_user_pending_idx on public.ai_generation_attempts(user_id) where state in ('active', 'uncertain');
create index ai_attempt_session_idx on public.ai_generation_attempts(related_session_id) where related_session_id is not null;
alter table public.personal_ai_limits enable row level security;
alter table public.personal_ai_limits force row level security;
alter table public.ai_generation_attempts enable row level security;
alter table public.ai_generation_attempts force row level security;
revoke all on public.personal_ai_limits, public.ai_generation_attempts from public, anon, authenticated;
grant all on public.personal_ai_limits, public.ai_generation_attempts to service_role;

create function public.update_personal_ai_limit(p_tenant_id uuid, p_user_id uuid, p_limit bigint)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id for no key update;
  if not found then raise exception 'Invalid actor'; end if;
  if p_limit is not null and (p_limit < 0 or p_limit > 2147483647) then raise exception 'Invalid limit'; end if;
  insert into public.personal_ai_limits(user_id, tenant_id, monthly_token_limit)
  values (p_user_id, p_tenant_id, p_limit)
  on conflict (user_id) do update set monthly_token_limit = excluded.monthly_token_limit;
end;
$$;

create function public.admit_ai_attempt(p_tenant_id uuid, p_user_id uuid, p_attempt_id uuid,
  p_model text, p_activity text, p_session_id uuid, p_lease_ms integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_start timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_end timestamptz := (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month') at time zone 'America/Sao_Paulo';
  v_limit bigint; v_used bigint; v_code text; v_pending public.ai_generation_attempts%rowtype;
begin
  -- Serialize quota writers without blocking FK KEY SHARE in existing session transactions.
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id for no key update;
  if not found then raise exception 'Invalid actor'; end if;
  if p_lease_ms is null or p_lease_ms < 1 or p_lease_ms > 60000 then raise exception 'Invalid lease'; end if;
  if p_session_id is not null then
    perform 1 from public.simulation_sessions where id = p_session_id and user_id = p_user_id and tenant_id = p_tenant_id;
    if not found then raise exception 'Invalid session'; end if;
    if exists(select 1 from public.ai_usage where session_id = p_session_id) then raise exception 'Session already committed'; end if;
  end if;
  select monthly_token_limit into v_limit from public.personal_ai_limits where user_id = p_user_id and tenant_id = p_tenant_id;
  select coalesce(sum(prompt_tokens::bigint + completion_tokens), 0) into v_used from public.ai_usage
    where user_id = p_user_id and tenant_id = p_tenant_id and created_at >= v_start and created_at < v_end;
  -- Expiration changes the diagnosis, never grants permission to call again.
  update public.ai_generation_attempts set state = 'uncertain'
    where user_id = p_user_id and state = 'active' and expires_at <= now();
  select * into v_pending from public.ai_generation_attempts where user_id = p_user_id and state in ('active', 'uncertain');
  if found then
    v_code := case when v_pending.state = 'active' then 'ai-operation-active' else 'ai-usage-pending' end;
  elsif exists(select 1 from public.ai_generation_attempts where id = p_attempt_id) then
    v_code := 'ai-usage-pending';
  elsif p_session_id is not null and exists(select 1 from public.ai_generation_attempts
    where related_session_id = p_session_id and model = p_model and state <> 'cancelled') then
    v_code := 'ai-usage-pending';
  elsif v_limit is not null and v_used >= v_limit then
    v_code := 'ai-limit-reached';
  end if;
  if v_code is not null then
    return jsonb_build_object('admitted', false, 'code', v_code, 'limit', v_limit, 'used', v_used, 'renewsAt', v_end);
  end if;
  insert into public.ai_generation_attempts(id, user_id, tenant_id, related_session_id, model, activity, expires_at)
    values(p_attempt_id, p_user_id, p_tenant_id, p_session_id, p_model, p_activity, now() + p_lease_ms * interval '1 millisecond');
  return jsonb_build_object('admitted', true);
end;
$$;

create function public.mark_ai_attempt_uncertain(p_tenant_id uuid, p_user_id uuid, p_attempt_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id for no key update;
  if not found then raise exception 'Invalid actor'; end if;
  update public.ai_generation_attempts set state = 'uncertain'
    where id = p_attempt_id and user_id = p_user_id and tenant_id = p_tenant_id and state = 'active';
end;
$$;

-- Only called when the server has not invoked a provider. No fictitious usage row.
create function public.cancel_uninvoked_ai_attempt(p_tenant_id uuid, p_user_id uuid, p_attempt_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id for no key update;
  if not found then raise exception 'Invalid actor'; end if;
  update public.ai_generation_attempts set state = 'cancelled'
    where id = p_attempt_id and user_id = p_user_id and tenant_id = p_tenant_id and state in ('active', 'uncertain');
end;
$$;

-- Trusted reconciliation uses this same RPC and attempt ID with real provider counts.
-- Late results belong to the month in which admission occurred, even after renewal.
create function public.settle_ai_attempt(p_tenant_id uuid, p_user_id uuid, p_attempt_id uuid,
  p_prompt_tokens integer, p_completion_tokens integer, p_estimated_cost_usd numeric,
  p_duration_ms integer, p_ttfb_ms integer)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_attempt public.ai_generation_attempts%rowtype; v_usage public.ai_usage%rowtype;
begin
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id for no key update;
  if not found then raise exception 'Invalid actor'; end if;
  select * into v_attempt from public.ai_generation_attempts
    where id = p_attempt_id and user_id = p_user_id and tenant_id = p_tenant_id for update;
  if not found then raise exception 'Invalid attempt'; end if;
  if v_attempt.state = 'cancelled' then raise exception 'Cancelled attempt cannot have provider usage'; end if;
  if p_prompt_tokens is null or p_completion_tokens is null or p_prompt_tokens < 0 or p_completion_tokens < 0
    or p_duration_ms < 0 or p_ttfb_ms < 0 or p_estimated_cost_usd < 0 then
    raise exception 'Actual nonnegative usage required';
  end if;
  if v_attempt.state = 'settled' then
    select * into strict v_usage from public.ai_usage where id = p_attempt_id;
    if v_usage.prompt_tokens <> p_prompt_tokens or v_usage.completion_tokens <> p_completion_tokens
      or v_usage.estimated_cost_usd is distinct from round(p_estimated_cost_usd, 6)
      or v_usage.duration_ms is distinct from p_duration_ms or v_usage.ttfb_ms is distinct from p_ttfb_ms then
      raise exception 'Conflicting settlement';
    end if;
    return;
  end if;
  insert into public.ai_usage(id, tenant_id, user_id, session_id, related_session_id, provider, model,
    prompt_tokens, completion_tokens, estimated_cost_usd, duration_ms, ttfb_ms, activity, created_at)
  values(p_attempt_id, p_tenant_id, p_user_id, null, v_attempt.related_session_id, split_part(v_attempt.model, '/', 1),
    v_attempt.model, p_prompt_tokens, p_completion_tokens, p_estimated_cost_usd, p_duration_ms,
    p_ttfb_ms, v_attempt.activity, v_attempt.started_at);
  update public.ai_generation_attempts set state = 'settled', settled_at = now() where id = p_attempt_id;
end;
$$;

create function public.personal_ai_usage_report(p_tenant_id uuid, p_user_id uuid, p_page integer, p_page_size integer)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_start timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_end timestamptz := (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month') at time zone 'America/Sao_Paulo';
  v_limit bigint; v_total bigint; v_cost numeric; v_unknown boolean; v_p95 numeric; v_count bigint;
  v_daily jsonb; v_records jsonb; v_pending bigint; v_active bigint;
begin
  perform 1 from public.users where id = p_user_id and tenant_id = p_tenant_id;
  if not found then raise exception 'Invalid actor'; end if;
  if p_page is null or p_page < 1 or p_page_size is null or p_page_size < 1 or p_page_size > 100 then raise exception 'Invalid page'; end if;
  select monthly_token_limit into v_limit from public.personal_ai_limits where user_id = p_user_id and tenant_id = p_tenant_id;
  select coalesce(sum(prompt_tokens::bigint + completion_tokens), 0), coalesce(sum(estimated_cost_usd), 0),
    coalesce(bool_or(estimated_cost_usd is null), false), percentile_cont(0.95) within group (order by ttfb_ms), count(*)
    into v_total, v_cost, v_unknown, v_p95, v_count from public.ai_usage
    where user_id = p_user_id and tenant_id = p_tenant_id and created_at >= v_start and created_at < v_end
    and provider <> 'accounting-marker';
  select coalesce(jsonb_agg(d order by d.date), '[]'::jsonb) into v_daily from (
    select (created_at at time zone 'America/Sao_Paulo')::date as date, sum(prompt_tokens::bigint + completion_tokens) as tokens
    from public.ai_usage where user_id = p_user_id and tenant_id = p_tenant_id
      and created_at >= v_start and created_at < v_end and provider <> 'accounting-marker'
    group by 1
  ) d;
  select coalesce(jsonb_agg(r order by r."createdAt" desc, r.id desc), '[]'::jsonb) into v_records from (
    select id, created_at as "createdAt", model, coalesce(activity, 'historical') as activity,
      prompt_tokens as "promptTokens", completion_tokens as "completionTokens",
      prompt_tokens::bigint + completion_tokens as "totalTokens", estimated_cost_usd as "estimatedCostUsd", ttfb_ms as "ttfbMs"
    from public.ai_usage where user_id = p_user_id and tenant_id = p_tenant_id
      and created_at >= v_start and created_at < v_end and provider <> 'accounting-marker'
    order by created_at desc, id desc limit p_page_size offset (p_page::bigint - 1) * p_page_size
  ) r;
  select count(*) filter(where state = 'uncertain' or (state = 'active' and expires_at <= now())),
    count(*) filter(where state = 'active' and expires_at > now()) into v_pending, v_active
    from public.ai_generation_attempts where user_id = p_user_id and tenant_id = p_tenant_id and state in ('active', 'uncertain');
  return jsonb_build_object('period', jsonb_build_object('start', v_start, 'end', v_end, 'renewsAt', v_end),
    'monthlyTokenLimit', v_limit, 'totalTokens', v_total, 'remainingTokens', case when v_limit is null then null else greatest(v_limit - v_total, 0) end,
    'estimatedCostUsd', case when v_unknown then null else v_cost end, 'hasUnknownCosts', v_unknown, 'ttfbP95Ms', v_p95,
    'daily', v_daily, 'records', v_records, 'totalRecords', v_count, 'page', p_page, 'pageSize', p_page_size,
    'pendingAttempts', v_pending, 'activeAttempts', v_active);
end;
$$;

revoke all on function public.update_personal_ai_limit(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function public.admit_ai_attempt(uuid, uuid, uuid, text, text, uuid, integer) from public, anon, authenticated;
revoke all on function public.mark_ai_attempt_uncertain(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.cancel_uninvoked_ai_attempt(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.settle_ai_attempt(uuid, uuid, uuid, integer, integer, numeric, integer, integer) from public, anon, authenticated;
revoke all on function public.personal_ai_usage_report(uuid, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.update_personal_ai_limit(uuid, uuid, bigint) to service_role;
grant execute on function public.admit_ai_attempt(uuid, uuid, uuid, text, text, uuid, integer) to service_role;
grant execute on function public.mark_ai_attempt_uncertain(uuid, uuid, uuid) to service_role;
grant execute on function public.cancel_uninvoked_ai_attempt(uuid, uuid, uuid) to service_role;
grant execute on function public.settle_ai_attempt(uuid, uuid, uuid, integer, integer, numeric, integer, integer) to service_role;
grant execute on function public.personal_ai_usage_report(uuid, uuid, integer, integer) to service_role;
commit;
