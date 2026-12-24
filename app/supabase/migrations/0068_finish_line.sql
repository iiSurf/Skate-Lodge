-- The finish line, and who sets the hours (the owner, 2026-12-23; drawn in design/new-look-mix-hours.jpg, approved the same day).
-- The president or the executive board sets a quarter's volunteer hours, never the skater. Everyone on the competition team who
-- reaches them crosses the finish line: a trophy the first time, and 150 XP once each quarter. Run after 0067.

-- ---------- crossing it ----------

-- One row for each quarter someone finished, whatever clubs they are in, so it pays once. It stands on its own, so what it
-- earned stays when the hours are tidied away, when the club asks for more later, and when its skater leaves.
create table public.hour_finishes (
  user_id uuid not null references auth.users on delete cascade,
  year integer not null,
  term text not null check (term in ('autumn', 'winter', 'spring')),
  club_id bigint references public.clubs on delete set null,
  needed integer not null check (needed >= 120),
  at timestamptz not null default now(),
  primary key (user_id, year, term)
);
create index hour_finishes_club on public.hour_finishes (club_id);
alter table public.hour_finishes enable row level security;
revoke all on public.hour_finishes from anon, authenticated;

-- Looks at one skater's quarter. It counts for someone on the team of a club with enough people, and from two hours up. fix: an
-- approval was just corrected or the quarter's days moved, so a finish it no longer reaches is taken back.
create function public.settle_finish(p_club bigint, p_uid uuid, p_year integer, p_term text, p_fix boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  q public.club_quarters;
  done integer;
begin
  select * into q from public.club_quarters x where x.club_id = p_club and x.year = p_year and x.term = p_term;
  if not found then
    return;
  end if;
  done := coalesce((select h.served from public.minutes_of(p_club, p_uid, q.starts, q.ends) h), 0);
  if p_fix then
    delete from public.hour_finishes f where f.user_id = p_uid and f.year = p_year and f.term = p_term and f.club_id = p_club and done < f.needed;
    -- Another club of theirs where the same quarter is done holds it instead.
    if found then
      perform public.settle_finish(o.club_id, p_uid, p_year, p_term, false) from public.club_quarters o where o.year = p_year and o.term = p_term and o.club_id <> p_club;
    end if;
  end if;
  if q.needed >= 120 and done >= q.needed and public.club_counts(p_club) and exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = p_uid and m.on_team) then
    insert into public.hour_finishes (user_id, year, term, club_id, needed) values (p_uid, p_year, p_term, p_club, q.needed) on conflict do nothing;
  end if;
end;
$$;
-- Hours approved, or corrected. A skater's own entry, still waiting, changes nothing, and nor do hours tidied away later.
create function public.on_hours_finish()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.settle_finish(new.club_id, new.user_id, q.year, q.term, true) from public.club_quarters q where q.club_id = new.club_id and new.day between q.starts and q.ends;
  return null;
end;
$$;
create trigger on_hours_finish after insert or update of state, minutes on public.club_hours for each row when (new.state <> 'waiting') execute function public.on_hours_finish();
-- Put on the team with the hours already done.
create function public.on_team_finish()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.settle_finish(new.club_id, new.user_id, q.year, q.term, false) from public.club_quarters q where q.club_id = new.club_id and q.year = public.school_year(public.la_today());
  return null;
end;
$$;
create trigger on_team_finish after update of on_team on public.club_members for each row when (new.on_team and not old.on_team) execute function public.on_team_finish();

-- The ones that pay: since any fresh start.
create function public.paid_finishes(p_uid uuid)
returns table (year integer, term text, club_id bigint, day date, needed integer)
language sql stable security definer set search_path = '' as $$
  select f.year, f.term, f.club_id, (f.at at time zone 'America/Los_Angeles')::date, f.needed from public.hour_finishes f
  where f.user_id = p_uid and f.at > coalesce((select x.at from public.fresh_starts x where x.user_id = p_uid), '-infinity');
$$;

-- ---------- XP and trophies ----------

