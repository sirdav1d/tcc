-- Level 2 gains a third stage, the consequence of the problem ('impact'). Only the function that shows the progress to the browser changes:
-- no table, no stored row and no other attempt. Attempts of levels 4 and 5, and the ones of level 2 from before, keep their view.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function private.level_two_diagnosis_view(
  p_session_id uuid,
  p_phase text,
  p_status text,
  p_pedagogy jsonb
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with progress as (
  select case when jsonb_typeof(p_pedagogy -> 'diagnosis') = 'object' then p_pedagogy -> 'diagnosis' else '{}'::jsonb end as d
), told as (
  select coalesce(array_agg(t.value ->> 'clueId'), '{}'::text[]) as ids
  from progress
  cross join lateral jsonb_array_elements(case when jsonb_typeof(progress.d -> 'toldClues') = 'array'
    then progress.d -> 'toldClues' else '[]'::jsonb end) t
), clues as (
  select c.item, c.position, c.item ->> 'id' as id, c.item ->> 'stage' as stage,
    (c.item ->> 'decisive')::boolean as decisive,
    not (c.item ->> 'id' = any(told.ids)) as untold
  from told
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p_pedagogy #> '{scenario,leadCase,clues}') = 'array'
    then p_pedagogy #> '{scenario,leadCase,clues}' else '[]'::jsonb end) with ordinality as c(item, position)
), last_submission as (
  select progress.d -> 'submissions' -> -1 as item
  from progress
  where jsonb_typeof(progress.d -> 'submissions') = 'array' and jsonb_array_length(progress.d -> 'submissions') > 0
)
select jsonb_build_object(
  'moment', case when progress.d ->> 'moment' in ('conversation', 'ready', 'closed') then progress.d ->> 'moment' else 'conversation' end,
  'questions', case when jsonb_typeof(progress.d -> 'questions') = 'number' then (progress.d ->> 'questions')::integer else 0 end,
  -- A stage is done when it has decisive clues and the lead has told all of them. The third one is the consequence of the problem in the cases
  -- that have it; every other attempt keeps the stage it has always had, which the application no longer shows.
  'stages', (
    select jsonb_agg(jsonb_build_object('id', st.id, 'done',
      exists(select 1 from clues k where k.stage = st.id and k.decisive)
      and not exists(select 1 from clues k where k.stage = st.id and k.decisive and k.untold)) order by st.rank)
    from (values ('today', 1), ('obstacle', 2),
      (case when exists(select 1 from clues k where k.stage = 'impact') then 'impact' else 'goal' end, 3)) st(id, rank)
  ),
  -- Hints exist only in an active simulation: the clues not told yet, in an order the seller cannot predict.
  'hints', coalesce((
    select jsonb_agg(jsonb_build_object('topic', k.item ->> 'topic', 'question', k.item ->> 'question')
      order by md5(p_session_id::text || k.id))
    from clues k
    -- Only stages that still miss a decisive clue: the other clue of a done stage would waste a question.
    where k.untold and p_status = 'active' and p_phase = 'simulation'
      and exists(select 1 from clues pending where pending.stage = k.stage and pending.decisive and pending.untold)
      -- A question about the consequence names the problem, so it waits until the lead has told the rest.
      and (k.stage <> 'impact' or not exists(select 1 from clues pending where pending.stage <> 'impact' and pending.decisive and pending.untold))
  ), '[]'::jsonb),
  'submissionsLeft', greatest(0, case when p_phase = 'boss' then 1 else 2 end
    - case when jsonb_typeof(progress.d -> 'submissions') = 'array' then jsonb_array_length(progress.d -> 'submissions') else 0 end),
  'notice', case when jsonb_typeof(progress.d -> 'notice') = 'string' then progress.d ->> 'notice' end,
  'draft', (select ls.item ->> 'text' from last_submission ls),
  'result', case when p_status <> 'active' and jsonb_typeof(p_pedagogy #> '{scenario,leadCase}') = 'object' then jsonb_build_object(
    'need', p_pedagogy #>> '{scenario,leadCase,need}',
    'reason', p_pedagogy #>> '{scenario,leadCase,reason}',
    'diagnosis', coalesce((select ls.item ->> 'text' from last_submission ls), ''),
    'supports', coalesce((
      select jsonb_agg(jsonb_build_object('diagnosisQuote', sup.item ->> 'diagnosisQuote', 'leadQuote', sup.item ->> 'leadQuote'))
      from last_submission ls
      cross join lateral jsonb_array_elements(case when jsonb_typeof(ls.item #> '{review,supports}') = 'array'
        then ls.item #> '{review,supports}' else '[]'::jsonb end) sup(item)
    ), '[]'::jsonb),
    'missed', coalesce((select jsonb_agg(k.item ->> 'fact' order by k.position) from clues k where k.decisive and k.untold), '[]'::jsonb),
    'comment', coalesce((select ls.item ->> 'comment' from last_submission ls), '')
  ) end
)
from progress;
$$;

commit;
