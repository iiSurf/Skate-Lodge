-- The rest of phase 3's game (the owner approved the drawings, 2026-11-30: "Approve all four"; and changed session reports
-- the same day). Runs after 0009. LOG.md 2026-11-30 has the plan and "What could a stranger do with this?".
--
-- 1. Session reports show from the first report, as counts over 8 weeks with no dates, each from the next day.
-- 2. Off-ice work: logged through log_off_ice only; one log a day and two rest days a week count toward the goal ring.
-- 3. Two challenges a week, 25 XP each when done.
-- 4. The XP replay is shared (progress_state), so badges, the inbox and the level road count exactly as XP does.
-- 5. Badges, the inbox, and the level road's rewards with the look they unlock (avatar colour, passport title).

-- ---------- 1. session reports: from the first report, counts, from the next day ----------

drop function public.rink_reports();
create function public.rink_reports()
returns table (rink_id text, dow smallint, part text, reports integer,
               quiet integer, busy integer, packed integer, fresh integer, fine integer, rough integer)
language sql
stable
security definer
set search_path = ''
as $$
  -- "Today" as of 4 hours ago: a report from a late-evening check-in never shows while that check-in may still be live.
  with today as (select ((now() - interval '4 hours') at time zone 'America/Los_Angeles')::date as d)
  select r.rink_id, r.dow, r.part, count(*)::integer,
    count(*) filter (where r.busy = 'quiet')::integer, count(*) filter (where r.busy = 'busy')::integer, count(*) filter (where r.busy = 'packed')::integer,
    count(*) filter (where r.ice = 'fresh')::integer, count(*) filter (where r.ice = 'fine')::integer, count(*) filter (where r.ice = 'rough')::integer
  from public.session_reports r, today
  -- The report's own day is its week + its day of the week. Only days before today, and only the last 8 weeks.
  where r.week + (r.dow - 1) < today.d and r.week >= today.d - 56
  group by r.rink_id, r.dow, r.part;
$$;

-- ---------- 2. off-ice work ----------