-- As in 0061, with 150 XP for a quarter's hours.
create or replace function public.xp_items(p_uid uuid)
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
    select e.session_id, e.skill_id, e.stars::integer as stars, coalesce(e.landed, 0)::integer as landed,
      (coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0))::integer as tries,
      e.target_landed::integer as target_landed, e.target_of::integer as target_of, e.target_stars::integer as target_stars
    from public.practice_entries e join sess s on s.id = e.session_id
    where e.user_id = p_uid
  ),
  per_skill as (
    select en.session_id, en.skill_id, max(en.stars) as stars, sum(en.landed) as landed, s.date, s.first_synced_at
    from ent en join sess s on s.id = en.session_id group by en.session_id, en.skill_id, s.date, s.first_synced_at
  ),
  hist as (
    select p.*, max(p.stars) over w as best_before
    from per_skill p
    window w as (partition by p.skill_id order by p.date, p.first_synced_at, p.session_id rows between unbounded preceding and 1 preceding)
  ),
  -- Every landing, from both places, keyed by the jump it is; the first per jump is the one that pays.
  landings as (
    select coalesce(public.jump_of(p.skill_id) || ':1', 'skill:' || p.skill_id) as key, p.first_synced_at as at, 0 as src, p.session_id as ref
    from per_skill p where p.landed > 0
    union all
    select r.jump || ':' || r.level, r.first_synced_at, 1, r.id
    from public.jump_results r where r.user_id = p_uid and r.outcome = 'landed' and r.jump <> 'other'
      and not exists (select 1 from public.late_jumps lj where lj.user_id = p_uid and lj.jump_id = r.id) -- (second look, 2026-12-05)
  ),
  first_landings as (
    select distinct on (l.key) l.key, l.src, l.ref from landings l order by l.key, l.at nulls last, l.src, l.ref
  ),
  bests as (
    select h.session_id,
      count(*) filter (where h.stars > 0 and coalesce(h.best_before, 0) > 0 and h.stars > h.best_before) as pbs,
      count(*) filter (where h.stars >= 4 and coalesce(h.best_before, 0) < 4) as solids
    from hist h group by h.session_id
  ),
  firsts as (
    select f.ref as session_id, count(*) as firsts from first_landings f where f.src = 0 group by f.ref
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
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins, greatest(s.minutes, 0) as on_ice,
      exists (select 1 from public.reported_sessions rs where rs.user_id = p_uid and rs.session_id = s.id) as reported,
      coalesce(l.practiced, 0) as practiced, coalesce(l.targets, 0) as targets, coalesce(b.pbs, 0) as pbs,
      coalesce(b.solids, 0) as solids, coalesce(f.firsts, 0) as firsts, coalesce(l.landed, 0) as landed, coalesce(l.tries, 0) as tries
    from sess s left join lines l on l.session_id = s.id left join bests b on b.session_id = s.id left join firsts f on f.session_id = s.id
  ),
  jx as (
    -- (second look, 2026-12-05)
    select r.id, (coalesce(r.filmed_at, r.first_synced_at, r.saved_at) at time zone 'America/Los_Angeles')::date as day, r.first_synced_at,
      exists (select 1 from public.late_jumps lj where lj.user_id = p_uid and lj.jump_id = r.id) as late,
      exists (select 1 from first_landings f where f.src = 1 and f.ref = r.id) as first
    from public.jump_results r where r.user_id = p_uid
  )
  select (sx.date, 'session', sx.id,
    round((20 + sx.mins + 5 * sx.practiced + 10 * sx.targets + 10 * sx.pbs + 25 * sx.solids + 50 * sx.firsts) * (case when sx.checked_in then 1.5 else 1 end))::integer
      + (case when sx.reported then 5 else 0 end),
    jsonb_build_object('minutes', sx.mins, 'on_ice', sx.on_ice, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
      'firsts', sx.firsts, 'landed', sx.landed, 'tries', sx.tries, 'checked_in', sx.checked_in, 'reported', sx.reported),
    sx.eligible)::public.xp_item
  from sx
  union all
  select (jx.day, 'jump', jx.id, 5 + (case when jx.first then 50 else 0 end), jsonb_build_object('first_landed', jx.first),
    jx.day >= (select start_day from prof) and jx.first_synced_at is not null
      and jx.first_synced_at < public.window_end(jx.day)
      and jx.day <= (jx.first_synced_at at time zone 'America/Los_Angeles')::date + 1
      and not jx.late)::public.xp_item -- (second look, 2026-12-05)
  from jx
  union all
  select (t.first_visit, 'stamp', t.rink_id, 40, '{}'::jsonb, t.first_visit >= (select start_day from prof))::public.xp_item
  from public.rink_stamps t where t.user_id = p_uid
  union all
  select (e.day, 'event', e.what || ':' || e.ref, 40, jsonb_build_object('fund', e.fund, 'comp', e.comp), true)::public.xp_item
  from public.paid_visits(p_uid) e
  union all
  select (f.day, 'finish', f.year || ':' || f.term, 150, '{}'::jsonb, true)::public.xp_item
  from public.paid_finishes(p_uid) f;
$$;

-- As in 0061. A day's limit is on practice and events: the finish line's 150 come whole, whatever else that day held, and aren't
-- doubled. today stays what counts toward the day's limit.
create or replace function public.progress_state(p_uid uuid, p_items public.xp_item[])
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
  fresh date[];
