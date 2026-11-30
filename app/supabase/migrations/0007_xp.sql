-- XP, levels and the weekly streak, worked out by the database (the owner approved the rules, 2026-11-29; ROADMAP.md
-- Decided, and LOG.md "plan for XP, levels, the streak and the kiss and cry"). Nothing here is a number the phone sends:
-- XP is replayed from the skater's own rows every time it is asked for, and never stored.

-- ---------- facts the server records itself ----------

-- When a row first reached the server (so "within 2 days" is the server's clock), and whether a session was on a day
-- the skater checked in at that rink (a yes or no kept from a check-in, as the check-in rule allows). The phone can't set
-- either: the trigger below overwrites whatever it sends.
alter table public.practice_sessions add column first_synced_at timestamptz,
  add column checked_in boolean not null default false;
update public.practice_sessions set first_synced_at = synced_at where first_synced_at is null;
alter table public.jump_results add column first_synced_at timestamptz;
update public.jump_results set first_synced_at = synced_at where first_synced_at is null;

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
      where c.user_id = new.user_id and c.rink_id = new.rink_id
        and (c.at at time zone coalesce(k.time_zone, 'America/Los_Angeles'))::date = new.date);
  end if;
  if tg_op = 'INSERT' then
    new.first_synced_at := now();
    if tg_table_name = 'practice_sessions' then new.checked_in := here; end if;
  else
    new.first_synced_at := old.first_synced_at;
    if tg_table_name = 'practice_sessions' then new.checked_in := old.checked_in or here; end if;
  end if;
  return new;
end;
$$;
create trigger sessions_facts before insert or update on public.practice_sessions for each row execute function public.stamp_row_facts();
create trigger jumps_facts before insert or update on public.jump_results for each row execute function public.stamp_row_facts();

-- ---------- the skater's own goal ring ----------

create table public.skater_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  weekly_goal smallint not null default 3 check (weekly_goal between 1 and 7),
  updated_at timestamptz not null default now()
);
alter table public.skater_settings enable row level security;
revoke all on public.skater_settings from anon, authenticated;
grant select, insert, update on public.skater_settings to authenticated;
create policy "own settings" on public.skater_settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: settings" on public.skater_settings as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));

-- ---------- what earns XP ----------

-- Every item that can earn XP for one skater: sessions, Jump Lab results and rink stamps, each with its day (in Pacific
-- time), its XP, why, and whether it may earn at all (on or after the account's first day, and reached the server within
-- 2 days, and not dated more than a day after it arrived). History from before the account still counts as history (a
-- personal best is measured against it) but earns nothing. Not for skaters to call: it takes a user id.
create function public.xp_items(p_uid uuid)
returns table (day date, kind text, ref text, xp integer, parts jsonb, eligible boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with prof as (
    select (p.created_at at time zone 'America/Los_Angeles')::date as start_day from public.profiles p where p.id = p_uid
  ),
  sess as (
    select s.id, s.date, s.minutes, s.saved_at, s.checked_in,
      (s.date >= (select start_day from prof)
        and s.first_synced_at is not null
        and s.first_synced_at < ((s.date + 3)::timestamp at time zone 'America/Los_Angeles')
        and s.date <= (s.first_synced_at at time zone 'America/Los_Angeles')::date + 1) as eligible
    from public.practice_sessions s where s.user_id = p_uid
  ),
  ent as (
    select e.session_id, e.skill_id, e.stars, coalesce(e.landed, 0) as landed,
      coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0) as tries,
      e.target_landed, e.target_of, e.target_stars, s.date, s.saved_at
    from public.practice_entries e join sess s on s.id = e.session_id
    where e.user_id = p_uid
  ),
  hist as (
    select ent.*, max(ent.stars) over w as best_before, sum(ent.landed) over w as landed_before
    from ent
    window w as (partition by ent.skill_id order by ent.date, ent.saved_at, ent.session_id rows between unbounded preceding and 1 preceding)
  ),
  scored as (
    select h.session_id,
      count(*) filter (where h.tries > 0 or h.stars > 0) as practiced,
      count(*) filter (where (h.target_of is not null and h.tries > 0 and h.landed >= h.target_landed and h.landed * h.target_of >= h.target_landed * h.tries)
                          or (h.target_stars is not null and h.stars > 0 and h.stars >= h.target_stars)) as targets,
      count(*) filter (where h.stars > 0 and coalesce(h.best_before, 0) > 0 and h.stars > h.best_before) as pbs,
      count(*) filter (where h.stars >= 4 and coalesce(h.best_before, 0) < 4) as solids,
      count(*) filter (where h.landed > 0 and coalesce(h.landed_before, 0) = 0) as firsts,
      sum(h.landed) as landed, sum(h.tries) filter (where h.landed + h.tries > 0) as tries
    from hist h group by h.session_id
  ),
  sx as (
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins,
      coalesce(c.practiced, 0) as practiced, coalesce(c.targets, 0) as targets, coalesce(c.pbs, 0) as pbs,
      coalesce(c.solids, 0) as solids, coalesce(c.firsts, 0) as firsts, coalesce(c.landed, 0) as landed, coalesce(c.tries, 0) as tries
    from sess s left join scored c on c.session_id = s.id
  ),
  jx as (
    select r.id, (coalesce(r.filmed_at, r.saved_at) at time zone 'America/Los_Angeles')::date as day, r.outcome, r.first_synced_at,
      r.outcome = 'landed' and not coalesce(bool_or(r.outcome = 'landed') over (partition by r.jump order by coalesce(r.filmed_at, r.saved_at), r.id rows between unbounded preceding and 1 preceding), false) as first
    from public.jump_results r where r.user_id = p_uid
  )
  select sx.date, 'session', sx.id,
    round((20 + sx.mins + 5 * sx.practiced + 10 * sx.targets + 10 * sx.pbs + 25 * sx.solids + 50 * sx.firsts) * (case when sx.checked_in then 1.5 else 1 end))::integer,
    jsonb_build_object('minutes', sx.mins, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
      'firsts', sx.firsts, 'landed', sx.landed, 'tries', sx.tries, 'checked_in', sx.checked_in),
    sx.eligible
  from sx
  union all
  select jx.day, 'jump', jx.id, 5 + (case when jx.first then 50 else 0 end), jsonb_build_object('first_landed', jx.first),
    jx.day >= (select start_day from prof) and jx.first_synced_at is not null
      and jx.first_synced_at < ((jx.day + 3)::timestamp at time zone 'America/Los_Angeles')
      and jx.day <= (jx.first_synced_at at time zone 'America/Los_Angeles')::date + 1
  from jx
  union all
  select t.first_visit, 'stamp', t.rink_id, 40, '{}'::jsonb, t.first_visit >= (select start_day from prof)
  from public.rink_stamps t where t.user_id = p_uid;
