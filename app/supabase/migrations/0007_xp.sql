-- XP, levels and the weekly streak, worked out by the database (the owner approved the rules, 2026-11-29; ROADMAP.md
-- Decided, and LOG.md "plan for XP, levels, the streak and the kiss and cry"). Nothing here is a number the phone sends:
-- XP is replayed from the skater's own rows every time it is asked for, and never stored.
-- Reworked after its separate review the same night (LOG.md): late edits earn nothing, a new weekly goal never rewrites
-- past weeks, the work is done once per request, and the kiss and cry is told exactly what one session added.

-- ---------- facts the server records itself ----------

-- When a row first reached the server (so "within 2 days" is the server's clock), and whether a session was on a day
-- the skater checked in at that rink (a yes or no kept from a check-in, as the check-in rule allows). The phone can't set
-- either: the trigger below overwrites whatever it sends.
alter table public.practice_sessions add column first_synced_at timestamptz,
  add column checked_in boolean not null default false;
update public.practice_sessions set first_synced_at = synced_at where first_synced_at is null;
alter table public.jump_results add column first_synced_at timestamptz;
update public.jump_results set first_synced_at = synced_at where first_synced_at is null;

-- Sessions changed after their window (the day + 2 more, Pacific) earn nothing. Kept apart from the session so the phone
-- can never write or clear it: no skater can reach this table.
create table public.late_sessions (
  user_id uuid not null,
  session_id text not null,
  primary key (user_id, session_id),
  foreign key (user_id, session_id) references public.practice_sessions (user_id, id) on delete cascade
);
alter table public.late_sessions enable row level security;
revoke all on public.late_sessions from anon, authenticated;

-- A day in a rink's own time zone, or Pacific if the zone is unknown.
create function public.rink_day(p_at timestamptz, p_tz text)
returns date
language plpgsql
stable
set search_path = ''
as $$
begin
  return (p_at at time zone coalesce(p_tz, 'America/Los_Angeles'))::date;
exception when others then
  return (p_at at time zone 'America/Los_Angeles')::date;
end;
$$;

-- The end of a session's window: midnight Pacific at the start of its day + 3.
create function public.window_end(p_date date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select ((p_date + 3)::timestamp at time zone 'America/Los_Angeles');
$$;

create function public.stamp_row_facts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  here boolean := false;
begin
  if tg_table_name = 'practice_sessions' then
    here := new.rink_id is not null and exists (
      select 1 from public.checkins c join public.rinks k on k.id = c.rink_id
      where c.user_id = new.user_id and c.rink_id = new.rink_id and public.rink_day(c.at, k.time_zone) = new.date);
  end if;
  if tg_op = 'INSERT' then
    new.first_synced_at := now();
    if tg_table_name = 'practice_sessions' then new.checked_in := here; end if;
  else
    new.first_synced_at := old.first_synced_at;
    if tg_table_name = 'practice_sessions' then
      -- Worked out again only when the rink or the day changes; a session sent again unchanged keeps its flag.
      new.checked_in := case when (new.rink_id, new.date) is distinct from (old.rink_id, old.date) then here else old.checked_in end;
      -- A change to what earns, after the window: the session earns nothing from now on.
      if (new.minutes, new.date, new.rink_id) is distinct from (old.minutes, old.date, old.rink_id) and now() >= public.window_end(old.date) then
        insert into public.late_sessions (user_id, session_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger sessions_facts before insert or update on public.practice_sessions for each row execute function public.stamp_row_facts();
create trigger jumps_facts before insert or update on public.jump_results for each row execute function public.stamp_row_facts();

-- An entry added, changed or removed after its session's window: the session earns nothing from now on.
create function public.flag_late_entries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then
    return new;
  end if;
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if exists (select 1 from public.practice_sessions s where s.user_id = r.user_id and s.id = r.session_id and now() >= public.window_end(s.date)) then
    insert into public.late_sessions (user_id, session_id) values (r.user_id, r.session_id) on conflict do nothing;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger entries_late after insert or update or delete on public.practice_entries for each row execute function public.flag_late_entries();

-- ---------- the skater's own goal ring, week by week ----------

-- Each goal holds from its week on. A change made in a week with no session yet starts that week; otherwise it starts
-- next week, so a goal can't be lowered on Sunday to close this week's ring, and past weeks never change.
create table public.weekly_goals (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  from_week date not null check (extract(isodow from from_week) = 1),
  goal smallint not null check (goal between 1 and 7),
  primary key (user_id, from_week)
);
alter table public.weekly_goals enable row level security;
revoke all on public.weekly_goals from anon, authenticated;
grant select on public.weekly_goals to authenticated;
create policy "own goals" on public.weekly_goals for select to authenticated using (user_id = (select auth.uid()));
create policy "ready: goals" on public.weekly_goals as restrictive for all to authenticated using ((select public.account_ready()));

create function public.set_weekly_goal(p_goal integer)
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
                 then this_week + 7 else this_week end;
  insert into public.weekly_goals (user_id, from_week, goal) values (uid, starts, p_goal)
    on conflict (user_id, from_week) do update set goal = excluded.goal;
  return jsonb_build_object('ok', true, 'from_week', starts, 'goal', p_goal);
end;
$$;

-- ---------- what earns XP ----------

create type public.xp_item as (day date, kind text, ref text, xp integer, parts jsonb, eligible boolean);

-- Every item that can earn XP for one skater: sessions, Jump Lab results and rink stamps, each with its day (Pacific),
-- its XP, why, and whether it may earn (on or after the account's first day, reached the server within 2 days, not dated
-- more than a day after it arrived, and not changed after its window). History from before the account still counts as
-- history (a personal best is measured against it) but earns nothing. Order is the server's (first arrival), never the
-- phone's own times. Not for skaters to call: it takes a user id.
create function public.xp_items(p_uid uuid)
returns setof public.xp_item
language sql
stable
security definer
set search_path = ''
as $$
  with prof as (
    select (p.created_at at time zone 'America/Los_Angeles')::date as start_day from public.profiles p where p.id = p_uid
  ),
  sess as (
    select s.id, s.date, s.minutes, s.checked_in, s.first_synced_at,
      (s.date >= (select start_day from prof)
        and s.first_synced_at is not null
        and s.first_synced_at < public.window_end(s.date)
        and s.date <= (s.first_synced_at at time zone 'America/Los_Angeles')::date + 1
        and not exists (select 1 from public.late_sessions l where l.user_id = p_uid and l.session_id = s.id)) as eligible
    from public.practice_sessions s where s.user_id = p_uid
  ),
  ent as (
    select e.session_id, e.skill_id, e.stars, coalesce(e.landed, 0) as landed,
      coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0) as tries,
      e.target_landed, e.target_of, e.target_stars
    from public.practice_entries e join sess s on s.id = e.session_id
    where e.user_id = p_uid
  ),
  -- One line per session and skill, so the same skill twice in a session counts once for bests and firsts.
  per_skill as (
    select en.session_id, en.skill_id, max(en.stars) as stars, sum(en.landed) as landed, s.date, s.first_synced_at
    from ent en join sess s on s.id = en.session_id group by en.session_id, en.skill_id, s.date, s.first_synced_at
  ),
  hist as (
    select p.*, max(p.stars) over w as best_before, sum(p.landed) over w as landed_before
    from per_skill p
    window w as (partition by p.skill_id order by p.date, p.first_synced_at, p.session_id rows between unbounded preceding and 1 preceding)
  ),
  bests as (
    select h.session_id,
      count(*) filter (where h.stars > 0 and coalesce(h.best_before, 0) > 0 and h.stars > h.best_before) as pbs,
      count(*) filter (where h.stars >= 4 and coalesce(h.best_before, 0) < 4) as solids,
      count(*) filter (where h.landed > 0 and coalesce(h.landed_before, 0) = 0) as firsts
    from hist h group by h.session_id
  ),
  lines as (
    select en.session_id,
      count(distinct en.skill_id) filter (where en.tries > 0 or en.stars > 0) as practiced,
      count(*) filter (where (en.target_of is not null and en.tries > 0 and en.landed >= en.target_landed and en.landed * en.target_of >= en.target_landed * en.tries)
                          or (en.target_stars is not null and en.stars > 0 and en.stars >= en.target_stars)) as targets,
      sum(en.landed) as landed, sum(en.tries) as tries
    from ent en group by en.session_id
  ),
  sx as (
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins,
      coalesce(l.practiced, 0) as practiced, coalesce(l.targets, 0) as targets, coalesce(b.pbs, 0) as pbs,
      coalesce(b.solids, 0) as solids, coalesce(b.firsts, 0) as firsts, coalesce(l.landed, 0) as landed, coalesce(l.tries, 0) as tries
    from sess s left join lines l on l.session_id = s.id left join bests b on b.session_id = s.id
  ),
  jx as (
    select r.id, (coalesce(r.filmed_at, r.saved_at) at time zone 'America/Los_Angeles')::date as day, r.first_synced_at,
      r.outcome = 'landed' and not coalesce(bool_or(r.outcome = 'landed') over (partition by r.jump order by r.first_synced_at, r.id rows between unbounded preceding and 1 preceding), false) as first
    from public.jump_results r where r.user_id = p_uid
  )
  select (sx.date, 'session', sx.id,
    round((20 + sx.mins + 5 * sx.practiced + 10 * sx.targets + 10 * sx.pbs + 25 * sx.solids + 50 * sx.firsts) * (case when sx.checked_in then 1.5 else 1 end))::integer,
    jsonb_build_object('minutes', sx.mins, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
      'firsts', sx.firsts, 'landed', sx.landed, 'tries', sx.tries, 'checked_in', sx.checked_in),
    sx.eligible)::public.xp_item
  from sx
  union all
  select (jx.day, 'jump', jx.id, 5 + (case when jx.first then 50 else 0 end), jsonb_build_object('first_landed', jx.first),
    jx.day >= (select start_day from prof) and jx.first_synced_at is not null
      and jx.first_synced_at < public.window_end(jx.day)
      and jx.day <= (jx.first_synced_at at time zone 'America/Los_Angeles')::date + 1)::public.xp_item
  from jx
  union all
  select (t.first_visit, 'stamp', t.rink_id, 40, '{}'::jsonb, t.first_visit >= (select start_day from prof))::public.xp_item
  from public.rink_stamps t where t.user_id = p_uid;
$$;

-- The skater's XP, level, today, this week and last week, the streak, and (when asked) one session's breakdown for the
-- kiss and cry, with exactly what it added (its own XP and any goal ring it closed, within the day's limit).
-- At most 300 XP a day. Level n to n + 1 costs 100 + 50 x (n - 1).
create function public.my_progress(p_session text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cap constant integer := 300;
  start_day date;
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  items public.xp_item[];
  w record;
  d record;
  goal_now integer;
  ring_days date[] := '{}';
  streak integer := 0;
  freezes integer := 2;
  met_run integer := 0;
  total integer := 0;
  today_xp integer := 0;
  lvl integer := 1;
  rest integer;
  cost integer;
  s public.xp_item;
  wk_n integer;
  wk_goal integer;
  ring_by_it boolean := false;
  with_it integer;
  without_it integer;
  sess jsonb := null;
  weeks jsonb := '{}'::jsonb;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = uid;
  -- Everything that can earn, worked out once.
  items := array(select x from public.xp_items(uid) x);

  -- The goal ring, week by week from the account's first week, each week with the goal in force then (3 until one is
  -- set): 30 XP on the day it closes. A finished week that missed uses a freeze if there is one (2 to start, one back for
  -- every 4 weeks met, at most 2), or ends the streak.
  for w in
    with wk as (select generate_series(date_trunc('week', start_day)::date, this_week, interval '7 days')::date as wk),
         c as (select date_trunc('week', i.day)::date as wk, array_agg(i.day order by i.day, i.ref) as days, sum((i.parts ->> 'minutes')::integer) as minutes
               from unnest(items) i where i.kind = 'session' and i.eligible group by 1)
    select wk.wk, coalesce(cardinality(c.days), 0) as n, coalesce(c.minutes, 0) as minutes, c.days,
           coalesce((select g.goal from public.weekly_goals g where g.user_id = uid and g.from_week <= wk.wk order by g.from_week desc limit 1), 3) as goal
    from wk left join c on c.wk = wk.wk order by wk.wk
  loop
    if w.n >= w.goal then
      streak := streak + 1;
      met_run := met_run + 1;
      ring_days := ring_days || w.days[w.goal];
      if met_run % 4 = 0 and freezes < 2 then freezes := freezes + 1; end if;
    elsif w.wk < this_week then
      if streak > 0 and freezes > 0 then
        freezes := freezes - 1;
      else
        streak := 0;
      end if;
      met_run := 0;
    end if;
    if w.wk = this_week then goal_now := w.goal; end if;
    if w.wk >= this_week - 7 then
      weeks := weeks || jsonb_build_object(case when w.wk = this_week then 'week' else 'last_week' end,
        jsonb_build_object('start', w.wk, 'sessions', w.n, 'minutes', w.minutes, 'goal', w.goal, 'met', w.n >= w.goal, 'xp', 0));
    end if;
  end loop;

  -- Each day's XP, at most 300.
  for d in
    select x.day, least(cap, sum(x.xp))::integer as xp
    from (select i.day, i.xp from unnest(items) i where i.eligible
          union all select r, 30 from unnest(ring_days) r) x
    group by x.day
  loop
    total := total + d.xp;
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

  -- One session, for the kiss and cry: what it earned, and what it added to the total (its own XP, plus the goal ring if
  -- this session is the one that closed it, within that day's limit).
  if p_session is not null then
    select i.* into s from unnest(items) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      if s.eligible then
        select count(*) into wk_n from unnest(items) i
          where i.kind = 'session' and i.eligible and date_trunc('week', i.day) = date_trunc('week', s.day);
        wk_goal := coalesce((select g.goal from public.weekly_goals g where g.user_id = uid and g.from_week <= date_trunc('week', s.day)::date order by g.from_week desc limit 1), 3);
        ring_by_it := wk_n >= wk_goal and wk_n - 1 < wk_goal;
      end if;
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

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1),
    'today', today_xp, 'cap', cap, 'goal', coalesce(goal_now, 3), 'streak', streak, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week', 'session', sess);
end;
$$;

revoke execute on function public.stamp_row_facts() from public, anon, authenticated;
revoke execute on function public.flag_late_entries() from public, anon, authenticated;
revoke execute on function public.rink_day(timestamptz, text) from public, anon, authenticated;
revoke execute on function public.window_end(date) from public, anon, authenticated;
revoke execute on function public.xp_items(uuid) from public, anon, authenticated;
revoke execute on function public.set_weekly_goal(integer) from public, anon;
grant execute on function public.set_weekly_goal(integer) to authenticated;
revoke execute on function public.my_progress(text) from public, anon;
grant execute on function public.my_progress(text) to authenticated;