begin
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = p_uid;
  if start_day is null then
    return null;
  end if;
  -- Fresh Ice days (0017): that day's practice counts twice, up to 600.
  fresh := array(select f.day from public.fresh_ice_days f where f.user_id = p_uid);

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
             from office o where not (o.rest_only and o.day in (select k.day from ice_days k))) x
           join wk on wk.wk = date_trunc('week', x.day)::date
           where not x.rest_only or x.rn <= least(2, wk.goal - 1)
         ),
         units as (
           select i.day, 'session:' || i.ref as ref, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer as minutes, 1 as ice from unnest(p_items) i where i.kind = 'session' and i.eligible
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
    -- A Fresh Ice day doubles that day's practice, not a new rink's stamp (sweep 08-b) or a club event.
    select y.day, y.daily, y.daily + y.whole as xp from (
      select x.day, least(case when x.day = any(fresh) then 2 * cap else cap end, coalesce(sum(x.xp) filter (where not x.finish), 0))::integer as daily, coalesce(sum(x.xp) filter (where x.finish), 0)::integer as whole
      from (select i.day, i.xp * (case when i.day = any(fresh) and i.kind not in ('stamp', 'event', 'finish') then 2 else 1 end) as xp, i.kind = 'finish' as finish from unnest(p_items) i where i.eligible
            union all select r, 30 * (case when r = any(fresh) then 2 else 1 end), false from unnest(ring_days) r) x
      group by x.day) y order by y.day
  loop
    total := total + d.xp;
    days := days || jsonb_build_array(jsonb_build_object('day', d.day, 'xp', d.xp));
    if d.day = today then today_xp := d.daily; end if;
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

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1), 'today', today_xp, 'cap', case when today = any(fresh) then 2 * cap else cap end, 'fresh_today', today = any(fresh),
    'goal', coalesce(goal_now, 3), 'streak', streak, 'best', best, 'marks', marks, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week',
    'ring_days', to_jsonb(ring_days), 'closers', to_jsonb(closers), 'days', days, 'counts', counts);
end;
$$;

-- As in 0061. The finish line's 150 aren't part of the day's limit, so a receipt says it was reached only when it was.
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
  without_items public.xp_item[];
  st jsonb;
  st0 jsonb;
  s public.xp_item;
  wk text;
  day_cap integer;
  raw integer;
  hw integer;
  sess jsonb := null;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  items := public.all_items(uid);
  st := public.progress_state(uid, items);
  if p_session is not null then
    select i.* into s from unnest(items) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      -- Everything as it would be without this session: its own item gone, and the homework worked out without it.
      without_items := array(select i from unnest(items) i where i.kind not in ('session', 'homework') or (i.kind = 'session' and i.ref <> s.ref))
        || array(select (d.done_day, 'homework', d.id::text, 15, jsonb_build_object('skill', h.skill_id), true)::public.xp_item
                 from public.homework_met(uid, s.ref) d join public.homework h on h.id = d.id);
      st0 := public.progress_state(uid, without_items);
      hw := (select count(*) from unnest(items) i where i.kind = 'homework') - (select count(*) from unnest(without_items) i where i.kind = 'homework');
      wk := date_trunc('week', s.day)::date::text;
      day_cap := case when exists (select 1 from public.fresh_ice_days f where f.user_id = uid and f.day = s.day) then 2 * cap else cap end;
      -- Doubled like progress_state: practice only, never a stamp (sweep 08-b) or a club event.
      select coalesce(sum(x.xp), 0)::integer into raw
      from (select i.xp * (case when day_cap > cap and i.kind not in ('stamp', 'event') then 2 else 1 end) as xp from unnest(items) i where i.eligible and i.kind <> 'finish' and i.day = s.day
            union all select 30 * (day_cap / cap) from jsonb_array_elements_text(st -> 'ring_days') r(v) where r.v::date = s.day) x;
      sess := jsonb_build_object('xp', s.xp, 'eligible', s.eligible, 'parts', s.parts, 'day', s.day,
        'added', case when s.eligible then greatest(0, (st ->> 'total')::integer - coalesce((st0 ->> 'total')::integer, 0)) else 0 end,
        'capped', s.eligible and raw > day_cap,
        'cap', day_cap, 'today', s.day = (now() at time zone 'America/Los_Angeles')::date, 'fresh', day_cap > cap,
        'homework', case when s.eligible then greatest(0, hw) else 0 end,
        'ring_closed', s.eligible
          and coalesce((st -> 'counts' -> wk ->> 0)::integer >= (st -> 'counts' -> wk ->> 1)::integer, false)
          and coalesce((st0 -> 'counts' -> wk ->> 0)::integer < (st0 -> 'counts' -> wk ->> 1)::integer, false));
    end if;
  end if;
  return (st - 'ring_days' - 'closers' - 'days' - 'marks' - 'best' - 'counts') || jsonb_build_object('session', sess);
end;
$$;

