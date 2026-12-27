-- The level 3 offer shows its payment and delivery terms, which the lead's first line complains about.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function private.level_three_negotiation_view(
  p_phase text,
  p_status text,
  p_pedagogy jsonb
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with progress as (
  select case when jsonb_typeof(p_pedagogy -> 'negotiation') = 'object' then p_pedagogy -> 'negotiation' else '{}'::jsonb end as p,
    p_pedagogy #> '{scenario,negotiation}' as n
), conditions as (
  select c.item ->> 'id' as id, c.item ->> 'text' as text, c.position
  from progress
  cross join lateral jsonb_array_elements(case when jsonb_typeof(progress.n -> 'conditions') = 'array'
    then progress.n -> 'conditions' else '[]'::jsonb end) with ordinality as c(item, position)
), stages as (
  -- jsonb_typeof of a missing key is null, so each stage is coerced to a boolean.
  select coalesce(jsonb_typeof(progress.p -> 'acknowledged') = 'object', false) as acknowledged,
    coalesce(jsonb_typeof(progress.p #> '{told,reason}') = 'object', false) as reason,
    coalesce(jsonb_typeof(progress.p -> 'convinced') = 'object', false) as answer
  from progress
)
select jsonb_build_object(
  -- An offer written before the terms existed has none, and an absent term stays out.
  'offer', jsonb_strip_nulls(jsonb_build_object('product', progress.n #>> '{offer,product}', 'price', progress.n #> '{offer,price}',
    'payment', progress.n #>> '{offer,payment}', 'delivery', progress.n #>> '{offer,delivery}')),
  'conditions', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'text', k.text) order by k.position) from conditions k), '[]'::jsonb),
  'fictional', progress.n -> 'fictional',
  'stages', jsonb_build_array(
    jsonb_build_object('id', 'acknowledge', 'done', stages.acknowledged),
    jsonb_build_object('id', 'reason', 'done', stages.reason),
    jsonb_build_object('id', 'answer', 'done', stages.answer)),
  -- The hint is the idea of the current stage, and only while a seller can still act on it in a simulation.
  'hint', case when p_status = 'active' and p_phase = 'simulation' then
    case when not stages.acknowledged then progress.n #>> '{hints,acknowledge}'
      when not stages.reason then progress.n #>> '{hints,reason}' end
  end,
  'notice', case when jsonb_typeof(progress.p -> 'notice') = 'string' then progress.p ->> 'notice' end,
  'result', case when p_status <> 'active' then jsonb_build_object(
    'objection', progress.n ->> 'objection',
    'literal', progress.n -> 'literal',
    'reason', progress.n ->> 'reason',
    'answer', coalesce((select k.text from conditions k where k.id = progress.n ->> 'answerId' limit 1), ''),
    'quotes', jsonb_build_object(
      'acknowledge', progress.p #>> '{acknowledged,quote}',
      'reason', progress.p #>> '{told,reason,quote}',
      'answer', progress.p #>> '{convinced,quote}'),
    'mistakes', coalesce((
      select jsonb_agg(jsonb_build_object('kind', m.item ->> 'kind', 'quote', m.item ->> 'quote') order by m.position)
      from jsonb_array_elements(case when jsonb_typeof(progress.p -> 'mistakes') = 'array'
        then progress.p -> 'mistakes' else '[]'::jsonb end) with ordinality as m(item, position)
    ), '[]'::jsonb)
  ) end
)
from progress, stages;
$$;

revoke all on function private.level_three_negotiation_view(text, text, jsonb) from public, anon, authenticated;
grant execute on function private.level_three_negotiation_view(text, text, jsonb) to service_role;

commit;
