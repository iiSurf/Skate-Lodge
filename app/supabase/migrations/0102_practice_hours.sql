-- Practice hours for a club's team, letting someone in on one screen, and the club's history for its whole board (the owner,
-- 2026-12-30, "Yes, build it all"; design/practice-leaderboard.jpg, -2, -3 and -4). Run after 0101, before the new pages. Safe while
-- the old pages are live, and safe to run twice. The plan and "What could a stranger do with this?" are in LOG.md, 2026-12-30.
--
-- What counts is worked out here, never taken from the page: both ends of a skate are this server's own clock, and whether the rink had
-- ice then is looked up here. Google's terms (5e) let no copy of a calendar be kept once a day has passed, so for a rink read from
-- Google only our own answer (ice, none, not known) is kept with a skate. The times themselves are kept only for a rink that said yes
-- in writing to more than its calendar (page and browser sources, 0042).

insert into public.kill_switches (name, enabled) values ('practice_hours', true) on conflict (name) do nothing;

alter table public.club_quarters add column if not exists practice integer;
alter table public.club_quarters drop constraint if exists club_quarters_practice;
alter table public.club_quarters add constraint club_quarters_practice check (practice between 60 and 30000); -- minutes each; null: no goal
alter table public.club_members add column if not exists practice boolean not null default false, -- the board asks it of them
  add column if not exists practice_since timestamptz, add column if not exists practice_started timestamptz, -- they tapped Start: nothing is shared before
  add column if not exists practice_told boolean not null default true, -- their own weekly heads up
  add column if not exists practice_asked date[] not null default '{}'; -- the days they asked to add time for, taken back or not

-- ---------- what is kept ----------

-- A skate that has begun, for someone with practice hours. One at a time.
create table if not exists public.practice_open (
  user_id uuid primary key references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  came timestamptz not null default now(),
  went timestamptz,
  late boolean not null default false, -- they typed when they stopped
  filled_at timestamptz,
  check (went is null or went > came)
);
-- Their check-ins, for 14 days, so a request for missed time can be looked at. checkins (0005) forgets after about 4 hours.
create table if not exists public.practice_checkins (
  user_id uuid not null references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, rink_id, at)
);
create index if not exists practice_checkins_at on public.practice_checkins (at);
-- The last 14 days' skating ice, only at rinks that allow it.
create table if not exists public.ice_kept (
  rink_id text not null references public.rinks on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  kind text not null,
  primary key (rink_id, date, start_time, end_time, kind)
);

create table if not exists public.practice_times (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  how text not null check (how in ('here', 'asked', 'team')), -- checked in at the rink; asked for afterwards; ticked by the board at a team practice
  rink_id text references public.rinks on delete set null,
  came timestamptz,
  went timestamptz,
  late boolean not null default false,
  filled_at timestamptz,
  asked integer not null check (asked between 0 and 1440), -- as it was first sent, always kept
  minutes integer not null check (minutes between 0 and 1440), -- what counts now
  ice text check (ice in ('yes', 'none', 'unknown')),
  slots jsonb, -- [{kind, from, to}], only where a rink's times may be kept
  seen_in timestamptz, -- asked: their check-in at that rink that day
  tracked boolean, -- asked: whether they tracked a session that day
  date_id bigint, -- team: which practice on the calendar
  state text not null check (state in ('yes', 'waiting', 'no')),
  why text check (why in ('left', 'longer', 'noice', 'away', 'mistake')),
  decided_by uuid references auth.users on delete set null,
  decided_at timestamptz,
  bare boolean not null default false, -- its rink and times are gone: 30 days after the quarter, or they left the club
  made_at timestamptz not null default now(),
  check (decided_by is distinct from user_id)
);
create index if not exists practice_times_who on public.practice_times (club_id, user_id, day);
create index if not exists practice_times_user on public.practice_times (user_id);
create unique index if not exists practice_times_team on public.practice_times (date_id, user_id) where how = 'team';

create table if not exists public.practice_off (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  kind text check (kind in ('sick', 'hurt', 'exams', 'away', 'other')), -- null once the quarter is long over
  from_day date not null,
  to_day date not null,
  state text not null default 'waiting' check (state in ('waiting', 'yes', 'no')),
  decided_by uuid references auth.users on delete set null,
  decided_at timestamptz,
  made_at timestamptz not null default now(),
  check (to_day >= from_day and to_day <= from_day + 100),
  check (decided_by is distinct from user_id)
);
create index if not exists practice_off_who on public.practice_off (club_id, user_id);
create index if not exists practice_off_user on public.practice_off (user_id);

-- One of each a quarter, whichever club it was reached in, and theirs to keep.
create table if not exists public.practice_medals (
  user_id uuid not null references auth.users on delete cascade,
  year integer not null,
  term text not null check (term in ('autumn', 'winter', 'spring')),
  medal text not null check (medal in ('bronze', 'silver', 'gold')),
  club_id bigint references public.clubs on delete set null,
  needed integer not null,
  at timestamptz not null default now(),
  primary key (user_id, year, term, medal)
);
create index if not exists practice_medals_club on public.practice_medals (club_id);

-- A quarter in one line each, for the board's summary: 2 years, only while they are in the club.
create table if not exists public.practice_totals (
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  year integer not null,
  term text not null check (term in ('autumn', 'winter', 'spring')),
  ended date not null,
  goal integer, -- after time off; null: practice hours weren't asked of them
  practiced integer not null,
  days_off integer not null,
  volunteer integer not null,
  needed integer, -- volunteer minutes; null: not on the competition team
  primary key (club_id, user_id, year, term)
);
create index if not exists practice_totals_user on public.practice_totals (user_id);