-- As in 0061, with the trophy for a quarter's hours.
create or replace function public.badges_for(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with start as (select (p.created_at at time zone 'America/Los_Angeles')::date as d from public.profiles p where p.id = p_uid),
  ev(metric, day, amount) as (
    select 'sessions', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'minutes', i.day, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'long90', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer >= 90
    union all select 'landed', i.day, (i.parts ->> 'landed')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, (i.parts ->> 'firsts')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible and (i.parts ->> 'first_landed')::boolean
    union all select 'solids', i.day, (i.parts ->> 'solids')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'pbs', i.day, (i.parts ->> 'pbs')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'jumplab', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible
    union all select 'stamps', i.day, 1 from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'reports', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce((i.parts ->> 'reported')::boolean, false)
    union all select 'events', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible
    union all select 'funds', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible and (i.parts ->> 'fund')::boolean
    union all select 'comps', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible and (i.parts ->> 'comp')::boolean
    union all select 'finishes', i.day, 1 from unnest(p_items) i where i.kind = 'finish' and i.eligible
    union all select 'challenges', i.day, 1 from unnest(p_items) i where i.kind = 'challenge'
    union all select 'office', o.day, 1 from public.office_logs o, start where o.user_id = p_uid and o.kind <> 'rest' and o.day >= start.d
    union all select 'keeper', (c.live_at at time zone 'America/Los_Angeles')::date, 1 from public.session_changes c
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong' and c.how in ('skaters', 'coach')
    union all select 'streak' || m.key, m.value::date, m.key::integer from jsonb_each_text(coalesce(p_state -> 'marks', '{}'::jsonb)) m
  ),
  daily as (select e.metric, e.day, sum(e.amount) as amount from ev e where e.amount > 0 group by e.metric, e.day),
  cum as (select d.metric, d.day, sum(d.amount) over (partition by d.metric order by d.day rows unbounded preceding) as total from daily d),
  defs(n, id, grp, name, text, metric, goal) as (values
    (-6, 'club-1', 'With your club', 'First club event', 'Come to a club event.', 'events', 1),
    (-5, 'club-5', 'With your club', 'Team regular', 'Come to club events on 5 days.', 'events', 5),
    (-4, 'club-10', 'With your club', 'Always there', 'Come to club events on 10 days.', 'events', 10),
    (-3, 'fund-1', 'With your club', 'First fundraiser', 'Help at a fundraiser.', 'funds', 1),
    (-2, 'fund-5', 'With your club', 'Helping hands', 'Help at fundraisers on 5 days.', 'funds', 5),
    (-1, 'finish-1', 'With your club', 'Finish line', 'Finish your team''s volunteer hours for a quarter.', 'finishes', 1),
    (0, 'comp-1', 'With your club', 'Team colours', 'Be at a competition with your club.', 'comps', 1),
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
    (22, 'streak-2', 'Rinks and habits', 'Two weeks running', 'Close your goal ring 2 weeks in a row.', 'streak2', 2),
    (23, 'streak-4', 'Rinks and habits', 'A month of habit', 'Close your goal ring 4 weeks in a row.', 'streak4', 4),
    (24, 'challenge-5', 'Rinks and habits', 'Challenge accepted', 'Finish 5 weekly challenges.', 'challenges', 5),
    (25, 'keeper-1', 'Rinks and habits', 'Rink Keeper', 'A schedule change of yours went live.', 'keeper', 1),
    (26, 'keeper-10', 'Rinks and habits', 'Rink Keeper 10', '10 schedule changes of yours went live.', 'keeper', 10),
    (27, 'keeper-50', 'Rinks and habits', 'Rink Keeper 50', '50 schedule changes of yours went live.', 'keeper', 50))
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'group', f.grp, 'name', f.name, 'text', f.text, 'goal', f.goal,
      'progress', least(f.goal, case when f.metric in ('streak2', 'streak4') then coalesce((p_state ->> 'best')::integer, 0)
        else coalesce((select max(c.total) from cum c where c.metric = f.metric), 0) end),
      'earned', (select min(c.day) from cum c where c.metric = f.metric and c.total >= f.goal)) order by f.n), '[]'::jsonb)
  from defs f;
$$;