create table public.office_logs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id bigint generated always as identity,
  day date not null,
  kind text not null check (kind in ('stretching', 'strength', 'jumps', 'balance', 'cardio', 'rest')),
  minutes smallint not null check (minutes between 0 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.office_logs enable row level security;
revoke all on public.office_logs from anon, authenticated;
grant select, delete on public.office_logs to authenticated;
create policy "own off-ice" on public.office_logs for all to authenticated using (user_id = (select auth.uid()));
create policy "ready: off-ice" on public.office_logs as restrictive for all to authenticated using ((select public.account_ready()));

-- Logs off-ice work for a day from 2 days ago to tomorrow (never before the account), at most 6 a day, one rest a day.
create function public.log_off_ice(p_day date, p_kind text, p_minutes integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  start_day date;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('office:' || uid::text, 0));
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = uid;
  if coalesce(p_kind, '') not in ('stretching', 'strength', 'jumps', 'balance', 'cardio', 'rest') then
    return jsonb_build_object('ok', false, 'why', 'Choose what kind of work it was.');
  end if;
  if p_day is null or p_day < today - 2 or p_day > today + 1 or p_day < start_day then
    return jsonb_build_object('ok', false, 'why', 'Off-ice work can be logged for today or the 2 days before.');
  end if;
  if p_minutes is null or p_minutes > 300 or p_minutes < (case when p_kind = 'rest' then 0 else 1 end) then
    return jsonb_build_object('ok', false, 'why', 'Minutes are 1 to 300.');
  end if;
  if (select count(*) from public.office_logs o where o.user_id = uid and o.day = p_day) >= 6 then
    return jsonb_build_object('ok', false, 'why', 'That''s 6 for that day, the most there can be.');
  end if;
  if p_kind = 'rest' and exists (select 1 from public.office_logs o where o.user_id = uid and o.day = p_day and o.kind = 'rest') then
    return jsonb_build_object('ok', false, 'why', 'That day is already a rest day.');
  end if;
  insert into public.office_logs (user_id, day, kind, minutes) values (uid, p_day, p_kind, case when p_kind = 'rest' then 0 else p_minutes end);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- 3. two challenges a week ----------

-- The six challenges, and the two for a skater's week (steady for that skater and week, different week to week).
create function public.week_challenges(p_uid uuid, p_week date)
returns table (code text, kind text, target integer, title text)
language sql
stable
set search_path = ''
as $$
  with defs(n, code, kind, target, title) as (values
    (0, 'stretch3', 'stretching', 3, 'Stretch on 3 days'),
    (1, 'strength2', 'strength', 2, 'Strength work on 2 days'),
    (2, 'balance2', 'balance', 2, 'Balance work on 2 days'),
    (3, 'jumps2', 'jumps', 2, 'Off-ice jumps on 2 days'),
    (4, 'cardio2', 'cardio', 2, 'Cardio on 2 days'),
    (5, 'any3', 'any', 3, 'Any off-ice work on 3 days')),
  pick as (select ((hashtextextended(p_uid::text || to_char(p_week, 'YYYY-MM-DD'), 1) % 6) + 6) % 6 as a,
                  ((hashtextextended(p_uid::text || to_char(p_week, 'YYYY-MM-DD'), 2) % 5) + 5) % 5 as b)
  select d.code, d.kind, d.target, d.title from defs d, pick
  where d.n = pick.a or d.n = (pick.a + 1 + pick.b) % 6
  order by d.n;
$$;

-- Each done challenge as an XP item: 25 on the day it was done (the day its target-th day of that kind was logged).
create function public.challenge_items(p_uid uuid)
returns setof public.xp_item
language sql
stable
set search_path = ''
as $$
  with prof as (select (p.created_at at time zone 'America/Los_Angeles')::date as start_day from public.profiles p where p.id = p_uid),
  weeks as (
    select generate_series(date_trunc('week', (select start_day from prof))::date,
                           date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date, interval '7 days')::date as wk
  ),
  ch as (select w.wk, c.* from weeks w cross join lateral public.week_challenges(p_uid, w.wk) c),
  days as (
    select ch.wk, ch.code, ch.target, ch.title, o.day, row_number() over (partition by ch.wk, ch.code order by o.day) as n
    from ch join (select distinct o.day, o.kind from public.office_logs o where o.user_id = p_uid and o.kind <> 'rest' and o.day >= (select start_day from prof)) o
      on date_trunc('week', o.day)::date = ch.wk and (ch.kind = 'any' or ch.kind = o.kind)
    -- "any" counts each day once, whatever the kind.
  ),
  dedup as (
    select d.wk, d.code, d.target, d.title, d.day, row_number() over (partition by d.wk, d.code order by d.day) as n
    from (select distinct wk, code, target, title, day from days) d
  )
  select (d.day, 'challenge', to_char(d.wk, 'YYYY-MM-DD') || ':' || d.code, 25, jsonb_build_object('title', d.title), true)::public.xp_item
  from dedup d where d.n = d.target;
$$;

-- This week's two challenges, with how far along.
create function public.my_challenges()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', c.code, 'kind', c.kind, 'target', c.target, 'title', c.title, 'xp', 25,
      'days', (select count(distinct o.day) from public.office_logs o
               where o.user_id = uid and o.kind <> 'rest' and o.day >= wk and o.day < wk + 7 and (c.kind = 'any' or o.kind = c.kind))))
    from public.week_challenges(uid, wk) c), '[]'::jsonb);
end;
$$;