create table if not exists public.practice_nudges (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  club_id bigint not null references public.clubs on delete cascade,
  short integer not null, -- minutes they'd be under an even pace in three days
  at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists practice_nudges_user on public.practice_nudges (user_id, at desc);
create index if not exists practice_nudges_club on public.practice_nudges (club_id);

do $$ declare t text; begin
  foreach t in array array['practice_open', 'practice_checkins', 'ice_kept', 'practice_times', 'practice_off', 'practice_medals', 'practice_totals', 'practice_nudges'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- changing a long function without copying it ----------

-- As in 0075: made again from its own text, so who may call it and whose rights it runs with stay as they were. Each old piece has to
-- be there exactly once, or the new one already, and anything else stops the script.
create or replace function pg_temp.swap(p_name text, variadic p_pairs text[]) returns void language plpgsql as $$
declare
  def text;
  was text;
  n integer;
begin
  select pg_get_functiondef(p.oid) into strict def from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_name;
  was := def;
  for i in 1 .. cardinality(p_pairs) by 2 loop
    continue when position(p_pairs[i + 1] in def) > 0;
    n := (length(def) - length(replace(def, p_pairs[i], ''))) / length(p_pairs[i]);
    if n <> 1 then
      raise exception '0102: % has the old words % times, not once: %', p_name, n, left(p_pairs[i], 80);
    end if;
    def := replace(def, p_pairs[i], p_pairs[i + 1]);
  end loop;
  if def <> was then
    execute def;
  end if;
end;
$$;

-- ---------- ice, and what counts ----------

create or replace function public.practice_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.club_life_on() and coalesce((select k.enabled from public.kill_switches k where k.name = 'practice_hours'), false);
$$;

-- A rink's skating ice one day. may_keep: its times may be kept with a skate.
create or replace function public.ice_on(p_rink text, p_day date)
returns table (starts time, ends time, kind text, may_keep boolean) language sql stable security definer set search_path = '' as $$
  select s.start_time, s.end_time, s.kind, x.via in ('page', 'browser') from public.sessions s join public.schedule_sources x on x.id = s.source_id
    where s.rink_id = p_rink and s.date = p_day and s.kind in ('freestyle', 'public', 'collegiate', 'adult')
  union
  select k.start_time, k.end_time, k.kind, true from public.ice_kept k where k.rink_id = p_rink and k.date = p_day;
$$;
-- Whether "no ice then" can be said at all: both its freestyle and its public ice were read, for that day.
create or replace function public.ice_known(p_rink text, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_day < public.la_today() then exists (select 1 from public.ice_kept k where k.rink_id = p_rink and k.date = p_day)
    else (select coalesce(bool_or(s.kind in ('mixed', 'freestyle')) and bool_or(s.kind in ('mixed', 'public')), false)
      from public.schedule_sources s join public.source_checks c on c.source_id = s.id
      where s.rink_id = p_rink and s.approved and c.last_ok > now() - interval '3 days' and (c.covered_from is null or p_day between c.covered_from and c.covered_to)) end;
$$;

-- What a stretch at a rink is worth in a club. From 30 minutes before skating ice to 15 after it, or a team practice on the club's own
-- calendar (p_team; never for someone under 18: a practice put on the calendar would tell the board when they skated). Sessions back to back are one stretch. Under 25 such minutes it isn't practice by itself, and someone has to look.
create or replace function public.practice_judge(p_club bigint, p_rink text, p_came timestamptz, p_went timestamptz, p_team boolean)
returns table (ice text, minutes integer, slots jsonb) language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := (p_came at time zone 'America/Los_Angeles')::date;
  stay integer := floor(extract(epoch from p_went - p_came) / 60);
  good integer;
begin
  with w as (
    select i.kind, i.starts, i.ends, i.may_keep, tstzrange(public.la_at(v_day, i.starts) - interval '30 minutes', public.la_at(v_day, i.ends) + interval '15 minutes') as r from public.ice_on(p_rink, v_day) i
    union all select 'team', d.at, d.until, true, tstzrange(public.la_at(v_day, d.at) - interval '30 minutes', public.la_at(v_day, d.until) + interval '15 minutes')
      from public.club_dates d where p_team and d.club_id = p_club and d.kind = 'practice' and d.day = v_day and d.last_day is null and d.at is not null and d.until is not null
  ), near as (select * from w where w.r && tstzrange(p_came, p_went)),
  cut as (select unnest(range_agg(n.r) * tstzmultirange(tstzrange(p_came, p_went))) as r from near n)
  select (select floor(coalesce(sum(extract(epoch from upper(c.r) - lower(c.r))), 0) / 60)::integer from cut c),
    (select jsonb_agg(distinct jsonb_build_object('kind', n.kind, 'from', left(n.starts::text, 5), 'to', left(n.ends::text, 5))) from near n where n.may_keep)
    into good, slots;
  if good >= 25 then
    ice := 'yes'; minutes := least(good, 1440);
  else
    ice := case when public.ice_known(p_rink, v_day) then 'none' else 'unknown' end;
    minutes := least(stay, 1440);
  end if;
  return next;
end;
$$;

-- The latest a skate that began then can be finished: 11:59 that night, or an hour after late ice.
create or replace function public.practice_until(p_rink text, p_came timestamptz)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select greatest(public.la_at(d.day + 1, '00:00'), (select max(public.la_at(d.day, i.ends)) + interval '1 hour' from public.ice_on(p_rink, d.day) i))
  from (select (p_came at time zone 'America/Los_Angeles')::date as day) d;
$$;
-- The caller's skate that has begun, if it can still be finished or shared.
create or replace function public.practice_begun(p_uid uuid)
returns public.practice_open language sql stable security definer set search_path = '' as $$
  select o from public.practice_open o where o.user_id = p_uid and now() < greatest(public.practice_until(o.rink_id, o.came), o.went + interval '1 hour');
$$;

-- A skate whose times are gone (bare) takes its whole day: an empty range would overlap every other one.
create or replace function public.practice_twice(p_club bigint, p_uid uuid, p_came timestamptz, p_went timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.practice_times t where t.club_id = p_club and t.user_id = p_uid and t.state <> 'no'
    and case when t.bare then t.day = (p_came at time zone 'America/Los_Angeles')::date else tstzrange(t.came, t.went) && tstzrange(p_came, p_went) end);
$$;

-- ---------- a quarter: the goal, the pace, what's done ----------

-- Days of approved time off between two days.
create or replace function public.practice_days_off(p_club bigint, p_uid uuid, p_from date, p_to date)
returns integer language sql stable security definer set search_path = '' as $$
  select count(distinct g)::integer from public.practice_off o cross join lateral generate_series(greatest(o.from_day, p_from), least(o.to_day, p_to), interval '1 day') g
  where o.club_id = p_club and o.user_id = p_uid and o.state = 'yes';
$$;
-- The goal without the share of the days off, to the nearest quarter of an hour.
create or replace function public.practice_goal(p_needed integer, p_off integer, p_starts date, p_ends date)
returns integer language sql immutable set search_path = '' as $$
  select case when p_off <= 0 then p_needed else greatest(0, (round(p_needed::numeric * (p_ends - p_starts + 1 - p_off) / (p_ends - p_starts + 1) / 15) * 15)::integer) end;
$$;

-- Where someone is. pace: an even pace up to the end of p_on, from the day the hours were first asked of them, days off left out.
-- Nobody is behind in their first week.
create or replace function public.practice_state(p_club bigint, p_uid uuid, q public.club_quarters, p_on date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := public.la_today();
  upto date := least(coalesce(p_on, today - 1), q.ends);
  since date := (select greatest(q.starts, coalesce((m.practice_since at time zone 'America/Los_Angeles')::date, q.starts)) from public.club_members m where m.club_id = p_club and m.user_id = p_uid);
  v_off integer := public.practice_days_off(p_club, p_uid, q.starts, q.ends);
  v_goal integer := public.practice_goal(q.practice, v_off, q.starts, q.ends);
  v_done integer;
  v_wait integer;
  whole integer := q.ends - since + 1 - public.practice_days_off(p_club, p_uid, since, q.ends);
  past integer := greatest(0, upto - since + 1) - public.practice_days_off(p_club, p_uid, since, upto);
  v_pace integer;
begin
  select coalesce(sum(t.minutes) filter (where t.state = 'yes'), 0), coalesce(sum(t.minutes) filter (where t.state = 'waiting'), 0) into v_done, v_wait
    from public.practice_times t where t.club_id = p_club and t.user_id = p_uid and t.day between q.starts and q.ends;
  v_pace := case when whole > 0 then floor(v_goal::numeric * greatest(0, past) / whole) else 0 end;
  return jsonb_build_object('goal', v_goal, 'done', v_done, 'waiting', v_wait, 'pace', v_pace, 'days_off', v_off,
    'behind', case when today >= since + 7 and v_pace - v_done >= 15 then v_pace - v_done else 0 end,
    'off_now', exists (select 1 from public.practice_off o where o.club_id = p_club and o.user_id = p_uid and o.state = 'yes' and today between o.from_day and o.to_day));
end;
$$;

-- Medals at half, three quarters and all of the goal, as volunteer hours finish (0068): a club of four, two hours or more. p_fix: time
-- was taken away, so a medal it no longer reaches goes.
create or replace function public.fix_medals(p_club bigint, p_uid uuid, q public.club_quarters)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.practice_medals x using (select public.practice_state(p_club, p_uid, q) as st) s
    where x.user_id = p_uid and x.year = q.year and x.term = q.term and x.club_id = p_club and q.practice is not null
      and (s.st ->> 'done')::integer < ceil((s.st ->> 'goal')::integer * case x.medal when 'bronze' then 0.5 when 'silver' then 0.75 else 1 end);
$$;
create or replace function public.settle_practice(p_club bigint, p_uid uuid, q public.club_quarters, p_fix boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  s jsonb;
  g integer;
begin
  if q.practice is null then
    return;
  end if;
  s := public.practice_state(p_club, p_uid, q);
  g := (s ->> 'goal')::integer;
  if p_fix then
    perform public.fix_medals(p_club, p_uid, q);
  end if;
  if g >= 60 and q.practice >= 120 and public.club_counts(p_club) and exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = p_uid and m.practice) then
    insert into public.practice_medals (user_id, year, term, medal, club_id, needed)
      select p_uid, q.year, q.term, v.medal, p_club, v.needed from (values ('bronze', ceil(g / 2.0)::integer), ('silver', ceil(g * 0.75)::integer), ('gold', g)) v(medal, needed)
      where (s ->> 'done')::integer >= v.needed on conflict do nothing;
  end if;
end;
$$;
create or replace function public.on_practice_time()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.settle_practice(new.club_id, new.user_id, q, tg_op = 'UPDATE') from public.club_quarters q where q.club_id = new.club_id and new.day between q.starts and q.ends;
  return null;
end;
$$;
drop trigger if exists on_practice_time_new on public.practice_times;
create trigger on_practice_time_new after insert on public.practice_times for each row when (new.state = 'yes') execute function public.on_practice_time();
drop trigger if exists on_practice_time on public.practice_times;
create trigger on_practice_time after update of minutes, state on public.practice_times for each row when ((old.minutes, old.state) is distinct from (new.minutes, new.state)) execute function public.on_practice_time();
-- Whoever changes the goal doesn't get a medal by changing it, and a goal put up again takes back what the lower one gave, theirs included.
create or replace function public.on_practice_goal()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.fix_medals(new.club_id, m.user_id, new) from public.club_members m where m.club_id = new.club_id;
  perform public.settle_practice(new.club_id, x.user_id, new, false) from (
    select m.user_id from public.club_members m where m.club_id = new.club_id and m.practice and m.user_id is distinct from auth.uid()) x;
  return null;
end;
$$;
drop trigger if exists on_practice_goal on public.club_quarters;
create trigger on_practice_goal after update of starts, ends, practice on public.club_quarters for each row
  when (new.practice is not null and (old.starts, old.ends, old.practice) is distinct from (new.starts, new.ends, new.practice)) execute function public.on_practice_goal();

-- ---------- check-ins, past ice, and team practices ----------

create or replace function public.has_practice(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.practice_on() and exists (select 1 from public.club_members m join public.clubs c on c.id = m.club_id and c.status = 'approved' where m.user_id = p_uid and m.practice and m.practice_started is not null);
$$;
create or replace function public.on_practice_checkin()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.has_practice(new.user_id) then
    insert into public.practice_checkins (user_id, rink_id, at) values (new.user_id, new.rink_id, new.at) on conflict do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists on_practice_checkin on public.checkins;
create trigger on_practice_checkin after insert or update of at on public.checkins for each row execute function public.on_practice_checkin();

create or replace function public.on_ice_gone()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.ice_kept (rink_id, date, start_time, end_time, kind)
    select g.rink_id, g.date, g.start_time, g.end_time, g.kind from gone g join public.schedule_sources x on x.id = g.source_id and x.approved and x.via in ('page', 'browser')
    where g.kind in ('freestyle', 'public', 'collegiate', 'adult') and g.date >= public.la_today() - 14 and public.la_at(g.date, g.start_time) <= now()
    on conflict do nothing;
  return null;
end;
$$;
drop trigger if exists on_ice_gone on public.sessions;
create trigger on_ice_gone after delete on public.sessions referencing old table as gone for each statement execute function public.on_ice_gone();

-- The board marked who was at a team practice: its length, less what they already have for the same minutes. For someone under 18, less all
-- they shared that day: the minutes in common would tell the board when they skated.
create or replace function public.on_team_practice()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare
  d public.club_dates;
  a timestamptz;
  b timestamptz;
  n integer;
  grown boolean;
begin
  if tg_op = 'DELETE' then
    if old.what = 'date' then
      delete from public.practice_times t where t.how = 'team' and t.date_id = old.ref and t.user_id = old.user_id;
      -- By the visit's own club and day: the practice itself may be gone from the calendar already.
      if found then
        perform public.settle_practice(old.club_id, old.user_id, q, true) from public.club_quarters q where q.club_id = old.club_id and old.day between q.starts and q.ends;
      end if;
    end if;
    return null;
  end if;
  select * into d from public.club_dates x where new.what = 'date' and x.id = new.ref and x.kind = 'practice' and x.last_day is null and x.at is not null and x.until is not null;
  if not found or not public.practice_on() then
    return null;
  end if;
  -- Held, as when they share a skate, so neither misses the other's minutes.
  perform 1 from public.club_members m where m.club_id = d.club_id and m.user_id = new.user_id and m.practice for no key update;
  if not found then
    return null;
  end if;
  grown := public.is_adult(new.user_id);
  a := public.la_at(d.day, d.at); b := public.la_at(d.day, d.until);
  n := floor(extract(epoch from b - a) / 60) - coalesce((select sum(case when t.bare or (not grown and t.how <> 'team') then t.minutes else least(t.minutes, floor(extract(epoch from least(t.went, b) - greatest(t.came, a)) / 60)) end)
    from public.practice_times t where t.club_id = d.club_id and t.user_id = new.user_id and t.state = 'yes'
      and case when t.bare or (not grown and t.how <> 'team') then t.day = d.day else tstzrange(t.came, t.went) && tstzrange(a, b) end), 0);
  if n > 0 then
    insert into public.practice_times (club_id, user_id, day, how, came, went, asked, minutes, state, date_id, decided_by, decided_at)
      values (d.club_id, new.user_id, d.day, 'team', a, b, n, n, 'yes', d.id, new.by_user, now()) on conflict do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists on_team_practice on public.club_visits;
create trigger on_team_practice after insert or delete on public.club_visits for each row execute function public.on_team_practice();

-- ---------- the skater ----------

-- My place in a club's practice hours, held, or nothing.
create or replace function public.my_practice_place(p_club bigint)
returns public.club_members language plpgsql volatile security definer set search_path = '' as $$
declare
  m public.club_members;
begin
  select * into m from public.club_members x where x.club_id = p_club and x.user_id = auth.uid() for no key update;
  if not found or not m.practice or not public.practice_on() or not public.in_club_life(p_club) then
    return null;
  end if;
  return m;
end;
$$;

-- Off: nothing more is shared. What was already counted stays until they take it back.
create or replace function public.start_practice(p_club bigint, p_on boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  m public.club_members;
begin
  perform public.ready_or_stop();
  if p_on then
    m := public.my_practice_place(p_club);
    if m.club_id is null then
      return jsonb_build_object('ok', false);
    end if;
    update public.club_members x set practice_started = coalesce(x.practice_started, now()) where x.club_id = p_club and x.user_id = auth.uid();
  else
    -- Stopping is always allowed, whatever is switched off.
    update public.club_members x set practice_started = null where x.club_id = p_club and x.user_id = auth.uid();
    perform public.forget_practice(auth.uid());
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
-- The 14-day record and a skate that has begun go when no club asks for them any more.
create or replace function public.forget_practice(p_uid uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.club_members m where m.user_id = p_uid and m.practice and m.practice_started is not null) then
    delete from public.practice_checkins c where c.user_id = p_uid;
    delete from public.practice_open o where o.user_id = p_uid;
  end if;
end;
$$;

create or replace function public.set_practice_heads_up(p_club bigint, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  update public.club_members m set practice_told = coalesce(p_on, false) where m.club_id = p_club and m.user_id = auth.uid() and m.practice;
  return jsonb_build_object('ok', found);
end;
$$;

-- What the session's own screens ask: whether anything here is for them, and the skate that has begun.
create or replace function public.practice_now()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.practice_open;
begin
  perform public.ready_or_stop();
  if not public.practice_on() then
    return jsonb_build_object('ok', true, 'on', false);
  end if;
  o := public.practice_begun(me);
  return jsonb_build_object('ok', true, 'on', public.has_practice(me),
    'open', case when o.user_id is not null then public.practice_card(o) end);
end;
$$;
-- A skate that has begun, as its skater sees it, and what it would be worth in each club.
create or replace function public.practice_card(o public.practice_open)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rink', o.rink_id, 'rink_name', (select k.name from public.rinks k where k.id = o.rink_id), 'came', o.came, 'went', o.went, 'late', o.late, 'until', public.practice_until(o.rink_id, o.came),
    'ice', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'from', left(i.starts::text, 5), 'to', left(i.ends::text, 5)) order by i.starts, i.ends) from public.ice_on(o.rink_id, (o.came at time zone 'America/Los_Angeles')::date) i), '[]'::jsonb),
    'known', public.ice_known(o.rink_id, (o.came at time zone 'America/Los_Angeles')::date),
    'clubs', case when o.went is not null then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'ice', j.ice, 'minutes', j.minutes, 'twice', public.practice_twice(c.id, o.user_id, o.came, o.went)) order by c.name)
      from public.club_members m join public.clubs c on c.id = m.club_id and c.status = 'approved' cross join lateral public.practice_judge(c.id, o.rink_id, o.came, o.went, public.is_adult(o.user_id)) j
      where m.user_id = o.user_id and m.practice and m.practice_started is not null), '[]'::jsonb) end);