$$;

-- The skater's XP, level, today, this week and last week, the streak, and (when asked) one session's breakdown for the
-- kiss and cry. At most 300 XP a day. Level n to n + 1 costs 100 + 50 x (n - 1).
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
  goal integer;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  w record;
  d record;
  ring_days date[] := '{}';
  streak integer := 0;
  freezes integer := 2;
  met_run integer := 0;
  total integer := 0;
  today_xp integer := 0;
  lvl integer := 1;
  rest integer;
  cost integer;
  s record;
  s_day integer;
  sess jsonb := null;
  weeks jsonb := '{}'::jsonb;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = uid;
  goal := coalesce((select g.weekly_goal from public.skater_settings g where g.user_id = uid), 3);

  -- The goal ring, week by week from the account's first week: 30 XP on the day it closes. A finished week that missed
  -- uses a freeze if there is one (2 to start, one back for every 4 weeks met, at most 2), or ends the streak.
  for w in
    with wk as (select generate_series(date_trunc('week', start_day)::date, this_week, interval '7 days')::date as wk),
         c as (select date_trunc('week', i.day)::date as wk, count(*) as n, sum((i.parts ->> 'minutes')::integer) as minutes,
                      (array_agg(i.day order by i.day, i.ref))[goal] as ring_day
               from public.xp_items(uid) i where i.kind = 'session' and i.eligible group by 1)
    select wk.wk, coalesce(c.n, 0) as n, coalesce(c.minutes, 0) as minutes, c.ring_day from wk left join c on c.wk = wk.wk order by wk.wk
  loop
    if w.n >= goal then
      streak := streak + 1;
      met_run := met_run + 1;
      ring_days := ring_days || w.ring_day;
      if met_run % 4 = 0 and freezes < 2 then freezes := freezes + 1; end if;
    elsif w.wk < this_week then
      if streak > 0 and freezes > 0 then
        freezes := freezes - 1;
      else
        streak := 0;
      end if;
      met_run := 0;
    end if;
    if w.wk >= this_week - 7 then
      weeks := weeks || jsonb_build_object(case when w.wk = this_week then 'week' else 'last_week' end,
        jsonb_build_object('start', w.wk, 'sessions', w.n, 'minutes', w.minutes, 'goal', goal, 'met', w.n >= goal));
    end if;
  end loop;

  -- Each day's XP, at most 300.
  for d in
    select x.day, least(cap, sum(x.xp))::integer as xp, sum(x.xp)::integer as raw
    from (select i.day, i.xp from public.xp_items(uid) i where i.eligible
          union all select r, 30 from unnest(ring_days) r) x
    group by x.day
  loop
    total := total + d.xp;
    if d.day = today then today_xp := d.xp; end if;
    if weeks ? 'week' and d.day >= this_week then
      weeks := jsonb_set(weeks, '{week,xp}', to_jsonb(coalesce((weeks #>> '{week,xp}')::integer, 0) + d.xp));
    elsif weeks ? 'last_week' and d.day >= this_week - 7 and d.day < this_week then
      weeks := jsonb_set(weeks, '{last_week,xp}', to_jsonb(coalesce((weeks #>> '{last_week,xp}')::integer, 0) + d.xp));
    end if;
  end loop;

  rest := total;
  loop
    cost := 100 + 50 * (lvl - 1);
    exit when rest < cost;
    rest := rest - cost;
    lvl := lvl + 1;
  end loop;

  -- One session, for the kiss and cry: what it earned, and how much of it counted under the day's limit.
  if p_session is not null then
    select i.* into s from public.xp_items(uid) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      select coalesce(sum(x.xp), 0)::integer into s_day
      from (select i.day, i.xp from public.xp_items(uid) i where i.eligible and i.day = s.day
            union all select r, 30 from unnest(ring_days) r where r = s.day) x;
      sess := jsonb_build_object('xp', s.xp, 'eligible', s.eligible, 'parts', s.parts, 'day', s.day,
        'counted', case when not s.eligible then 0 else greatest(0, s.xp - greatest(0, s_day - cap)) end,
        'capped', s.eligible and s_day > cap,
        'ring_closed', s.day = any(ring_days));
    end if;
  end if;

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1),
    'today', today_xp, 'cap', cap, 'goal', goal, 'streak', streak, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week', 'session', sess);
end;
$$;

revoke execute on function public.stamp_row_facts() from public, anon, authenticated;
revoke execute on function public.xp_items(uuid) from public, anon, authenticated;
revoke execute on function public.my_progress(text) from public, anon;
grant execute on function public.my_progress(text) to authenticated;