-- A new weekly goal starts this week only if the week has no session and no off-ice work yet; otherwise next week. So a
-- goal can't be lowered on Sunday to close this week's ring (the review of 2026-11-30: 0007 looked at ice sessions only).
create or replace function public.set_weekly_goal(p_goal integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  starts date;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if p_goal is null or p_goal < 1 or p_goal > 7 then
    return jsonb_build_object('ok', false, 'why', 'Choose 1 to 7 sessions a week.');
  end if;
  starts := case when exists (select 1 from public.practice_sessions s where s.user_id = uid and s.date >= this_week and s.date < this_week + 7)
                   or exists (select 1 from public.office_logs o where o.user_id = uid and o.day >= this_week and o.day < this_week + 7)
                 then this_week + 7 else this_week end;
  insert into public.weekly_goals (user_id, from_week, goal) values (uid, starts, p_goal)
    on conflict (user_id, from_week) do update set goal = excluded.goal;
  return jsonb_build_object('ok', true, 'from_week', starts, 'goal', p_goal);
end;
$$;

-- ---------- 4. the shared replay ----------

-- Everything that earns for one skater, worked out once: sessions, Jump Lab results, stamps and challenges.
create function public.all_items(p_uid uuid)
returns public.xp_item[]
language sql
stable
set search_path = ''
as $$
  select array(select x from public.xp_items(p_uid) x) || array(select x from public.challenge_items(p_uid) x);
$$;

-- The goal ring week by week, the streak and freezes, each day's XP (at most 300), the total and the level.
-- The ring counts ice sessions, plus one off-ice log a day, of which at most two rest days a week.
create function public.progress_state(p_uid uuid, p_items public.xp_item[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  cap constant integer := 300;
  start_day date;
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  w record;
  d record;
  goal_now integer;
  ring_days date[] := '{}';
  closers text[] := '{}';
  streak integer := 0;
  best integer := 0;
  marks jsonb := '{}'::jsonb;
  freezes integer := 2;
  met_run integer := 0;
  total integer := 0;
  today_xp integer := 0;
  lvl integer := 1;
  rest integer;
  cost integer;
  weeks jsonb := '{}'::jsonb;
  days jsonb := '[]'::jsonb;
  counts jsonb := '{}'::jsonb;
begin
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = p_uid;
  if start_day is null then
    return null;
  end if;

  for w in
    with wk as (select w0::date as wk,
                       coalesce((select g.goal from public.weekly_goals g where g.user_id = p_uid and g.from_week <= w0::date order by g.from_week desc limit 1), 3) as goal
                from generate_series(date_trunc('week', start_day)::date, this_week, interval '7 days') w0),
         ice_days as (select distinct i.day from unnest(p_items) i where i.kind = 'session' and i.eligible),
         office as (
           select o.day, bool_and(o.kind = 'rest') as rest_only
           from public.office_logs o where o.user_id = p_uid and o.day >= start_day group by o.day
         ),
         office_units as (
           -- One a day. A rest day on a day with an ice session adds nothing. Rest days count only up to one less than the
           -- week's goal, and at most two, so the ring never closes on rest alone (the review of 2026-11-30).
           select x.day, 'office:' || to_char(x.day, 'YYYY-MM-DD') as ref from (
             select o.*, row_number() over (partition by date_trunc('week', o.day), o.rest_only order by o.day) as rn
             from office o where not (o.rest_only and o.day in (select d.day from ice_days d))) x
           join wk on wk.wk = date_trunc('week', x.day)::date
           where not x.rest_only or x.rn <= least(2, wk.goal - 1)
         ),
         units as (
           select i.day, 'session:' || i.ref as ref, (i.parts ->> 'minutes')::integer as minutes, 1 as ice from unnest(p_items) i where i.kind = 'session' and i.eligible
           union all select u.day, u.ref, 0, 0 from office_units u
         ),
         c as (select date_trunc('week', u.day)::date as wk, array_agg(u.day order by u.day, u.ref) as days, array_agg(u.ref order by u.day, u.ref) as refs,
                      sum(u.minutes) as minutes, sum(u.ice) as ice
               from units u group by 1)
    select wk.wk, coalesce(cardinality(c.days), 0) as n, coalesce(c.ice, 0) as ice, coalesce(c.minutes, 0) as minutes, c.days, c.refs, wk.goal
    from wk left join c on c.wk = wk.wk order by wk.wk
  loop
    if w.n >= w.goal then
      streak := streak + 1;
      met_run := met_run + 1;
      ring_days := ring_days || w.days[w.goal];
      closers := closers || w.refs[w.goal];
      if met_run % 4 = 0 and freezes < 2 then freezes := freezes + 1; end if;
      if streak > best then
        best := streak;
        if best in (2, 4, 8) and not marks ? best::text then marks := marks || jsonb_build_object(best::text, w.days[w.goal]); end if;
      end if;
    elsif w.wk < this_week then
      if streak > 0 and freezes > 0 then
        freezes := freezes - 1;
      else
        streak := 0;
      end if;
      met_run := 0;
    end if;
    if w.wk = this_week then goal_now := w.goal; end if;
    counts := counts || jsonb_build_object(w.wk::text, jsonb_build_array(w.n, w.goal));
    if w.wk >= this_week - 7 then
      weeks := weeks || jsonb_build_object(case when w.wk = this_week then 'week' else 'last_week' end,
        jsonb_build_object('start', w.wk, 'sessions', w.ice, 'off_ice', w.n - w.ice, 'minutes', w.minutes, 'goal', w.goal, 'met', w.n >= w.goal, 'xp', 0));
    end if;
  end loop;

  for d in
    select x.day, least(cap, sum(x.xp))::integer as xp
    from (select i.day, i.xp from unnest(p_items) i where i.eligible
          union all select r, 30 from unnest(ring_days) r) x
    group by x.day order by x.day
  loop
    total := total + d.xp;
    days := days || jsonb_build_array(jsonb_build_object('day', d.day, 'xp', d.xp));
    if d.day = today then today_xp := d.xp; end if;
    if weeks ? 'week' and d.day >= this_week then
      weeks := jsonb_set(weeks, '{week,xp}', to_jsonb((weeks #>> '{week,xp}')::integer + d.xp));
    elsif weeks ? 'last_week' and d.day >= this_week - 7 and d.day < this_week then
      weeks := jsonb_set(weeks, '{last_week,xp}', to_jsonb((weeks #>> '{last_week,xp}')::integer + d.xp));
    end if;
  end loop;

  rest := total;
  loop
    cost := 100 + 50 * (lvl - 1);
    exit when rest < cost;
    rest := rest - cost;
    lvl := lvl + 1;
  end loop;

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1), 'today', today_xp, 'cap', cap,
    'goal', coalesce(goal_now, 3), 'streak', streak, 'best', best, 'marks', marks, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week',
    'ring_days', to_jsonb(ring_days), 'closers', to_jsonb(closers), 'days', days, 'counts', counts);
end;
$$;

-- my_progress, now on the shared replay. What it returns is unchanged (supabase/tests/xp.sql checks it).
create or replace function public.my_progress(p_session text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cap constant integer := 300;
  items public.xp_item[];
  st jsonb;
  s public.xp_item;
  ring_days date[];
  ring_by_it boolean := false;
  with_it integer;
  without_it integer;
  sess jsonb := null;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  items := public.all_items(uid);
  st := public.progress_state(uid, items);
  ring_days := array(select jsonb_array_elements_text(st -> 'ring_days')::date);
  if p_session is not null then
    select i.* into s from unnest(items) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      -- This session closed the ring if it's the one that brought its week to the goal (asked right after saving it).
      ring_by_it := s.eligible and (st -> 'counts' -> (date_trunc('week', s.day)::date::text) ->> 0)::integer
                                 = (st -> 'counts' -> (date_trunc('week', s.day)::date::text) ->> 1)::integer;
      select coalesce(sum(x.xp), 0)::integer into with_it
      from (select i.xp from unnest(items) i where i.eligible and i.day = s.day
            union all select 30 from unnest(ring_days) r where r = s.day) x;
      without_it := with_it - (case when s.eligible then s.xp else 0 end) - (case when ring_by_it and s.day = any(ring_days) then 30 else 0 end);
      sess := jsonb_build_object('xp', s.xp, 'eligible', s.eligible, 'parts', s.parts, 'day', s.day,
        'added', least(cap, with_it) - least(cap, greatest(0, without_it)),
        'capped', s.eligible and with_it > cap,
        'ring_closed', ring_by_it);
    end if;
  end if;
  return (st - 'ring_days' - 'closers' - 'days' - 'marks' - 'best' - 'counts') || jsonb_build_object('session', sess);
end;
$$;

-- ---------- 5. badges ----------

-- Each badge is a count of one thing over the skater's own eligible items, earned on the day the count is reached.
create function public.badges_for(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with start as (select (p.created_at at time zone 'America/Los_Angeles')::date as d from public.profiles p where p.id = p_uid),
  ev(metric, day, amount) as (
    select 'sessions', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'minutes', i.day, (i.parts ->> 'minutes')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'long90', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and (i.parts ->> 'minutes')::integer >= 90
    union all select 'landed', i.day, (i.parts ->> 'landed')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, (i.parts ->> 'firsts')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible and (i.parts ->> 'first_landed')::boolean
    union all select 'solids', i.day, (i.parts ->> 'solids')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'pbs', i.day, (i.parts ->> 'pbs')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'jumplab', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible
    union all select 'stamps', i.day, 1 from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'reports', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce((i.parts ->> 'reported')::boolean, false)
    union all select 'challenges', i.day, 1 from unnest(p_items) i where i.kind = 'challenge'
    union all select 'office', o.day, 1 from public.office_logs o, start where o.user_id = p_uid and o.kind <> 'rest' and o.day >= start.d
    union all select 'streak' || m.key, m.value::date, 1 from jsonb_each_text(coalesce(p_state -> 'marks', '{}'::jsonb)) m
  ),
  daily as (select e.metric, e.day, sum(e.amount) as amount from ev e where e.amount > 0 group by e.metric, e.day),
  cum as (select d.metric, d.day, sum(d.amount) over (partition by d.metric order by d.day rows unbounded preceding) as total from daily d),
  defs(n, id, grp, name, text, metric, goal) as (values
    (1, 'first-session', 'On the ice', 'First session', 'Save your first session.', 'sessions', 1),
    (2, 'sessions-5', 'On the ice', 'Getting regular', 'Save 5 sessions.', 'sessions', 5),
    (3, 'sessions-10', 'On the ice', 'Ten sessions', 'Save 10 sessions.', 'sessions', 10),
    (4, 'sessions-25', 'On the ice', 'Twenty-five sessions', 'Save 25 sessions.', 'sessions', 25),
    (5, 'hour-1', 'On the ice', 'First hour', 'Spend an hour on the ice, all sessions together.', 'minutes', 60),
    (6, 'hours-10', 'On the ice', 'Ten hours', 'Spend 10 hours on the ice.', 'minutes', 600),
    (7, 'marathon', 'On the ice', 'Marathon', 'Spend 26.2 hours on the ice, a marathon''s worth.', 'minutes', 1572),
    (8, 'long-90', 'On the ice', 'Long haul', 'Spend 90 minutes on the ice in one session.', 'long90', 1),
    (9, 'first-landed', 'Jumps and skills', 'First landed', 'Land a jump for the first time.', 'firsts', 1),
    (10, 'landed-10', 'Jumps and skills', 'Ten landed', 'Land 10 jumps.', 'landed', 10),
    (11, 'landed-100', 'Jumps and skills', 'Hundred landed', 'Land 100 jumps.', 'landed', 100),
    (12, 'solid-1', 'Jumps and skills', 'Now Solid', 'Rate a skill Solid (4 stars) for the first time.', 'solids', 1),
    (13, 'solid-5', 'Jumps and skills', 'Five Solid', 'Get 5 different skills to Solid.', 'solids', 5),
    (14, 'pb-10', 'Jumps and skills', 'Climber', 'Beat your best rating 10 times.', 'pbs', 10),
    (15, 'lab-1', 'Jumps and skills', 'In the lab', 'Save a jump in Jump Lab.', 'jumplab', 1),
    (16, 'lab-10', 'Jumps and skills', 'Lab regular', 'Save 10 jumps in Jump Lab.', 'jumplab', 10),
    (17, 'stamp-1', 'Rinks and habits', 'First stamp', 'Check in at a rink.', 'stamps', 1),
    (18, 'rinks-5', 'Rinks and habits', 'Rink hopper', 'Skate at 5 different rinks.', 'stamps', 5),
    (19, 'report-5', 'Rinks and habits', 'Helping hand', 'Report on 5 sessions for other skaters.', 'reports', 5),
    (20, 'office-1', 'Rinks and habits', 'Off-ice', 'Log off-ice work.', 'office', 1),
    (21, 'office-10', 'Rinks and habits', 'Off-ice regular', 'Log off-ice work 10 times.', 'office', 10),
    (22, 'streak-2', 'Rinks and habits', 'Two weeks running', 'Close your goal ring 2 weeks in a row.', 'streak2', 1),
    (23, 'streak-4', 'Rinks and habits', 'A month of habit', 'Close your goal ring 4 weeks in a row.', 'streak4', 1),
    (24, 'challenge-5', 'Rinks and habits', 'Challenge accepted', 'Finish 5 weekly challenges.', 'challenges', 5))
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'group', f.grp, 'name', f.name, 'text', f.text, 'goal', f.goal,
      'progress', least(f.goal, coalesce((select max(c.total) from cum c where c.metric = f.metric), 0)),
      'earned', (select min(c.day) from cum c where c.metric = f.metric and c.total >= f.goal)) order by f.n), '[]'::jsonb)
  from defs f;
$$;

create function public.my_badges()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  items public.xp_item[];
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  items := public.all_items(uid);
  return public.badges_for(uid, items, public.progress_state(uid, items));
end;
$$;

-- ---------- 5. the inbox: only what was earned ----------

create table public.inbox_read (
  user_id uuid not null references auth.users on delete cascade,
  key text not null check (char_length(key) <= 80),
  read_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.inbox_read enable row level security;
revoke all on public.inbox_read from anon, authenticated;
-- A skater can read their own read marks (for "Download everything"); only mark_inbox_read writes them.
grant select on public.inbox_read to authenticated;
create policy "own read marks" on public.inbox_read for select to authenticated using (user_id = (select auth.uid()));
create policy "ready: read marks" on public.inbox_read as restrictive for all to authenticated using ((select public.account_ready()));
-- The same for which of their sessions they reported on (0009).
grant select on public.reported_sessions to authenticated;
create policy "own reported sessions" on public.reported_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy "ready: reported sessions" on public.reported_sessions as restrictive for all to authenticated using ((select public.account_ready()));

-- What the skater earned, newest first, at most 50: stamps, levels, badges, goal rings and challenges.
create function public.inbox_items(p_uid uuid)
returns table (key text, kind text, title text, detail text, day date)
language plpgsql
stable
set search_path = ''
as $$
declare
  items public.xp_item[] := public.all_items(p_uid);
  st jsonb := public.progress_state(p_uid, items);
begin
  if st is null then
    return;
  end if;
  return query
  with lv as (
    -- The day each level was reached, from each day's XP.
    select (d ->> 'day')::date as day, sum((d ->> 'xp')::integer) over (order by (d ->> 'day')::date) as total
    from jsonb_array_elements(st -> 'days') d
  ),
  levels as (
    -- XP to reach level n: 100 (n - 1) + 25 (n - 1)(n - 2), the sum of the approved level costs.
    select g.n as level, min(lv.day) as day
    from generate_series(2, 200) g(n) join lv on lv.total >= 100 * (g.n - 1) + 25 * (g.n - 1) * (g.n - 2)
    group by g.n
  ),
  stamps as (
    select t.rink_id, k.name, t.first_visit, row_number() over (order by t.first_visit, t.rink_id) as nth
    from public.rink_stamps t join public.rinks k on k.id = t.rink_id where t.user_id = p_uid
  ),
  everything as (
    select 'stamp:' || s.rink_id as key, 'stamp' as kind, 'New stamp: ' || s.name as title,
           'Your ' || s.nth || (case when s.nth % 100 between 11 and 13 then 'th' when s.nth % 10 = 1 then 'st' when s.nth % 10 = 2 then 'nd' when s.nth % 10 = 3 then 'rd' else 'th' end) || ' rink' as detail,
           s.first_visit as day
    from stamps s
    union all select 'level:' || l.level, 'level', 'Level ' || l.level, 'See what it unlocks on the level road', l.day from levels l
    union all select 'badge:' || (b ->> 'id'), 'badge', 'Badge: ' || (b ->> 'name'), b ->> 'text', (b ->> 'earned')::date
      from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null
    union all select 'ring:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD'), 'ring', 'Goal ring closed', 'Week of ' || to_char(date_trunc('week', r.v::date), 'FMMonth FMDD'), r.v::date
      from jsonb_array_elements_text(st -> 'ring_days') as r(v)
    union all select 'challenge:' || i.ref, 'challenge', 'Challenge done: ' || (i.parts ->> 'title'), '25 XP', i.day
      from unnest(items) i where i.kind = 'challenge'
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

create function public.my_inbox()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  return (
    with it as (select i.*, not exists (select 1 from public.inbox_read r where r.user_id = uid and r.key = i.key) as fresh from public.inbox_items(uid) i)
    select jsonb_build_object('unread', (select count(*) from it where it.fresh),
      'items', coalesce((select jsonb_agg(jsonb_build_object('key', it.key, 'kind', it.kind, 'title', it.title, 'detail', it.detail, 'day', it.day, 'new', it.fresh) order by it.day desc, it.key) from it), '[]'::jsonb)));
end;
$$;

-- Marks as read the items the skater was shown (p_keys; all of them when null): only keys the server itself lists, so
-- something earned after the inbox was opened stays new. The newest 500 marks are kept.
create function public.mark_inbox_read(p_keys text[] default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  keys text[];
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  keys := array(select i.key from public.inbox_items(uid) i where p_keys is null or i.key = any(p_keys[1:100]));
  insert into public.inbox_read (user_id, key) select uid, k from unnest(keys) k on conflict do nothing;
  delete from public.inbox_read r where r.user_id = uid
    and r.key not in (select r2.key from public.inbox_read r2 where r2.user_id = uid order by r2.read_at desc, r2.key limit 500);
end;
$$;

-- ---------- 5. the level road and the look it unlocks ----------

-- Every level from 2 to 20 unlocks something (Decided). Kinds: colour (avatar), foil (stamps), title (passport),
-- stickers (for the pond, used when the pond exists). The same list as public/js/game/rewards.js (a test checks).
create table public.level_rewards (
  level smallint primary key check (level between 2 and 100),
  kind text not null check (kind in ('colour', 'foil', 'title', 'stickers')),
  name text not null check (char_length(name) <= 40),
  value text not null check (char_length(value) <= 40)
);
insert into public.level_rewards (level, kind, name, value) values
  (2, 'colour', 'Avatar colour: Ice blue', '#9fd3f5'),
  (3, 'colour', 'Avatar colour: Berry', '#a33b72'),
  (4, 'stickers', 'Sticker pack: Snowflakes', 'snowflakes'),
  (5, 'colour', 'Avatar colour: Forest', '#1f7a4f'),
  (6, 'title', 'Passport title: Edge seeker', 'Edge seeker'),
  (7, 'colour', 'Avatar colour: Lilac', '#c9b8ff'),
  (8, 'foil', 'Foil shine on your stamps', 'foil'),
  (9, 'stickers', 'Sticker pack: Tracings', 'tracings'),
  (10, 'title', 'Passport title: Clean edges', 'Clean edges'),
  (11, 'colour', 'Avatar colour: Coral', '#c8402f'),
  (12, 'stickers', 'Sticker pack: Lodge lights', 'lodge-lights'),
  (13, 'colour', 'Avatar colour: Gold', '#f4c04e'),
  (14, 'stickers', 'Sticker pack: Winter lodge', 'winter-lodge'),
  (15, 'title', 'Passport title: Edge to edge', 'Edge to edge'),
  (16, 'colour', 'Avatar colour: Peach', '#ffb3a7'),
  (17, 'stickers', 'Sticker pack: Pond friends', 'pond-friends'),
  (18, 'stickers', 'Sticker pack: Aurora', 'aurora'),
  (19, 'colour', 'Avatar colour: Teal', '#127a73'),
  (20, 'title', 'Passport title: Lodge legend', 'Lodge legend');
alter table public.level_rewards enable row level security;
revoke all on public.level_rewards from anon, authenticated;
grant select on public.level_rewards to anon, authenticated;
create policy "anyone reads level rewards" on public.level_rewards for select to anon, authenticated using (true);

alter table public.profiles add column avatar_colour text check (avatar_colour ~ '^#[0-9a-f]{6}$'),
  add column title text check (char_length(title) <= 40);

-- Sets the skater's avatar colour and passport title (null for the starting colour, or no title). Each must be a reward
-- of a level the skater has reached, worked out here.
create function public.set_look(p_colour text, p_title text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lvl integer;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  lvl := (public.progress_state(uid, public.all_items(uid)) ->> 'level')::integer;
  if p_colour is not null and not exists (select 1 from public.level_rewards r where r.kind = 'colour' and r.value = p_colour and r.level <= lvl) then
    return jsonb_build_object('ok', false, 'why', 'That colour isn''t unlocked yet.');
  end if;
  if p_title is not null and not exists (select 1 from public.level_rewards r where r.kind = 'title' and r.value = p_title and r.level <= lvl) then
    return jsonb_build_object('ok', false, 'why', 'That title isn''t unlocked yet.');
  end if;
  update public.profiles set avatar_colour = p_colour, title = p_title where id = uid;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.rink_reports() from public;
grant execute on function public.rink_reports() to anon, authenticated;
revoke execute on function public.log_off_ice(date, text, integer) from public, anon;
grant execute on function public.log_off_ice(date, text, integer) to authenticated;
revoke execute on function public.week_challenges(uuid, date) from public, anon, authenticated;
revoke execute on function public.challenge_items(uuid) from public, anon, authenticated;
revoke execute on function public.my_challenges() from public, anon;
grant execute on function public.my_challenges() to authenticated;
revoke execute on function public.all_items(uuid) from public, anon, authenticated;
revoke execute on function public.progress_state(uuid, public.xp_item[]) from public, anon, authenticated;
revoke execute on function public.my_progress(text) from public, anon;
grant execute on function public.my_progress(text) to authenticated;
revoke execute on function public.badges_for(uuid, public.xp_item[], jsonb) from public, anon, authenticated;
revoke execute on function public.my_badges() from public, anon;
grant execute on function public.my_badges() to authenticated;
revoke execute on function public.inbox_items(uuid) from public, anon, authenticated;
revoke execute on function public.my_inbox() from public, anon;
grant execute on function public.my_inbox() to authenticated;
revoke execute on function public.mark_inbox_read(text[]) from public, anon;
grant execute on function public.mark_inbox_read(text[]) to authenticated;
revoke execute on function public.set_look(text, text) from public, anon;
grant execute on function public.set_look(text, text) to authenticated;