$$;

-- Arrived. It is a check-in like any other (0006), with its limits. p_new: the one begun before is given up.
create or replace function public.practice_in(p_rink text, p_new boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.practice_open;
  r jsonb;
begin
  perform public.ready_or_stop();
  if not public.has_practice(me) then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('life', 400) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  r := public.check_in(p_rink);
  if not (r ->> 'ok')::boolean then
    return jsonb_build_object('ok', false, 'why', 'rink', 'said', r ->> 'why');
  end if;
  o := public.practice_begun(me);
  if o.user_id is not null and not coalesce(p_new, false) then
    return jsonb_build_object('ok', true, 'again', true, 'open', public.practice_card(o));
  end if;
  insert into public.practice_open as x (user_id, rink_id) values (me, r ->> 'rink')
    on conflict (user_id) do update set rink_id = excluded.rink_id, came = now(), went = null, late = false, filled_at = null returning * into o;
  return jsonb_build_object('ok', true, 'again', false, 'open', public.practice_card(o));
end;
$$;

-- Done. p_rink: still at the rink, so it ends now. p_went: they left without finishing, and say when they stopped.
create or replace function public.practice_out(p_rink text default null, p_went timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.practice_open;
  v_until timestamptz;
begin
  perform public.ready_or_stop();
  select * into o from public.practice_open x where x.user_id = me for update;
  if not found or not public.has_practice(me) then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  v_until := public.practice_until(o.rink_id, o.came);
  if (select b.user_id from public.practice_begun(me) b) is null then
    delete from public.practice_open x where x.user_id = me;
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  if p_rink is not null then
    if p_rink <> o.rink_id then
      return jsonb_build_object('ok', false, 'why', 'elsewhere');
    end if;
    p_went := least(now(), v_until);
  elsif p_went is null or p_went <= o.came or p_went > least(now(), v_until) then
    return jsonb_build_object('ok', false, 'why', 'time');
  end if;
  if p_went < o.came + interval '25 minutes' then
    return jsonb_build_object('ok', false, 'why', 'short');
  end if;
  update public.practice_open x set went = p_went, late = p_rink is null, filled_at = case when p_rink is null then now() end where x.user_id = me returning * into o;
  return jsonb_build_object('ok', true, 'open', public.practice_card(o));
end;
$$;

create or replace function public.practice_drop()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  delete from public.practice_open o where o.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- The skater's yes, each time. No ice then: it waits for someone on the board.
create or replace function public.practice_share(p_clubs bigint[])
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.practice_open;
  j record;
  c bigint;
  m public.club_members;
  had text[];
  out jsonb := '[]'::jsonb;
  v_day date;
begin
  perform public.ready_or_stop();
  select * into o from public.practice_open x where x.user_id = me for update;
  if not found or o.went is null or (select b.user_id from public.practice_begun(me) b) is null or coalesce(cardinality(p_clubs), 0) not between 1 and 8 then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  v_day := (o.came at time zone 'America/Los_Angeles')::date;
  had := array(select x.year || x.term || x.medal from public.practice_medals x where x.user_id = me);
  for c in select distinct u from unnest(p_clubs) u order by u loop
    m := public.my_practice_place(c);
    continue when m.club_id is null or m.practice_started is null or public.practice_twice(c, me, o.came, o.went);
    select * into j from public.practice_judge(c, o.rink_id, o.came, o.went, public.is_adult(me));
    insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, late, filled_at, asked, minutes, ice, slots, state)
      values (c, me, v_day, 'here', o.rink_id, o.came, o.went, o.late, o.filled_at, j.minutes, j.minutes, j.ice, j.slots, case when j.ice = 'none' then 'waiting' else 'yes' end);
    out := out || jsonb_build_object('club', c, 'minutes', j.minutes, 'state', case when j.ice = 'none' then 'waiting' else 'yes' end,
      'now', (select public.practice_state(c, me, q) - 'pace' - 'behind' from public.club_quarters q where q.club_id = c and v_day between q.starts and q.ends and q.practice is not null));
  end loop;
  if out = '[]'::jsonb then
    return jsonb_build_object('ok', false, 'why', 'twice');
  end if;
  delete from public.practice_open x where x.user_id = me;
  return jsonb_build_object('ok', true, 'sent', out, 'won', coalesce((select jsonb_agg(jsonb_build_object('term', x.term, 'medal', x.medal) order by x.needed) from public.practice_medals x
    where x.user_id = me and x.year || x.term || x.medal <> all (had)), '[]'::jsonb));
end;
$$;

-- Their own, taken back. What a board member ticked at a team practice isn't theirs to take off, and a no stays, so asking again shows as
-- asking again. It goes with the rest 30 days after the quarter, or when they leave.
create or replace function public.take_back_practice(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.practice_times;
begin
  perform public.ready_or_stop();
  delete from public.practice_times x where x.id = p_id and x.user_id = auth.uid() and x.how <> 'team' and x.state <> 'no' returning * into t;
  if not found then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  perform public.settle_practice(t.club_id, t.user_id, q, true) from public.club_quarters q where q.club_id = t.club_id and t.day between q.starts and q.ends;
  return jsonb_build_object('ok', true);
end;
$$;

-- "I skated and forgot to track it", within 7 days. Everything the board reads beside it is gathered here, not sent by the skater.
create or replace function public.ask_practice(p_club bigint, p_rink text, p_day date, p_from time, p_until time)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m public.club_members;
  a timestamptz := public.la_at(p_day, p_from);
  b timestamptz := public.la_at(case when p_until <= p_from then p_day + 1 else p_day end, p_until);
  j record;
  n integer;
begin
  perform public.ready_or_stop();
  m := public.my_practice_place(p_club);
  if m.club_id is null or m.practice_started is null or not exists (select 1 from public.rinks k where k.id = p_rink) then
    return jsonb_build_object('ok', false);
  end if;
  if p_day is null or p_day not between public.la_today() - 7 and public.la_today() then
    return jsonb_build_object('ok', false, 'why', 'week');
  end if;
  -- Past midnight only for late ice.
  if a is null or b is null or b > now() or b - a > interval '12 hours' or b > public.la_at(p_day + 1, '02:00') then
    return jsonb_build_object('ok', false, 'why', 'time');
  end if;
  n := floor(extract(epoch from b - a) / 60);
  if n < 25 then
    return jsonb_build_object('ok', false, 'why', 'short');
  end if;
  if public.practice_twice(p_club, me, a, b) then
    return jsonb_build_object('ok', false, 'why', 'twice');
  end if;
  if (select count(*) from public.practice_times t where t.club_id = p_club and t.user_id = me and t.how = 'asked' and t.state = 'waiting') >= 5 then
    return jsonb_build_object('ok', false, 'why', 'waiting');
  end if;
  if not public.safety_try('hours', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select * into j from public.practice_judge(p_club, p_rink, a, b, public.is_adult(me));
  insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, asked, minutes, ice, slots, seen_in, tracked, state)
    values (p_club, me, p_day, 'asked', p_rink, a, b, n, n, j.ice, j.slots,
      public.practice_seen(me, p_rink, p_day, a), public.practice_tracked(me, p_day), 'waiting');
  update public.club_members x set practice_asked = x.practice_asked || p_day where x.club_id = p_club and x.user_id = me;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.ask_time_off(p_club bigint, p_kind text, p_from date, p_to date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m public.club_members;
begin
  perform public.ready_or_stop();
  m := public.my_practice_place(p_club);
  if m.club_id is null or p_kind is null or p_kind not in ('sick', 'hurt', 'exams', 'away', 'other') then
    return jsonb_build_object('ok', false);
  end if;
  -- Inside a quarter that has a goal, and not long over: an old week can't quietly shrink the goal.
  if p_from is null or p_to is null or p_to < p_from or p_from < public.la_today() - 30
     or not exists (select 1 from public.club_quarters q where q.club_id = p_club and q.practice is not null and p_from between q.starts and q.ends and p_to between q.starts and q.ends) then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if exists (select 1 from public.practice_off o where o.club_id = p_club and o.user_id = me and o.state <> 'no' and daterange(o.from_day, o.to_day, '[]') && daterange(p_from, p_to, '[]')) then
    return jsonb_build_object('ok', false, 'why', 'offtwice');
  end if;
  if (select count(*) from public.practice_off o where o.club_id = p_club and o.user_id = me and o.state = 'waiting') >= 5 then
    return jsonb_build_object('ok', false, 'why', 'waiting');
  end if;
  if not public.safety_try('hours', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.practice_off (club_id, user_id, kind, from_day, to_day) values (p_club, me, p_kind, p_from, p_to);
  return jsonb_build_object('ok', true);
end;
$$;
create or replace function public.take_back_time_off(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  delete from public.practice_off o where o.id = p_id and o.user_id = auth.uid() and o.state = 'waiting';
  return jsonb_build_object('ok', found) || case when found then '{}'::jsonb else '{"why": "gone"}'::jsonb end;
end;
$$;

-- What the board will read beside a request, before it is sent. Never whether teammates were there: asked for one time after another,
-- that would tell when others skate.
create or replace function public.see_practice(p_club bigint, p_rink text, p_day date, p_from time, p_until time)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  a timestamptz := public.la_at(p_day, p_from);
  b timestamptz := public.la_at(case when p_until <= p_from then p_day + 1 else p_day end, p_until);
  j record;
begin
  perform public.ready_or_stop();
  if not public.practice_on() or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = me and m.practice and m.practice_started is not null)
     or p_day is null or p_day not between public.la_today() - 7 and public.la_today() or a is null or b is null then
    return jsonb_build_object('ok', false);
  end if;
  select * into j from public.practice_judge(p_club, p_rink, a, b, public.is_adult(me));
  return jsonb_build_object('ok', true, 'minutes', floor(extract(epoch from b - a) / 60)::integer, 'ice', j.ice,
    'slots', coalesce(j.slots, (select jsonb_agg(jsonb_build_object('kind', i.kind, 'from', left(i.starts::text, 5), 'to', left(i.ends::text, 5)) order by i.starts) from public.ice_on(p_rink, p_day) i where tstzrange(public.la_at(p_day, i.starts), public.la_at(p_day, i.ends)) && tstzrange(a, b))),
    'seen_in', public.practice_seen(me, p_rink, p_day, a), 'tracked', public.practice_tracked(me, p_day));
end;
$$;
create or replace function public.practice_seen(p_uid uuid, p_rink text, p_day date, p_at timestamptz)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select c.at from public.practice_checkins c where c.user_id = p_uid and c.rink_id = p_rink and (c.at at time zone 'America/Los_Angeles')::date = p_day and c.at > now() - interval '14 days'
  order by abs(extract(epoch from c.at - p_at)) limit 1;
$$;
create or replace function public.practice_tracked(p_uid uuid, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.practice_sessions s where s.user_id = p_uid and s.date = p_day and s.minutes > 0);
$$;

-- Which adult teammates have counted time at the same rink over the same minutes, for the board. Someone under 18 isn't even counted: beside
-- the days the board sees, "and one more" would say which rink they were at. For the same reason it is never given for their own requests.
create or replace function public.practice_mates(t public.practice_times)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('n', count(distinct x.user_id), 'names', coalesce(jsonb_agg(distinct p.username), '[]'::jsonb))
  from public.practice_times x join public.profiles p on p.id = x.user_id and p.closed_at is null and p.age_band = '18+' join public.club_members m on m.club_id = x.club_id and m.user_id = x.user_id
  where t.rink_id is not null and x.club_id = t.club_id and x.user_id <> t.user_id and x.rink_id = t.rink_id and x.state = 'yes' and tstzrange(x.came, x.went) && tstzrange(t.came, t.went);
$$;
-- One skate, as its skater or an adult's board sees it; for someone under 18 the board gets the day and the length, and only yes or no
-- to what the server checked, never the rink or a time of day.
create or replace function public.practice_line(t public.practice_times, p_whole boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'day', t.day, 'how', t.how, 'minutes', t.minutes, 'asked', t.asked, 'ice', t.ice, 'late', t.late, 'state', t.state, 'why', t.why, 'bare', t.bare,
      'by', case when t.decided_by is not null then public.name_of(t.decided_by) end, 'at', t.decided_at, 'title', case when t.how = 'team' then (select d.title from public.club_dates d where d.id = t.date_id) end)
    || case when t.how = 'asked' then jsonb_build_object('seen', t.seen_in is not null, 'tracked', t.tracked) else '{}'::jsonb end
    || case when p_whole then jsonb_build_object('rink', (select k.name from public.rinks k where k.id = t.rink_id), 'came', t.came, 'went', t.went, 'filled_at', t.filled_at, 'seen_in', t.seen_in,
      -- Times that may not be kept can still be looked at while the day is on the schedule.
      'slots', coalesce(t.slots, (select jsonb_agg(jsonb_build_object('kind', i.kind, 'from', left(i.starts::text, 5), 'to', left(i.ends::text, 5)) order by i.starts) from public.ice_on(t.rink_id, t.day) i where t.day >= public.la_today()))) else '{}'::jsonb end;
$$;

create or replace function public.practice_quarter(p_club bigint, p_term text)
returns public.club_quarters language sql stable security definer set search_path = '' as $$
  select case when p_term is null then public.quarter_now(p_club) else (select q from public.club_quarters q where q.club_id = p_club and q.year = public.school_year(public.la_today()) and q.term = p_term) end;
$$;

create or replace function public.my_practice(p_club bigint, p_term text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m public.club_members;
  q public.club_quarters;
  o public.practice_open;
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  select * into m from public.club_members x where x.club_id = p_club and x.user_id = me;
  q := public.practice_quarter(p_club, p_term);
  o := public.practice_begun(me);
  return jsonb_build_object('ok', true, 'on', m.practice, 'started', m.practice_started is not null, 'told', m.practice_told, 'board', public.is_board(p_club), 'adult', public.is_adult(me),
    'open', case when o.user_id is not null then public.practice_card(o) end,
    'terms', coalesce((select jsonb_agg(x.term order by x.starts) from public.club_quarters x where x.club_id = p_club and x.year = public.school_year(public.la_today()) and x.practice is not null), '[]'::jsonb),
    'term', q.term, 'now', (public.quarter_now(p_club)).term,
    'quarter', case when q.practice is not null then jsonb_build_object('starts', q.starts, 'ends', q.ends, 'practice', q.practice) end,
    'state', case when q.practice is not null and m.practice then public.practice_state(p_club, me, q) end,
    'medals', case when q.club_id is not null then coalesce((select jsonb_agg(x.medal) from public.practice_medals x where x.user_id = me and x.year = q.year and x.term = q.term), '[]'::jsonb) end,
    -- What still waits for the board is there whatever the quarter, or its skater couldn't see it or take it back.
    'times', coalesce((select jsonb_agg(public.practice_line(t, true) order by t.day desc, t.id desc)
      from public.practice_times t where t.club_id = p_club and t.user_id = me and (q.club_id is null or t.state = 'waiting' or t.day between q.starts and q.ends)), '[]'::jsonb),
    'off', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'from', x.from_day, 'to', x.to_day, 'state', x.state, 'by', case when x.decided_by is not null then public.name_of(x.decided_by) end) order by x.from_day desc)
      from public.practice_off x where x.club_id = p_club and x.user_id = me and (q.club_id is null or x.state = 'waiting' or x.from_day between q.starts and q.ends)), '[]'::jsonb));
end;
$$;

-- Everyone in the club: who is keeping up, and nothing about anyone else, not even how many there are. Your own spot is only yours.
create or replace function public.club_ready(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  q public.club_quarters;
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  q := public.quarter_now(p_club);
  if q.practice is null or public.la_today() < q.starts then
    return jsonb_build_object('ok', true, 'on', false, 'board', public.is_board(p_club));
  end if;
  return (with s as (select m.user_id, m.practice_started is not null as begun, public.practice_state(p_club, m.user_id, q) as st from public.club_members m where m.club_id = p_club and m.practice)
    select jsonb_build_object('ok', true, 'on', true, 'term', q.term, 'ends', q.ends, 'board', public.is_board(p_club),
      'ready', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = me) order by p.username)
        from s join public.profiles p on p.id = s.user_id and p.closed_at is null
        where s.begun and (s.st ->> 'behind')::integer = 0 and (s.st ->> 'done')::integer > 0 and (p.id = me or not public.is_blocked_between(me, p.id))), '[]'::jsonb),
      'mine', (select jsonb_build_object('started', s.begun, 'ready', s.begun and (s.st ->> 'behind')::integer = 0 and (s.st ->> 'done')::integer > 0, 'to_go', (s.st ->> 'behind')::integer) from s where s.user_id = me)));
