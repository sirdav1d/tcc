-- One statement snapshot; no source is truncated by REST max_rows.
-- Only the server-side authenticated actor adapter can invoke this RPC.
create function public.tenant_analytics_snapshot(
  p_tenant_id uuid, p_user_id uuid, p_from timestamptz default null, p_to_exclusive timestamptz default null
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if not exists (select 1 from public.users where id=p_user_id and tenant_id=p_tenant_id and role='admin') then
    raise exception 'Invalid analytics request';
  end if;
  if (p_from is not null and not isfinite(p_from)) or (p_to_exclusive is not null and not isfinite(p_to_exclusive)) then
    raise exception 'Invalid analytics range';
  end if;
  if p_from >= coalesce(p_to_exclusive, ((now() at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'Invalid analytics range';
  end if;
  with
  bounds as (
    select coalesce(p_to_exclusive, ((now() at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo') until
  ),
  history as (
    select min(at) at from (
      select started_at at from public.simulation_sessions where tenant_id=p_tenant_id
      union all select created_at from public.telemetry_xapi where tenant_id=p_tenant_id
      union all select created_at from public.ai_usage where tenant_id=p_tenant_id and provider<>'accounting-marker'
      union all select created_at from public.tam_responses where tenant_id=p_tenant_id
    ) h where at < (select until from bounds)
  ),
  period as (
    select coalesce(p_from, ((coalesce(history.at, bounds.until - interval '1 microsecond') at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo') since, bounds.until
    from bounds cross join history
  ),
  sessions as materialized (
    select s.* from public.simulation_sessions s cross join period p
    where s.tenant_id=p_tenant_id and s.completed_at>=p.since and s.completed_at<p.until
      and s.status in ('completed','game_over') and s.phase in ('simulation','boss')
  ),
  usage as materialized (
    select u.*, coalesce(u.related_session_id,u.session_id) arena_session from public.ai_usage u cross join period p
    where u.tenant_id=p_tenant_id and u.created_at>=p.since and u.created_at<p.until and u.provider<>'accounting-marker'
  ),
  usage_totals as (
    select coalesce(sum(prompt_tokens::bigint+completion_tokens),0) tokens,
      percentile_disc(0.95) within group(order by ttfb_ms) ttfb,
      count(*) attempts, count(*) filter(where estimated_cost_usd is null) unknown_cost
    from usage
  ),
  costs_by_session as (
    select arena_session, sum(estimated_cost_usd) cost, bool_or(estimated_cost_usd is null) unknown
    from usage where arena_session is not null group by arena_session
  ),
  costs as (
    select case when bool_or(unknown) then null else round(avg(cost),4) end average from costs_by_session
  ),
  telemetry as materialized (
    select t.*, t.xapi_statement #> '{result,extensions}' ext from public.telemetry_xapi t cross join period p
    where t.tenant_id=p_tenant_id and t.created_at>=p.since and t.created_at<p.until
  ),
  -- A version label alone is not evidence: require the real committed turn and owning v2 session.
  assessed as materialized (
    select distinct on (t.session_id,t.ext->>'turnId') t.session_id,t.user_id,t.ext
    from telemetry t
    join public.simulation_sessions s on s.id=t.session_id and s.tenant_id=t.tenant_id and s.user_id=t.user_id and s.schema_version=2
    join public.simulation_turns turn on turn.id::text=t.ext->>'turnId' and turn.session_id=s.id and turn.status='committed' and turn.rule_version='pedagogy-v2'
    where t.xapi_statement #>> '{verb,id}'='evaluated-turn'
      and t.ext->>'ruleVersion'='pedagogy-v2'
      and t.ext->>'sessionId'=t.session_id::text
      and t.ext->>'levelId'=s.level_id::text
      and t.ext->>'terminalOutcome' in ('active','won','lost')
      and jsonb_typeof(t.ext->'applicableCriteria')='array'
      and jsonb_typeof(t.ext->'failureCodes')='array'
      and jsonb_typeof(t.xapi_statement #> '{result,success}')='boolean'
    order by t.session_id,t.ext->>'turnId',t.created_at,t.id
  ),
  criterion_events as (
    select a.session_id,a.ext,c.code from assessed a
    cross join lateral jsonb_array_elements_text(a.ext->'applicableCriteria') c(code)
    where c.code ~ '^n[1-5][.][a-z-]+$' and split_part(c.code,'.',1)='n'||(a.ext->>'levelId')
    union all select a.session_id,a.ext,v.code from assessed a
    cross join (values ('automatic-discount'),('confrontation')) v(code)
  ),
  gap_counts as (
    select code,count(distinct session_id) denominator,
      count(distinct session_id) filter(where
        ext->'failureCodes' ? ('violated:' || case when code='n1.fit-decision' then 'fit-decision' else code end)
        or (ext->>'terminalOutcome'='lost' and ext->'failureCodes' ? ('missing:'||code))
      ) numerator from criterion_events group by code
  ),
  gaps as (
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'numerator',numerator,'denominator',denominator,'value',round(numerator*100.0/denominator)) order by code),'[]'::jsonb) items from gap_counts
  ),
  progress as (
    select level,
      count(*) filter(where j.completed_levels @> to_jsonb(array[level])) completed,
      count(*) filter(where j.current_level=level and not(j.completed_levels @> to_jsonb(array[level]))) in_progress
    from generate_series(0,5) level left join public.user_journey j on j.tenant_id=p_tenant_id group by level
  ),
  progress_json as (
    select jsonb_agg(jsonb_build_object('level','N'||level,'completed',completed,'inProgress',in_progress) order by level) items from progress
  ),
  patience_by_day as (
    select (completed_at at time zone 'America/Sao_Paulo')::date as sample_day,round(avg(patience_current)) average,count(*) samples from sessions group by 1
  ),
  days as (
    select (p.since at time zone 'America/Sao_Paulo')::date + n as sample_day from period p
    cross join lateral generate_series(0,((p.until-interval '1 microsecond') at time zone 'America/Sao_Paulo')::date-(p.since at time zone 'America/Sao_Paulo')::date) n
  ),
  patience_json as (
    select jsonb_agg(jsonb_build_object('day',d.sample_day,'average',v.average,'samples',coalesce(v.samples,0)) order by d.sample_day) items
    from days d left join patience_by_day v on v.sample_day=d.sample_day
  ),
  session_totals as (
    select round(avg(patience_current)) patience, count(*) patience_samples,
      count(*) filter(where phase='boss') bosses,
      count(*) filter(where phase='boss' and status='completed') boss_wins,
      count(*) filter(where schema_version=1) legacy,
      count(*) filter(where schema_version=2) v2 from sessions
  ),
  active_users as (
    select distinct u.id from public.users u join (
      select user_id from assessed
      union select user_id from telemetry where xapi_statement #>> '{verb,id}' in ('answered-flashcard','completed-level-zero')
      union select user_id from sessions where schema_version=1
    ) activity on activity.user_id=u.id where u.tenant_id=p_tenant_id and u.role='sdr'
  )
  select jsonb_build_object(
    'activeSdrs',(select count(*) from active_users),
    'averagePatienceRetention',s.patience,
    'bossWinRate',case when s.bosses>0 then round(s.boss_wins*100.0/s.bosses) else null end,
    'aiTokensUsed',u.tokens,'averageCostPerSession',c.average,'ttfbP95Ms',u.ttfb,
    'gaps',g.items,'progressByLevel',pr.items,'patienceTrend',pt.items,
    'progressBasis','current-journey-at-snapshot',
    'range',jsonb_build_object('fromDate',(p.since at time zone 'America/Sao_Paulo')::date,'toDateInclusive',((p.until-interval '1 microsecond') at time zone 'America/Sao_Paulo')::date),
    'coverage',jsonb_build_object('legacySessions',s.legacy,'v2Sessions',s.v2,'assessedV2Sessions',(select count(distinct session_id) from assessed)),
    'denominators',jsonb_build_object('patienceSamples',s.patience_samples,'bossAttempts',s.bosses,'usageAttempts',u.attempts,'unknownCostAttempts',u.unknown_cost)
  ) into result from period p cross join session_totals s cross join usage_totals u cross join costs c cross join gaps g cross join progress_json pr cross join patience_json pt;
  return result;
end;
$$;
revoke all on function public.tenant_analytics_snapshot(uuid,uuid,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.tenant_analytics_snapshot(uuid,uuid,timestamptz,timestamptz) to service_role;