-- As in 0061, and a line for each quarter finished.
create or replace function public.inbox_items(p_uid uuid)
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
    select t.rink_id, k.name, t.first_visit, row_number() over (order by t.first_visit, t.rink_id) as nth,
      count(*) over (partition by t.first_visit) as same_day
    from public.rink_stamps t join public.rinks k on k.id = t.rink_id where t.user_id = p_uid
  ),
  everything as (
    select 'stamp:' || s.rink_id as key, 'stamp' as kind, 'New stamp: ' || s.name as title,
           -- Two new rinks on one day have no order kept, so neither gets a number (bug hunt GAME-7).
           case when s.same_day > 1 then 'A new rink on your passport'
                else 'Your ' || s.nth || (case when s.nth % 100 between 11 and 13 then 'th' when s.nth % 10 = 1 then 'st' when s.nth % 10 = 2 then 'nd' when s.nth % 10 = 3 then 'rd' else 'th' end) || ' rink' end as detail,
           s.first_visit as day
    from stamps s
    union all select 'level:' || l.level, 'level', 'Level ' || l.level,
      case when l.level <= (select max(r.level) from public.level_rewards r) then 'See what it unlocks on the level road' else 'More rewards are coming' end, l.day from levels l
    union all select 'badge:' || (b ->> 'id'), 'badge', 'Badge: ' || (b ->> 'name'), b ->> 'text', (b ->> 'earned')::date
      from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null
    union all select 'ring:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD'), 'ring', 'Goal ring closed', 'Week of ' || to_char(date_trunc('week', r.v::date), 'FMMonth FMDD'), r.v::date
      from jsonb_array_elements_text(st -> 'ring_days') as r(v)
    union all select 'challenge:' || i.ref, 'challenge', 'Challenge done: ' || (i.parts ->> 'title'), '25 XP', i.day
      from unnest(items) i where i.kind = 'challenge'
    -- A session you picked changed (0017): what, and where the change came from, never who.
    union all select 'ice:' || a.what || ':' || c.id, 'ice',
      case when a.what = 'undone' and c.action = 'add' then 'Removed: ' || public.kind_words(c.kind)
           when a.what = 'undone' then 'Back as it was: ' || public.kind_words(c.kind)
           when c.action = 'cancel' then 'Cancelled: ' || public.kind_words(c.kind)
           when c.action = 'move' then 'Your ' || public.kind_words(c.kind) || ' changed'
           else 'New: ' || public.kind_words(c.kind) end,
      k.name || ' · ' || case when a.what = 'undone' and c.before is not null
                                then public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time)
                              when a.what = 'undone' or c.action = 'cancel' then public.when_words(c.day, c.start_time, c.end_time)
                              else 'now ' || public.when_words(c.day, c.start_time, c.end_time)
                                   || coalesce(' (was ' || public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time) || ')', '') end
        || ' · ' || case when a.what = 'undone' then 'A change was undone'
                         when c.how = 'skaters' then 'Confirmed by 2 skaters'
                         when c.how = 'coach' then 'Confirmed by a coach'
                         else 'Changed by a coach' end,
      (a.at at time zone 'America/Los_Angeles')::date
      from public.schedule_alerts a join public.session_changes c on c.id = a.change_id join public.rinks k on k.id = c.rink_id
      where a.user_id = p_uid
    -- Your own change went live: how many it reached, and the token.
    union all select 'kept:' || c.id, 'kept', 'Your change went live',
      k.name || ' · ' || concat_ws(' ',
        case when c.reach >= 3 then 'It reached ' || c.reach || ' skaters who count themselves.' end,
        case when exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'You earned a Fresh Ice token.' end,
        case when c.reach < 3 and not exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'Thanks for keeping it right.' end),
      (c.live_at at time zone 'America/Los_Angeles')::date
      from public.session_changes c join public.rinks k on k.id = c.rink_id
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong'
    -- A code for a new password was made for you, or used (0057).
    union all select 'password:' || w.id, 'password',
      case when w.used then 'Your password was changed with a code' else 'A new-password code was made for you' end,
      case when w.used then 'If that wasn''t you, tell Skate Lodge.' when w.by_club then 'By your club''s president. If you didn''t ask, tell Skate Lodge.' else 'By Skate Lodge. If you didn''t ask, tell us.' end,
      (w.at at time zone 'America/Los_Angeles')::date
      from public.password_notices w where w.user_id = p_uid
    union all select 'club:' || c.id, 'club', c.name || ' is ready', 'Open its link again to ask to join.', (c.open_at at time zone 'America/Los_Angeles')::date
      from public.club_waits w join public.clubs c on c.id = w.club_id and c.status = 'approved' and c.open_at is not null
      where w.user_id = p_uid and public.club_open_young(c.id)
    union all select 'came:' || v.what || ':' || v.ref, 'came', 'You were there: ' || v.title,
      case when exists (select 1 from unnest(items) i where i.kind = 'event' and i.ref = v.what || ':' || v.ref) then '40 XP' else 'Thanks for coming' end, (v.at at time zone 'America/Los_Angeles')::date
      from public.club_visits v where v.user_id = p_uid and v.at > coalesce((select f.at from public.fresh_starts f where f.user_id = p_uid), '-infinity')
    union all select 'finish:' || f.year || ':' || f.term, 'came', 'You finished your ' || f.term || ' hours', '150 XP', f.day from public.paid_finishes(p_uid) f
    -- A reminder the skater set on their club's calendar (0060). Its day has to be near, and they have to be in the club still.
    union all select 'remind:' || r.id, 'remind', t.title, public.day_words(t.day) || case when r.what = 'order' then ' · closes' else '' end, (r.due_at at time zone 'America/Los_Angeles')::date
      from public.club_reminders r cross join lateral public.club_thing(r.what, r.ref) t join public.club_members m on m.club_id = t.club_id and m.user_id = p_uid
      join public.clubs c on c.id = t.club_id and c.status = 'approved'
      where r.user_id = p_uid and r.due_at <= now() and r.due_at > now() - interval '14 days' and public.club_life_on()
        and (r.what <> 'order' or r.sent_at is not null or exists (select 1 from public.club_orders o where o.id = r.ref and o.closes_at > now()))
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