end;
$$;

-- ---------- the board ----------

create or replace function public.practice_board(p_club bigint, p_term text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q public.club_quarters;
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  q := public.practice_quarter(p_club, p_term);
  return jsonb_build_object('ok', true, 'term', coalesce(q.term, p_term, 'autumn'), 'year', public.school_year(public.la_today()),
    'quarter', case when q.club_id is not null then jsonb_build_object('starts', q.starts, 'ends', q.ends, 'practice', q.practice) end,
    'waiting', public.practice_to_look_at(p_club),
    'team', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = auth.uid(), 'started', m.practice_started is not null,
        'state', case when q.practice is not null then public.practice_state(p_club, m.user_id, q) end,
        'last', case when q.club_id is not null then (select jsonb_build_object('day', t.day, 'rink', case when p.age_band = '18+' then (select k.name from public.rinks k where k.id = t.rink_id) end)
          from public.practice_times t where t.club_id = p_club and t.user_id = m.user_id and t.state = 'yes' and t.day between q.starts and q.ends order by t.day desc, t.id desc limit 1) end) order by p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club and m.practice), '[]'::jsonb),
    'others', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = auth.uid(), 'on_team', m.on_team) order by p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club and not m.practice and (p.id = auth.uid() or not public.is_blocked_between(auth.uid(), p.id))), '[]'::jsonb));
end;
$$;

create or replace function public.practice_person(p_club bigint, p_username text, p_term text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  who public.profiles;
  m public.club_members;
  q public.club_quarters;
  grown boolean;
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  select * into who from public.profiles p where p.id = public.account_of(p_username) and p.closed_at is null;
  select * into m from public.club_members x where x.club_id = p_club and x.user_id = who.id and x.practice;
  if m.club_id is null then
    return jsonb_build_object('ok', false);
  end if;
  q := public.practice_quarter(p_club, p_term);
  grown := who.age_band = '18+' or who.id = auth.uid();
  return jsonb_build_object('ok', true, 'username', who.username, 'colour', who.avatar_colour, 'outfit', who.outfit, 'wearing', who.wearing, 'me', who.id = auth.uid(), 'adult', who.age_band = '18+', 'started', m.practice_started is not null,
    'term', q.term, 'quarter', case when q.club_id is not null then jsonb_build_object('starts', q.starts, 'ends', q.ends, 'practice', q.practice) end,
    'state', case when q.practice is not null then public.practice_state(p_club, who.id, q) end,
    'requests', (select count(*) from unnest(m.practice_asked) a where q.club_id is null or a between q.starts and q.ends),
    'times', coalesce((select jsonb_agg(public.practice_line(t, grown) || case when t.how = 'asked' and grown then jsonb_build_object('mates', public.practice_mates(t)) else '{}'::jsonb end order by t.day desc, t.id desc)
      from public.practice_times t where t.club_id = p_club and t.user_id = who.id and (q.club_id is null or t.day between q.starts and q.ends)), '[]'::jsonb),
    'off', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'from', x.from_day, 'to', x.to_day, 'state', x.state) order by x.from_day desc)
      from public.practice_off x where x.club_id = p_club and x.user_id = who.id and (q.club_id is null or x.from_day between q.starts and q.ends)), '[]'::jsonb));
end;
$$;

-- Counting, changing or not counting one skate. p_was: what the screen said it counts for now, null while it waits, so two people never
-- decide over each other. A change needs a reason, one of a few, and the skater sees it. Nobody decides their own.
create or replace function public.decide_practice(p_club bigint, p_id bigint, p_minutes integer, p_why text default null, p_was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.practice_times;
  stay integer;
  taken integer;
  v_name text;
  v_day text;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_board(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  perform 1 from public.club_members m where m.club_id = p_club and m.user_id = (select x.user_id from public.practice_times x where x.id = p_id and x.club_id = p_club) for no key update;
  select * into t from public.practice_times x where x.id = p_id and x.club_id = p_club for update;
  if not found or t.bare or t.how = 'team' or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = t.user_id)
     or p_was is distinct from (case t.state when 'yes' then t.minutes when 'no' then 0 end) then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  if t.user_id = auth.uid() then
    return jsonb_build_object('ok', false, 'why', 'own');
  end if;
  if p_minutes is null or p_minutes not between 0 and 720 then
    return jsonb_build_object('ok', false, 'why', 'minutes');
  end if;
  if p_minutes <> t.asked and (p_why is null or p_why not in ('left', 'longer', 'noice', 'away', 'mistake')) then
    return jsonb_build_object('ok', false, 'why', 'reason');
  end if;
  stay := floor(extract(epoch from t.went - t.came) / 60);
  -- Someone under 18: a refusal here would tell when they skated. The page shows what else is counted that day, and the board decides.
  taken := case when public.is_adult(t.user_id) then coalesce((select sum(case when x.bare then x.minutes else floor(extract(epoch from least(x.went, t.went) - greatest(x.came, t.came)) / 60) end) from public.practice_times x
    where x.club_id = p_club and x.user_id = t.user_id and x.id <> t.id and x.state = 'yes' and case when x.bare then x.day = t.day else tstzrange(x.came, x.went) && tstzrange(t.came, t.went) end), 0) else 0 end;
  if taken > 0 and p_minutes > greatest(0, stay - taken) then
    return jsonb_build_object('ok', false, 'why', 'twice');
  end if;
  if not public.safety_try('approve', 300) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  update public.practice_times x set minutes = case when p_minutes > 0 then p_minutes else x.minutes end, state = case when p_minutes > 0 then 'yes' else 'no' end,
    why = case when p_minutes <> t.asked then p_why end, decided_by = auth.uid(), decided_at = now() where x.id = p_id;
  v_name := public.name_of(t.user_id);
  v_day := to_char(t.day, 'FMMonth FMDD');
  perform public.club_log(p_club, case when p_minutes = 0 then 'said no to practice for ' || v_name || ' on ' || v_day
    when t.state = 'yes' then 'changed practice for ' || v_name || ' on ' || v_day || ' from ' || public.minute_words(t.minutes) || ' to ' || public.minute_words(p_minutes)
    else 'counted ' || public.minute_words(p_minutes) || ' of practice for ' || v_name || ' on ' || v_day end);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.decide_time_off(p_club bigint, p_id bigint, p_yes boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.practice_off;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_board(p_club) or not public.practice_on() or p_yes is null then
    return jsonb_build_object('ok', false);
  end if;
  select * into o from public.practice_off x where x.id = p_id and x.club_id = p_club for update;
  if not found or o.kind is null or o.state = (case when p_yes then 'yes' else 'no' end) or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = o.user_id) then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  if o.user_id = auth.uid() then
    return jsonb_build_object('ok', false, 'why', 'own');
  end if;
  if p_yes and exists (select 1 from public.practice_off x where x.club_id = p_club and x.user_id = o.user_id and x.id <> o.id and x.state = 'yes' and daterange(x.from_day, x.to_day, '[]') && daterange(o.from_day, o.to_day, '[]')) then
    return jsonb_build_object('ok', false, 'why', 'offtwice');
  end if;
  if not public.safety_try('approve', 300) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  update public.practice_off x set state = case when p_yes then 'yes' else 'no' end, decided_by = auth.uid(), decided_at = now() where x.id = p_id;
  -- A smaller goal can be a medal reached.
  perform public.settle_practice(p_club, o.user_id, q, not p_yes) from public.club_quarters q where q.club_id = p_club and o.from_day between q.starts and q.ends;
  -- Never why they are away.
  perform public.club_log(p_club, case when p_yes then 'approved time off for ' else 'said no to time off for ' end || public.name_of(o.user_id));
  return jsonb_build_object('ok', true);
end;
$$;

-- The goal, on the quarter's own days, which volunteer hours share. p_needed null: no goal that quarter.
create or replace function public.save_practice_goal(p_club bigint, p_term text, p_starts date, p_ends date, p_needed integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  yr integer := public.school_year(public.la_today());
  q public.club_quarters;
  r jsonb;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_board(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  if p_needed is not null and p_needed not between 60 and 30000 then
    return jsonb_build_object('ok', false, 'why', 'minutes');
  end if;
  select * into q from public.club_quarters x where x.club_id = p_club and x.year = yr and x.term = p_term;
  if not found or (q.starts, q.ends) is distinct from (p_starts, p_ends) then
    r := public.set_quarter(p_club, p_term, p_starts, p_ends, coalesce(q.needed, 0));
    if not (r ->> 'ok')::boolean then
      return r;
    end if;
  end if;
  if q.practice is distinct from p_needed then
    if not public.safety_try('life', 400) then
      return jsonb_build_object('ok', false, 'why', 'limit');
    end if;
    update public.club_quarters x set practice = p_needed where x.club_id = p_club and x.year = yr and x.term = p_term;
    perform public.club_log(p_club, case when p_needed is null then 'took away the ' || p_term || ' practice goal' else 'set the ' || p_term || ' practice goal: ' || public.minute_words(p_needed) || ' each' end);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- One person's practice hours on or off, the club held. Nobody takes their own away.
create or replace function public.give_practice(p_club bigint, p_uid uuid, p_on boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  was boolean;
begin
  select m.practice into was from public.club_members m where m.club_id = p_club and m.user_id = p_uid for no key update;
  if was is null then
    return 'gone';
  elsif was = p_on then
    return null;
  elsif p_uid = auth.uid() and not p_on then
    return 'own';
  elsif p_on and p_uid <> auth.uid() and public.is_blocked_between(auth.uid(), p_uid) then
    return 'take';
  end if;
  update public.club_members m set practice = p_on, practice_since = case when p_on then now() end, practice_started = null, practice_told = true where m.club_id = p_club and m.user_id = p_uid;
  if not p_on then
    perform public.forget_practice(p_uid);
    -- Nothing is asked of them any more, so nothing of theirs waits, where they couldn't see it. A no stays, and so does what was counted.
    delete from public.practice_times t where t.club_id = p_club and t.user_id = p_uid and t.state = 'waiting';
    delete from public.practice_off o where o.club_id = p_club and o.user_id = p_uid and o.state = 'waiting';
  end if;
  perform public.club_log(p_club, case when p_on then 'gave practice hours to ' else 'took practice hours away from ' end || public.name_of(p_uid));
  return null;
end;
$$;
create or replace function public.save_practice_skaters(p_club bigint, p_changes jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  c record;
  w text;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs k where k.id = p_club for no key update;
  if not public.is_board(p_club) or not public.practice_on() or jsonb_typeof(p_changes) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_changes)) not between 1 and 300 then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('title', 100) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  begin
    for c in select e.key, e.value from jsonb_each(p_changes) e order by e.key loop
      if jsonb_typeof(c.value) <> 'boolean' then
        raise exception 'gone' using errcode = 'SL001';
      end if;
      w := public.give_practice(p_club, public.account_of(c.key), (c.value)::boolean);
      if w is not null then
        raise exception '%', w using errcode = 'SL001', detail = c.key;
      end if;
    end loop;
  exception when sqlstate 'SL001' then
    return jsonb_build_object('ok', false, 'why', sqlerrm);
  end;
  return jsonb_build_object('ok', true);
end;
$$;

-- How much waits for the caller: time off and practice, never their own.
create or replace function public.practice_to_look_at(p_club bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select case when public.practice_on() then ((select count(*) from public.practice_off o join public.club_members m on m.club_id = o.club_id and m.user_id = o.user_id join public.profiles p on p.id = o.user_id and p.closed_at is null
      where o.club_id = p_club and o.state = 'waiting' and o.user_id <> auth.uid())
    + (select count(*) from public.practice_times t join public.club_members m on m.club_id = t.club_id and m.user_id = t.user_id join public.profiles p on p.id = t.user_id and p.closed_at is null
      where t.club_id = p_club and t.state = 'waiting' and t.user_id <> auth.uid()))::integer else 0 end;
$$;
-- Everything that waits for the board, in one answer. Their own is there too, marked, waiting for someone else.
create or replace function public.club_waiting(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'president', public.my_role(p_club) = 'admin',
    'hours', public.hours_waiting(p_club) - 'ok',
    'off', case when public.practice_on() then coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'from', o.from_day, 'to', o.to_day, 'username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = auth.uid(),
        'goal', case when q.practice is not null then public.practice_goal(q.practice, public.practice_days_off(p_club, o.user_id, q.starts, q.ends), q.starts, q.ends) end,
        'then', case when q.practice is not null then public.practice_goal(q.practice, public.practice_days_off(p_club, o.user_id, q.starts, q.ends) + (o.to_day - o.from_day + 1), q.starts, q.ends) end) order by o.made_at)
      from public.practice_off o join public.club_members m on m.club_id = o.club_id and m.user_id = o.user_id join public.profiles p on p.id = o.user_id and p.closed_at is null
        left join public.club_quarters q on q.club_id = o.club_id and o.from_day between q.starts and q.ends
      where o.club_id = p_club and o.state = 'waiting'), '[]'::jsonb) else '[]'::jsonb end,
    'times', case when public.practice_on() then coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'day', t.day, 'how', t.how, 'minutes', t.minutes, 'ice', t.ice, 'username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = auth.uid()) order by t.made_at)
      from public.practice_times t join public.club_members m on m.club_id = t.club_id and m.user_id = t.user_id join public.profiles p on p.id = t.user_id and p.closed_at is null
      where t.club_id = p_club and t.state = 'waiting'), '[]'::jsonb) else '[]'::jsonb end,
    'asks', case when public.my_role(p_club) = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'name', a.name, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'at', a.at) order by a.at, p.username)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(auth.uid(), a.user_id)), '[]'::jsonb) end);