-- As in 0061, for the skater's own download.
create or replace function public.my_club_life()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'times', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'fundraiser', f.name, 'day', f.day, 'from', f.starts + make_interval(mins => f.each * p.slot), 'name_shown', p.shown) order by f.day, p.slot)
      from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id join public.clubs c on c.id = f.club_id where p.user_id = auth.uid()), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', h.what, 'day', h.day, 'minutes_asked', h.asked, 'minutes_approved', h.minutes, 'state', h.state, 'decided_at', h.decided_at, 'note', h.note) order by h.day, h.id)
      from public.club_hours h join public.clubs c on c.id = h.club_id where h.user_id = auth.uid()), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'sent_at', s.at, 'still_to_pay_when_cleared', s.due, 'things', (select jsonb_agg(jsonb_build_object('side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by i.id)
        from public.order_choices k join public.order_items i on i.id = k.item_id where k.order_id = o.id and k.user_id = auth.uid())) order by s.at)
      from public.orders_sent s join public.club_orders o on o.id = s.order_id join public.clubs c on c.id = o.club_id where s.user_id = auth.uid()), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'cents', y.cents, 'marked_at', y.at) order by y.at)
      from public.order_payments y join public.club_orders o on o.id = y.order_id join public.clubs c on c.id = o.club_id where y.user_id = auth.uid()), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', v.title, 'kind', v.kind, 'day', v.day, 'ticked_at', v.at) order by v.day, v.at)
      from public.club_visits v left join public.clubs c on c.id = v.club_id where v.user_id = auth.uid()), '[]'::jsonb),
    'hours_finished', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'year', f.year, 'quarter', f.term, 'minutes', f.needed, 'at', f.at) order by f.at)
      from public.hour_finishes f left join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('about', t.title, 'rings_at', r.due_at) order by r.due_at) from public.club_reminders r cross join lateral public.club_thing(r.what, r.ref) t where r.user_id = auth.uid()), '[]'::jsonb),
    'calendar_links', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'made_at', f.made_at) order by f.made_at) from public.club_feeds f join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb));
end;
$$;
-- ---------- who sets the hours ----------

-- As in 0060, and the executive board may too (the owner, 2026-12-23). Everyone else who has done enough already crosses the line at once.
create or replace function public.set_quarter(p_club bigint, p_term text, p_starts date, p_ends date, p_needed integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  yr integer := public.school_year(public.la_today());
  moved boolean;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_board(p_club) or p_term is null or p_term not in ('autumn', 'winter', 'spring') then
    return jsonb_build_object('ok', false);
  end if;
  if p_starts is null or p_ends is null or p_ends <= p_starts or p_ends > p_starts + 200 or p_starts < make_date(yr, 7, 1) or p_ends > make_date(yr + 1, 6, 30) then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if p_needed is null or p_needed not between 0 and 30000 then
    return jsonb_build_object('ok', false, 'why', 'minutes');
  end if;
  -- No day in two quarters: its hours would count twice.
  if exists (select 1 from public.club_quarters q where q.club_id = p_club and (q.year, q.term) <> (yr, p_term) and q.starts <= p_ends and q.ends >= p_starts) then
    return jsonb_build_object('ok', false, 'why', 'overlap');
  end if;
  if not public.safety_try('life', 400) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  moved := exists (select 1 from public.club_quarters q where q.club_id = p_club and q.year = yr and q.term = p_term and (q.starts, q.ends) <> (p_starts, p_ends));
  insert into public.club_quarters (club_id, year, term, starts, ends, needed) values (p_club, yr, p_term, p_starts, p_ends, p_needed)
    on conflict (club_id, year, term) do update set starts = excluded.starts, ends = excluded.ends, needed = excluded.needed;
  -- Whoever sets the hours doesn't cross by setting them: theirs is looked at when someone else approves hours or saves the quarter.
  -- Moved days: the same hours can't finish one quarter and then the next, so a finish these days no longer reach goes.
  perform public.settle_finish(p_club, x.user_id, yr, p_term, moved) from (
    select m.user_id from public.club_members m where m.club_id = p_club and m.on_team and m.user_id <> auth.uid()
    union select f.user_id from public.hour_finishes f where moved and f.club_id = p_club and f.year = yr and f.term = p_term) x;
  perform public.club_log(p_club, 'set ' || p_term || ' quarter: ' || public.minute_words(p_needed) || ' each');
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0060. can_edit: the hours, for the board too; can_team: who is on the team, for the president only.
create or replace function public.team_hours(p_club bigint, p_term text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q public.club_quarters;
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if p_term is null then
    q := public.quarter_now(p_club);
  else
    select * into q from public.club_quarters x where x.club_id = p_club and x.year = public.school_year(public.la_today()) and x.term = p_term;
  end if;
  return jsonb_build_object('ok', true, 'can_edit', true, 'can_team', public.my_role(p_club) = 'admin', 'term', coalesce(q.term, p_term, 'autumn'),
    'quarter', case when q.club_id is not null then jsonb_build_object('starts', q.starts, 'ends', q.ends, 'needed', q.needed) end,
    'year', public.school_year(public.la_today()),
    'team', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'served', coalesce(h.served, 0), 'waiting', coalesce(h.waiting, 0)) order by p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null left join lateral public.minutes_of(p_club, m.user_id, q.starts, q.ends) h on q.club_id is not null
      where m.club_id = p_club and m.on_team), '[]'::jsonb));