end;
$$;

-- A quarter in one line each. This school year's is worked out now; an older one is what was kept.
create or replace function public.practice_summary(p_club bigint, p_year integer default null, p_term text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q public.club_quarters;
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) or not public.practice_on() then
    return jsonb_build_object('ok', false);
  end if;
  if p_year is null then
    q := public.quarter_now(p_club);
    p_year := q.year; p_term := q.term;
  else
    select * into q from public.club_quarters x where x.club_id = p_club and x.year = p_year and x.term = p_term;
  end if;
  return jsonb_build_object('ok', true, 'year', p_year, 'term', p_term, 'ends', coalesce(q.ends, (select max(t.ended) from public.practice_totals t where t.club_id = p_club and t.year = p_year and t.term = p_term)),
    'quarters', coalesce((select jsonb_agg(jsonb_build_object('year', x.year, 'term', x.term) order by x.ended desc) from (
      select c.year, c.term, max(c.ended) as ended from (select k.year, k.term, k.ends as ended from public.club_quarters k where k.club_id = p_club and k.starts <= public.la_today()
        union all select t.year, t.term, t.ended from public.practice_totals t where t.club_id = p_club) c group by c.year, c.term) x), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'goal', s.goal, 'practiced', s.practiced, 'days_off', s.days_off, 'volunteer', s.volunteer, 'needed', s.needed) order by p.username)
      from (select l.* from public.practice_lines(q) l where q.club_id is not null
        union all select t.user_id, t.goal, t.practiced, t.days_off, t.volunteer, t.needed from public.practice_totals t where q.club_id is null and t.club_id = p_club and t.year = p_year and t.term = p_term) s
      join public.profiles p on p.id = s.user_id and p.closed_at is null), '[]'::jsonb));
end;
$$;
create or replace function public.practice_lines(q public.club_quarters)
returns table (user_id uuid, goal integer, practiced integer, days_off integer, volunteer integer, needed integer) language sql stable security definer set search_path = '' as $$
  select m.user_id, case when m.practice and q.practice is not null then (s.st ->> 'goal')::integer end, coalesce((s.st ->> 'done')::integer, 0), coalesce((s.st ->> 'days_off')::integer, 0), h.served, case when m.on_team then q.needed end
  from public.club_members m cross join lateral (select public.practice_state(q.club_id, m.user_id, q) as st) s cross join lateral public.minutes_of(q.club_id, m.user_id, q.starts, q.ends) h
  where m.club_id = q.club_id and (m.practice or m.on_team);
$$;

-- ---------- letting someone in, and changing them later, on one screen ----------

-- Everything the screen shows is saved together, or none of it. Each part is the same function as before (0064, 0091), with its own checks.
create or replace function public.save_member(p_club bigint, p_username text, p_new boolean, p_team boolean, p_practice boolean, p_title text, p_board boolean, p_purchaser boolean, p_lock boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  other uuid := public.account_of(p_username);
  m public.club_members;
  r jsonb;
  w text;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or other is null then
    return jsonb_build_object('ok', false);
  end if;
  begin
    if p_new then
      r := public.decide_asks(p_club, array[p_username], '{}');
      if not coalesce((r ->> 'n')::integer, 0) = 1 then
        raise exception 'gone' using errcode = 'SL001';
      end if;
    end if;
    select * into m from public.club_members x where x.club_id = p_club and x.user_id = other for no key update;
    if not found then
      raise exception 'gone' using errcode = 'SL001';
    end if;
    -- The president has every job and no title.
    if m.role <> 'admin' and (coalesce(p_title, '') <> coalesce(m.title, '') or coalesce(p_lock, false) <> m.can_lock) then
      r := public.set_title(p_club, p_username, coalesce(p_title, ''), coalesce(p_lock, false));
      if not (r ->> 'ok')::boolean then
        raise exception '%', coalesce(r ->> 'why', 'gone') using errcode = 'SL001';
      end if;
    end if;
    if public.club_life_on() and (coalesce(p_team, false) <> m.on_team or (m.role <> 'admin' and (coalesce(p_board, false), coalesce(p_purchaser, false)) <> (m.board, m.purchaser))) then
      r := public.set_jobs(p_club, p_username, coalesce(p_board, false), coalesce(p_purchaser, false), coalesce(p_team, false));
      if not (r ->> 'ok')::boolean then
        raise exception '%', coalesce(r ->> 'why', 'gone') using errcode = 'SL001';
      end if;
    end if;
    if public.practice_on() and coalesce(p_practice, false) <> m.practice then
      w := public.give_practice(p_club, other, coalesce(p_practice, false));
      if w is not null then
        raise exception '%', w using errcode = 'SL001';
      end if;
    end if;
  exception when sqlstate 'SL001' then
    return jsonb_build_object('ok', false, 'why', sqlerrm);
  end;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- the club's history, for the whole board ----------

-- What a line is about, or null for the three kinds the history doesn't keep (the owner, 2026-12-30): codes for a new password, what a
-- coach sends a student, and a message someone deleted. Lines of those kinds from before are never shown, and go after 2 years.
create or replace function public.history_group(p_action text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_action ~ '^(made a (new-)?password code for|gave homework to|sent a cue card to|answered a jump clip|stopped being coached by|deleted a message)' or p_action like 'replied to %note on a jump clip%' then null
    when p_action ~ '^(counted .* of practice|changed practice for|said no to practice|gave practice hours|took practice hours|(set|took away) the (autumn|winter|spring) practice goal|approved time off|said no to time off)' then 'practice'
    when p_action ~ '^(decided hours for|(mark|tick)ed who came to|made the fundraiser|changed the fundraiser|called off the fundraiser|set (autumn|winter|spring) quarter)' or p_action like 'took % off a time at %' then 'hours'
    when p_action ~ '^(marked .* as paid for|took back that .* paid for|changed how to pay for|opened the order|closed the order|deleted the order|moved when)' or p_action like 'took %, who has left, off the order %' then 'money'
    when p_action like '% on the calendar%' or p_action like '% off the calendar%' then 'calendar'
    when p_action ~ '^(let in|said no to|joined|left the club|removed|gave .* the title|took away the title|put .* on the|took .* off the|made .* (the president|a team purchaser)|stopped .* being a team purchaser|let .* make locked channels|stopped .* making locked channels|chose the competition team|made an invite|made a link|turned off the link|changed their name|started the board|approved the club|started the club|took down the club photo|cleared the board card)' then 'people'
    else 'other' end;
$$;

create or replace function public.club_log(p_club bigint, p_action text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.club_history (club_id, actor, action) select p_club, public.name_of(auth.uid()), left(p_action, 200) where public.history_group(p_action) is not null;
$$;

-- p_find: words in a line. p_who: usernames the page found by name, since a line holds usernames.
create or replace function public.club_happened(p_club bigint, p_before bigint default null, p_about text default null, p_find text default null, p_who text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  f text := nullif(lower(trim(left(coalesce(p_find, ''), 40))), '');
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return (with x as (select h.id, h.at, h.actor, h.action, public.history_group(h.action) as about from public.club_history h where h.club_id = p_club and h.at > now() - interval '2 years' and (p_before is null or h.id < p_before)),
    k as (select x.*, row_number() over (order by x.id desc) as nth from x where x.about is not null and (p_about is null or x.about = p_about)
      and (f is null or position(f in lower(x.actor || ' ' || x.action)) > 0 or x.actor = any (p_who[1:50]) or exists (select 1 from unnest(p_who[1:50]) u where u ~ '^[a-z0-9_]{3,20}$' and x.action ~ ('(^|[^a-z0-9_])' || u || '([^a-z0-9_]|$)')))
      order by x.id desc limit 41)
    select jsonb_build_object('ok', true, 'more', count(*) > 40, 'lines', coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'at', k.at, 'actor', k.actor, 'action', k.action, 'about', k.about) order by k.id desc) filter (where k.nth <= 40), '[]'::jsonb)) from k);
end;
$$;

-- A code the president makes for a member goes in Skate Lodge's own record instead, with who made it.
alter table public.owner_actions add column if not exists by_name text check (char_length(by_name) <= 20);
select pg_temp.swap('make_password_code', $w$perform public.club_log(p_club, 'made a password code for ' || public.name_of(other));$w$,
  $w$insert into public.owner_actions (action, username, by_name) values ('made a new-password code for', public.name_of(other), public.name_of(me));$w$);
-- The three things it left out: who a no was for, who went on or off the team, and who can make locked channels.
select pg_temp.swap('decide_asks', $w$  v_in text[];$w$, $w$  v_in text[];
  v_no text[];$w$,
  $w$  update public.club_asks a set no_at = now()$w$, $w$  with gone as (update public.club_asks a set no_at = now()$w$,
  $w$    and not public.is_blocked_between(me, a.user_id);
  if v_in$w$, $w$    and not public.is_blocked_between(me, a.user_id) returning p.username)
    select array_agg(g.username order by g.username) into v_no from gone g;
  if v_no is not null then
    perform public.club_log(p_club, 'said no to ' || array_to_string(v_no, ', ') || ', who asked to join');
  end if;
  if v_in$w$);
select pg_temp.swap('set_jobs', $w$  if was.role <> 'admin' and was.purchaser <> coalesce(p_purchaser, false) then$w$, $w$  if was.on_team <> coalesce(p_team, false) then
    perform public.club_log(p_club, case when p_team then 'put ' || public.name_of(other) || ' on the competition team' else 'took ' || public.name_of(other) || ' off the competition team' end);
  end if;
  if was.role <> 'admin' and was.purchaser <> coalesce(p_purchaser, false) then$w$);
select pg_temp.swap('set_title', $w$  if was.can_lock and not coalesce(p_can_lock, false) then$w$, $w$  if was.can_lock <> coalesce(p_can_lock, false) then
    perform public.club_log(p_club, case when p_can_lock then 'let ' || public.name_of(other) || ' make locked channels' else 'stopped ' || public.name_of(other) || ' making locked channels' end);
  end if;
  if was.can_lock and not coalesce(p_can_lock, false) then$w$);
select pg_temp.swap('set_team', $w$begin
  perform public.ready_or_stop();$w$, $w$declare
  was jsonb;
  r record;
begin
  perform public.ready_or_stop();$w$,
  $w$  update public.club_members m set on_team = p.username$w$, $w$  was := (select jsonb_object_agg(m.user_id, m.on_team) from public.club_members m where m.club_id = p_club);
  update public.club_members m set on_team = p.username$w$,
  $w$  perform public.club_log(p_club, 'chose the competition team');$w$, $w$  for r in select m.on_team as now_on, string_agg(public.name_of(m.user_id), ', ' order by public.name_of(m.user_id)) as names from public.club_members m
      where m.club_id = p_club and (was ->> m.user_id::text)::boolean is distinct from m.on_team group by m.on_team order by m.on_team desc loop
    perform public.club_log(p_club, case when r.now_on then 'put ' else 'took ' end || case when char_length(r.names) > 150 then left(r.names, 145) || ' ...' else r.names end || case when r.now_on then ' on the competition team' else ' off the competition team' end);
  end loop;$w$);
-- The president's old list on the club's page, while the old pages are live: without the three kinds either.
select pg_temp.swap('club_roster', $w$from public.club_history k where k.club_id = p_club)$w$, $w$from public.club_history k where k.club_id = p_club and public.history_group(k.action) is not null)$w$,
  $w$'on_team', m.on_team)$w$, $w$'on_team', m.on_team, 'practice', m.practice)$w$);

-- ---------- what the other pages already ask for ----------

select pg_temp.swap('club_life', $w$    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,$w$, $w$    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,
    'practice_waits', case when j.board then public.practice_to_look_at(p_club) end,
    'asking', case when j.role = 'admin' then (select count(*) from public.club_asks a join public.profiles u on u.id = a.user_id and u.closed_at is null
      where a.club_id = p_club and a.no_at is null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(me, a.user_id)) end,
    'practice', case when public.practice_on() then (select jsonb_build_object('mine', m.practice, 'started', m.practice_started is not null, 'term', case when q.practice is not null then q.term end,
        'state', case when m.practice and q.practice is not null then public.practice_state(p_club, me, q) end) from public.club_members m where m.club_id = p_club and m.user_id = me) end,$w$);

-- Medals: 150 XP with the gold one, on top of the day's limit like the volunteer hours' finish, and nine trophies that count.
create or replace function public.paid_medals(p_uid uuid)
returns table (year integer, term text, medal text, day date) language sql stable security definer set search_path = '' as $$
  select x.year, x.term, x.medal, (x.at at time zone 'America/Los_Angeles')::date from public.practice_medals x
  where x.user_id = p_uid and x.at > coalesce((select f.at from public.fresh_starts f where f.user_id = p_uid), '-infinity');
$$;
select pg_temp.swap('xp_items', $w$  from public.paid_finishes(p_uid) f
$w$, $w$  from public.paid_finishes(p_uid) f
  union all
  select (g.day, 'finish', g.year || ':' || g.term || ':practice', 150, '{"practice": true}'::jsonb, true)::public.xp_item
  from public.paid_medals(p_uid) g where g.medal = 'gold'
$w$);
select pg_temp.swap('badges_for', $w$where i.kind = 'finish' and i.eligible$w$, $w$where i.kind = 'finish' and i.eligible and not i.parts ? 'practice'
    union all select 'medal-' || g.term || '-' || g.medal, g.day, 1 from public.paid_medals(p_uid) g$w$,
  $w$ 'Come to a competition with your club.', 'comps', 1))$w$, $w$ 'Come to a competition with your club.', 'comps', 1),
    (43, 'medal-autumn-bronze', 'Practice medals', 'Autumn bronze', 'Reach half of your autumn practice hours.', 'medal-autumn-bronze', 1),
    (44, 'medal-autumn-silver', 'Practice medals', 'Autumn silver', 'Reach three quarters of your autumn practice hours.', 'medal-autumn-silver', 1),
    (45, 'medal-autumn-gold', 'Practice medals', 'Autumn gold', 'Finish your autumn practice hours.', 'medal-autumn-gold', 1),
    (46, 'medal-winter-bronze', 'Practice medals', 'Winter bronze', 'Reach half of your winter practice hours.', 'medal-winter-bronze', 1),
    (47, 'medal-winter-silver', 'Practice medals', 'Winter silver', 'Reach three quarters of your winter practice hours.', 'medal-winter-silver', 1),
    (48, 'medal-winter-gold', 'Practice medals', 'Winter gold', 'Finish your winter practice hours.', 'medal-winter-gold', 1),
    (49, 'medal-spring-bronze', 'Practice medals', 'Spring bronze', 'Reach half of your spring practice hours.', 'medal-spring-bronze', 1),
    (50, 'medal-spring-silver', 'Practice medals', 'Spring silver', 'Reach three quarters of your spring practice hours.', 'medal-spring-silver', 1),
    (51, 'medal-spring-gold', 'Practice medals', 'Spring gold', 'Finish your spring practice hours.', 'medal-spring-gold', 1))$w$,
  $w$f.grp in ('Time in the lodge', 'Again and again')$w$, $w$f.grp in ('Time in the lodge', 'Again and again', 'Practice medals')$w$);