end;
$$;

-- As in 0060, and whether the quarter's hours crossed the finish line here.
create or replace function public.my_hours(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j record;
  yr integer := public.school_year(public.la_today());
begin
  perform public.ready_or_stop();
  select * into j from public.my_jobs(p_club);
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'president', j.role = 'admin', 'board', j.board, 'on_team', j.on_team, 'today', public.la_today(), 'now', (public.quarter_now(p_club)).term,
    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,
    'quarters', coalesce((select jsonb_agg(jsonb_build_object('term', q.term, 'starts', q.starts, 'ends', q.ends, 'needed', q.needed, 'served', h.served, 'waiting', h.waiting,
        'finish', (select jsonb_build_object('day', f.day, 'xp', 150, 'needed', f.needed) from public.paid_finishes(me) f where f.year = yr and f.term = q.term and f.club_id = p_club)) order by q.starts)
      from public.club_quarters q cross join lateral public.minutes_of(p_club, me, q.starts, q.ends) h where q.club_id = p_club and q.year = yr), '[]'::jsonb),
    -- The whole school year; the page shows one quarter of it at a time.
    'list', coalesce((select jsonb_agg(to_jsonb(x) order by x.day desc, x."from" desc nulls last, x.what) from (
      select h.id, h.what, h.day, h.state, h.asked, h.minutes, public.name_of(h.decided_by) as by, h.note, h.fundraiser_id is null and h.slot is null as own,
          (select f.starts + make_interval(mins => f.each * h.slot) from public.club_fundraisers f where f.id = h.fundraiser_id) as "from",
          (select f.starts + make_interval(mins => f.each * (h.slot + 1)) from public.club_fundraisers f where f.id = h.fundraiser_id) as until
        from public.club_hours h where h.club_id = p_club and h.user_id = me and public.school_year(h.day) = yr
      union all
      select null, f.name, f.day, 'waiting', f.each, 0, null, null, false, f.starts + make_interval(mins => f.each * p.slot), f.starts + make_interval(mins => f.each * (p.slot + 1))
        from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id
        where p.user_id = me and f.club_id = p_club and public.slot_from(f, p.slot + 1) <= now()
          and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = me)) x), '[]'::jsonb));
end;
$$;
-- ---------- what the new pages show ----------

-- As in 0060, with the next fundraiser (your own time first) and how many are on the board, for the Club page's tiles.
create or replace function public.club_life(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j record;
  q public.club_quarters;
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  select * into j from public.my_jobs(p_club);
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  q := public.quarter_now(p_club);
  return jsonb_build_object('ok', true, 'president', j.role = 'admin', 'board', j.board, 'purchaser', j.purchaser, 'on_team', j.on_team, 'today', today,
    'coming', coalesce((select jsonb_agg(to_jsonb(x) order by x.day, x.at nulls first, x.title) from (select * from public.club_days(p_club, today, today + 180) d
        where d.what <> 'order' or exists (select 1 from public.club_orders o where o.id = d.ref and o.closes_at > now()) order by d.day, d.at nulls first, d.title limit 4) x), '[]'::jsonb),
    'open', (select coalesce(sum(public.places_open(f)), 0) from public.club_fundraisers f where f.club_id = p_club and f.day >= today),
    'fundraisers', (select count(*) from public.club_fundraisers f where f.club_id = p_club and f.day >= today),
    'next', (select jsonb_build_object('name', x.name, 'day', x.day, 'at', coalesce(x.mine, x.starts), 'mine', x.mine is not null) from (
        select f.*, (select min(f.starts + make_interval(mins => f.each * p.slot)) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = me and public.slot_from(f, p.slot + 1) > now()) as mine
        from public.club_fundraisers f where f.club_id = p_club and public.slot_from(f, public.slots_in(f)) > now()) x order by x.mine is null, x.day, x.starts, x.id limit 1),
    'on_board', (select count(*) from public.club_members m join public.profiles u on u.id = m.user_id and u.closed_at is null where m.club_id = p_club and (m.board or m.role = 'admin')),
    'hours', case when q.club_id is not null then (select jsonb_build_object('term', q.term, 'needed', q.needed, 'ends', q.ends, 'served', h.served, 'waiting', h.waiting) from public.minutes_of(p_club, me, q.starts, q.ends) h) end,
    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,
    'order', (select jsonb_build_object('name', o.name, 'closes', o.closes_at, 'sent', exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = me))
      from public.club_orders o where o.club_id = p_club and o.opened_at is not null and o.closes_at > now() order by o.closes_at limit 1));