-- The next freestyle or public ice at the rink they last practiced at, in words, or null. Read from the schedule as it is now.
create or replace function public.practice_next(p_uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select initcap(left(public.kind_words(s.kind), 1)) || substr(public.kind_words(s.kind), 2) || ' at ' || k.name || ', ' || public.when_words(s.date, s.start_time, s.end_time)
  from (select t.rink_id, max(t.came) as last from public.practice_times t where t.user_id = p_uid and t.rink_id is not null group by t.rink_id) r
  join public.rinks k on k.id = r.rink_id join public.sessions s on s.rink_id = r.rink_id and s.kind in ('freestyle', 'public') and public.la_at(s.date, s.start_time) > now()
  order by r.last desc, s.date, s.start_time limit 1;
$$;
select pg_temp.swap('inbox_items', $w$    -- A reminder the skater set on their club's calendar (0060).$w$, $w$    -- Practice hours (0102): what the board decided, and the private heads up. Only ever to the skater.
    union all select 'practice:' || t.id || ':' || extract(epoch from t.decided_at)::bigint, 'came',
      case when t.state = 'no' then 'A practice doesn''t count' when t.minutes <> t.asked then 'A practice was changed' else 'Your practice counts' end,
      to_char(t.day, 'FMMonth FMDD') || case when t.state = 'yes' then ', ' || public.minute_words(t.minutes) else '' end
        || coalesce('. ' || case t.why when 'left' then 'You left earlier.' when 'longer' then 'You stayed longer.' when 'noice' then 'There was no skating ice then.' when 'away' then 'You weren''t there.' when 'mistake' then 'It was sent by mistake.' end, ''),
      (t.decided_at at time zone 'America/Los_Angeles')::date
      from public.practice_times t where t.user_id = p_uid and t.how <> 'team' and t.decided_at > now() - interval '60 days'
    union all select 'timeoff:' || o.id || ':' || o.state, 'came', case when o.state = 'yes' then 'Your time off is approved' else 'Your time off wasn''t approved' end,
      to_char(o.from_day, 'FMMonth FMDD') || case when o.to_day > o.from_day then ' to ' || to_char(o.to_day, 'FMMonth FMDD') else '' end, (o.decided_at at time zone 'America/Los_Angeles')::date
      from public.practice_off o where o.user_id = p_uid and o.state <> 'waiting' and o.decided_at > now() - interval '60 days'
    union all select 'nudge:' || n.id, 'remind', 'Skate ' || public.minute_words(n.short) || ' to keep up', coalesce(public.practice_next(p_uid), 'Only you see this.'), (n.at at time zone 'America/Los_Angeles')::date
      from public.practice_nudges n where n.user_id = p_uid and n.at > now() - interval '7 days'
    -- A reminder the skater set on their club's calendar (0060).$w$);

-- ---------- the private heads up ----------

-- Once a day: anyone who would be under an even pace in three days, at most once a week, and never while they have time off.
create or replace function public.nudge_practice()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
  n integer;
begin
  if not public.practice_on() then
    return 0;
  end if;
  insert into public.practice_nudges (user_id, club_id, short)
    select distinct on (x.user_id) x.user_id, x.club_id, x.short from (
      select m.user_id, m.club_id, (s.st ->> 'pace')::integer - (s.st ->> 'done')::integer as short, s.st
      from public.club_members m join public.clubs c on c.id = m.club_id and c.status = 'approved' join public.profiles p on p.id = m.user_id and p.closed_at is null
        join public.club_quarters q on q.club_id = m.club_id and q.practice is not null and today between q.starts + 5 and q.ends - 1
        cross join lateral (select public.practice_state(m.club_id, m.user_id, q, today + 3) as st) s
      where m.practice and m.practice_started is not null and m.practice_told and (m.practice_since at time zone 'America/Los_Angeles')::date <= today - 5) x
    where x.short >= 15 and not (x.st ->> 'off_now')::boolean and not exists (select 1 from public.practice_nudges k where k.user_id = x.user_id and k.at > now() - interval '7 days' + interval '1 hour')
    order by x.user_id, x.short desc;
  get diagnostics n = row_count;
  return n;
end;
$$;
-- It rings with the calendar's reminders, by the same timer and the same daily limit, and says no more than they do.
select pg_temp.swap('push_due_reminders', $w$  if cardinality(who) = 0 then$w$, $w$  if public.practice_on() then
    with s as (update public.practice_nudges n set sent_at = now() where n.sent_at is null and n.at > now() - interval '1 day' returning n.user_id)
      select array(select distinct u from (select unnest(who) u union all select s.user_id from s) z) into who;
  end if;
  if cardinality(who) = 0 then$w$);
select pg_temp.swap('ring_reminders', $w$or not exists (
    select 1 from public.club_reminders r where r.sent_at is null$w$, $w$or not (exists (select 1 from public.practice_nudges n where n.sent_at is null and n.at > now() - interval '1 day') or exists (
    select 1 from public.club_reminders r where r.sent_at is null$w$,
  $w$o.closes_at > now()))) then$w$, $w$o.closes_at > now())))) then$w$);

-- ---------- leaving, taking it with you, and tidying ----------

select pg_temp.swap('on_member_gone_life', $w$  return null;$w$, $w$  -- Practice hours (0102): the minutes stay for their own medals; where and when they skated goes at once.
  delete from public.practice_times t where t.club_id = old.club_id and t.user_id = old.user_id and t.state <> 'yes';
  update public.practice_times t set bare = true, rink_id = null, came = null, went = null, filled_at = null, slots = null, seen_in = null, tracked = null where t.club_id = old.club_id and t.user_id = old.user_id;
  delete from public.practice_off o where o.club_id = old.club_id and o.user_id = old.user_id;
  delete from public.practice_totals t where t.club_id = old.club_id and t.user_id = old.user_id;
  delete from public.practice_nudges n where n.club_id = old.club_id and n.user_id = old.user_id;
  perform public.forget_practice(old.user_id);
  return null;$w$);

select pg_temp.swap('my_club_life', $w$    'calendar_links', coalesce($w$, $w$    'practice_hours', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'asked_of_me', m.practice, 'since', m.practice_since, 'started', m.practice_started, 'heads_up', m.practice_told, 'days_asked_for', m.practice_asked) order by c.name)
      from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid() and m.practice), '[]'::jsonb),
    'practice', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'day', t.day, 'how', t.how, 'rink', t.rink_id, 'from', t.came, 'to', t.went, 'finished_later_at', t.filled_at, 'minutes_sent', t.asked, 'minutes', t.minutes, 'ice', t.ice, 'state', t.state, 'reason', t.why,
        'checked_in_that_day', t.seen_in, 'session_tracked_that_day', t.tracked, 'decided_at', t.decided_at) order by t.day, t.id)
      from public.practice_times t join public.clubs c on c.id = t.club_id where t.user_id = auth.uid()), '[]'::jsonb),
    'practice_checkins', coalesce((select jsonb_agg(jsonb_build_object('rink', k.rink_id, 'at', k.at) order by k.at) from public.practice_checkins k where k.user_id = auth.uid()), '[]'::jsonb),
    'practice_begun', (select jsonb_build_object('rink', o.rink_id, 'from', o.came, 'to', o.went) from public.practice_open o where o.user_id = auth.uid()),
    'time_off', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'why', o.kind, 'from', o.from_day, 'to', o.to_day, 'state', o.state, 'asked_at', o.made_at) order by o.from_day)
      from public.practice_off o join public.clubs c on c.id = o.club_id where o.user_id = auth.uid()), '[]'::jsonb),
    'practice_medals', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'year', x.year, 'quarter', x.term, 'medal', x.medal, 'at', x.at) order by x.at)
      from public.practice_medals x left join public.clubs c on c.id = x.club_id where x.user_id = auth.uid()), '[]'::jsonb),
    'quarter_totals', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'year', x.year, 'quarter', x.term, 'goal', x.goal, 'practiced', x.practiced, 'days_off', x.days_off, 'volunteer_minutes', x.volunteer) order by x.ended)
      from public.practice_totals x join public.clubs c on c.id = x.club_id where x.user_id = auth.uid()), '[]'::jsonb),
    'heads_ups', coalesce((select jsonb_agg(jsonb_build_object('at', n.at, 'minutes', n.short) order by n.at) from public.practice_nudges n where n.user_id = auth.uid()), '[]'::jsonb),
    'calendar_links', coalesce($w$);

create or replace function public.tidy_practice()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  delete from public.practice_checkins c where c.at < now() - interval '14 days';
  delete from public.ice_kept k where k.date < today - 14;
  delete from public.practice_open o where o.came < now() - interval '2 days';
  delete from public.practice_nudges n where n.at < now() - interval '30 days';
  -- 30 days after a quarter, or after a skate outside one: its totals are written down, and then every rink, time of day and reason goes.
  insert into public.practice_totals (club_id, user_id, year, term, ended, goal, practiced, days_off, volunteer, needed)
    select q.club_id, l.user_id, q.year, q.term, q.ends, l.goal, l.practiced, l.days_off, l.volunteer, l.needed from public.club_quarters q cross join lateral public.practice_lines(q) l
      join public.club_members m on m.club_id = q.club_id and m.user_id = l.user_id and (m.since at time zone 'America/Los_Angeles')::date <= q.ends
    where q.ends < today - 30
    on conflict (club_id, user_id, year, term) do update set ended = excluded.ended, goal = excluded.goal, practiced = excluded.practiced, days_off = excluded.days_off, volunteer = excluded.volunteer, needed = excluded.needed;
  delete from public.practice_times t where t.state <> 'yes' and t.day < today - 30 and not exists (select 1 from public.club_quarters q where q.club_id = t.club_id and t.day between q.starts and q.ends and q.ends >= today - 30);
  update public.practice_times t set bare = true, rink_id = null, came = null, went = null, filled_at = null, slots = null, seen_in = null, tracked = null
    where not t.bare and t.day < today - 30 and not exists (select 1 from public.club_quarters q where q.club_id = t.club_id and t.day between q.starts and q.ends and q.ends >= today - 30);
  update public.club_members m set practice_asked = array(select a from unnest(m.practice_asked) a where a > today - 200) where m.practice_asked <> '{}' and today - 200 >= any (m.practice_asked);
  update public.practice_off o set kind = null where o.kind is not null and o.to_day < today - 30 and not exists (select 1 from public.club_quarters q where q.club_id = o.club_id and o.from_day between q.starts and q.ends and q.ends >= today - 30);
  -- Like volunteer hours: the school year and two months more. The medals stay, and so do the totals, for 2 years.
  delete from public.practice_times t where public.school_year(t.day) < public.school_year(today - 60);
  delete from public.practice_off o where public.school_year(o.to_day) < public.school_year(today - 60);
  delete from public.practice_totals t where t.ended < today - 730;
  delete from public.club_history h where h.at < now() - interval '2 years';
end;
$$;

-- ---------- who may call what ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('practice_on', 'ice_on', 'ice_known', 'practice_judge', 'practice_until', 'practice_begun', 'practice_twice', 'practice_days_off', 'practice_goal',
      'practice_state', 'settle_practice', 'fix_medals', 'on_practice_time', 'on_practice_goal', 'has_practice', 'on_practice_checkin', 'on_ice_gone', 'on_team_practice', 'my_practice_place', 'forget_practice', 'practice_card', 'practice_seen', 'practice_tracked', 'practice_mates', 'practice_line', 'practice_quarter',
      'give_practice', 'practice_to_look_at', 'practice_lines', 'history_group', 'club_log', 'paid_medals', 'practice_next', 'nudge_practice', 'tidy_practice') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('start_practice', 'set_practice_heads_up', 'practice_now', 'practice_in', 'practice_out', 'practice_drop', 'practice_share', 'take_back_practice',
      'ask_practice', 'see_practice', 'ask_time_off', 'take_back_time_off', 'my_practice', 'club_ready', 'practice_board', 'practice_person', 'decide_practice', 'decide_time_off', 'save_practice_goal', 'save_practice_skaters', 'club_waiting', 'practice_summary', 'save_member', 'club_happened') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      -- Late afternoon here, so an evening or the next morning can still be skated.
      execute $cron$select cron.schedule('nudge-practice', '15 0 * * *', 'select public.nudge_practice()')$cron$;
      -- Before tidy-club-life (10:41), which takes a finished year's quarters away.
      execute $cron$select cron.schedule('tidy-practice', '21 10 * * *', 'select public.tidy_practice()')$cron$;
    exception when others then
      raise warning 'Practice hours'' two daily jobs could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end $do$;

notify pgrst, 'reload schema';