end;
$$;

-- As in 0060, with how long each time is, and when yours starts.
create or replace function public.club_fundraisers_list(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_run', public.is_board(p_club), 'list', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'place', f.place, 'day', f.day, 'from', f.starts, 'until', f.ends, 'each', f.each,
      'my_from', (select min(f.starts + make_interval(mins => f.each * p.slot)) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid()),
      'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', f.day < today,
      'mine', (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid())) order by f.day, f.starts, f.id)
    from public.club_fundraisers f where f.club_id = p_club and f.day >= today - 60), '[]'::jsonb));
end;
$$;

-- As in 0060, with the faces the club already sees on its list of members.
create or replace function public.fundraiser(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  f public.club_fundraisers;
  boss boolean;
  over boolean;
begin
  perform public.ready_or_stop();
  select * into f from public.club_fundraisers x where x.id = p_id;
  if not found or not public.in_club_life(f.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  boss := public.is_board(f.club_id);
  over := f.day < public.la_today();
  return jsonb_build_object('ok', true, 'id', f.id, 'club', f.club_id, 'name', f.name, 'place', f.place, 'details', f.details, 'day', f.day, 'from', f.starts, 'until', f.ends, 'each', f.each, 'people', f.people,
    'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', over, 'can_run', boss, 'can_type', public.is_adult(me), 'remind', public.my_reminders_on('fundraiser', f.id),
    'slots', (select jsonb_agg(jsonb_build_object('n', s, 'from', f.starts + make_interval(mins => f.each * s), 'until', f.starts + make_interval(mins => f.each * (s + 1)), 'started', public.slot_from(f, s) <= now(),
        'taken', (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s),
        'mine', exists (select 1 from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s and p.user_id = me),
        -- Once the day is past, only the people who run it see who was there. Someone either side of a block is a taken place with
        -- no name, for the board too; once their time has ended they are in 'came', since their hours still need approving.
        'who', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.shown, u.username), 'username', u.username, 'colour', u.avatar_colour, 'outfit', u.outfit, 'wearing', u.wearing, 'me', p.user_id = me) order by p.at)
          from public.fundraiser_places p join public.profiles u on u.id = p.user_id and u.closed_at is null
          where p.fundraiser_id = f.id and p.slot = s and (p.user_id = me or ((boss or not over) and not public.is_blocked_between(me, p.user_id)))), '[]'::jsonb)) order by s)
      from generate_series(0, public.slots_in(f) - 1) s),
    'came', case when boss then coalesce((select jsonb_agg(jsonb_build_object('slot', p.slot, 'from', f.starts + make_interval(mins => f.each * p.slot), 'until', f.starts + make_interval(mins => f.each * (p.slot + 1)),
        'name', coalesce(p.shown, u.username), 'username', u.username, 'colour', u.avatar_colour, 'outfit', u.outfit, 'wearing', u.wearing, 'me', p.user_id = me, 'asked', f.each,
        'state', coalesce(h.state, 'waiting'), 'minutes', h.minutes, 'by', public.name_of(h.decided_by), 'note', h.note) order by p.slot, p.at)
      from public.fundraiser_places p join public.profiles u on u.id = p.user_id and u.closed_at is null left join public.club_hours h on h.fundraiser_id = f.id and h.slot = p.slot and h.user_id = p.user_id
      where p.fundraiser_id = f.id and public.slot_from(f, p.slot + 1) <= now()), '[]'::jsonb) end);
end;
$$;
-- ---------- who may call what ----------

revoke execute on function public.settle_finish(bigint, uuid, integer, text, boolean), public.on_hours_finish(), public.on_team_finish(), public.paid_finishes(uuid) from public, anon, authenticated;

-- Everyone who had finished before this.
select public.settle_finish(q.club_id, m.user_id, q.year, q.term, false) from public.club_quarters q join public.club_members m on m.club_id = q.club_id and m.on_team;
-- On the day the last of those hours was approved, so that a fresh start since then stays fresh.
update public.hour_finishes f set at = coalesce((select max(h.decided_at) from public.club_hours h join public.club_quarters q on q.club_id = h.club_id and q.year = f.year and q.term = f.term
  where h.club_id = f.club_id and h.user_id = f.user_id and h.state = 'yes' and h.day between q.starts and q.ends), f.at);
