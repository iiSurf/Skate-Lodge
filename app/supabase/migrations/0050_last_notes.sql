-- The owner's last notes (2026-12-22; ROADMAP.md, Decided; the plan and "What could a stranger do with this?" are in
-- LOG.md the same day). Three things, run after 0049:
--
--   1. week_picks      what a skater said they'd work on next week, from the weekly report card. Theirs alone.
--   2. crowd_now,      "about how many are on the ice?", from a checked-in skater: live for 90 minutes, then only a
--      crowd_days      count per rink, day and part of the day, with no skater in it.
--   3. checkin_shares  "friends and clubmates can see I'm here, and since when": chosen at each check-in, one row a
--                      skater, deleted when it ends, so there is never a list of visits to keep or leak.
--
-- This changes two older rules, both by the owner's words of 2026-12-22 ("Skaters count should show up to non friends or
-- non club members. But club members and friends should be able to see who checked in and at what time"): a number of
-- skaters may show live and by date, and clubmates who chose it may show each other by name. What stays: nothing is
-- shown by name unless that skater turns it on at that check-in, it ends by itself, and no past visit is ever listed.

-- ---------- 1. picks for next week ----------

-- Up to 160 weeks, each exactly { week, skills }: a Monday, once, and 1 to 5 different skills by their key in the lists.
create function public.week_picks_ok(w jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
  s jsonb;
begin
  if w is null or jsonb_typeof(w) <> 'array' or jsonb_array_length(w) > 160 then return false; end if;
  for x in select v from jsonb_array_elements(w) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['skills', 'week']
       or not public.skate_day_ok(x -> 'week') then
      return false;
    end if;
    if extract(isodow from (x ->> 'week')::date) <> 1
       or jsonb_typeof(x -> 'skills') <> 'array' or jsonb_array_length(x -> 'skills') not between 1 and 5 then
      return false;
    end if;
    for s in select v from jsonb_array_elements(x -> 'skills') v loop
      if jsonb_typeof(s) <> 'string' or (s #>> '{}') !~ '^[a-z0-9.-]{1,120}$' then return false; end if;
    end loop;
    if (select count(distinct v #>> '{}') from jsonb_array_elements(x -> 'skills') v) <> jsonb_array_length(x -> 'skills') then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'week') from jsonb_array_elements(w) v) = jsonb_array_length(w);
end;
$$;

create table public.week_picks (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  weeks jsonb not null default '[]'::jsonb check (public.week_picks_ok(weeks)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  constraint week_picks_size check (octet_length(weeks::text) <= 131072)
);
create trigger week_picks_not_ahead before insert or update on public.week_picks for each row execute function public.updated_not_ahead();
create trigger week_picks_synced_at before insert or update on public.week_picks for each row execute function public.stamp_synced_at();
create trigger week_picks_after_fresh before insert on public.week_picks for each row execute function public.refuse_before_fresh_start('updated_at');
alter table public.week_picks enable row level security;
create policy "own week picks" on public.week_picks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: week picks" on public.week_picks as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.week_picks from anon, authenticated;
grant select, insert, update, delete on public.week_picks to authenticated;

-- ---------- 2. about how many are on the ice ----------

insert into public.kill_switches (name, enabled, note) values
  ('crowd_counts', true, 'On: checked-in skaters can say about how many are on the ice, and everyone sees the number.'),
  ('checkin_shares', true, 'On: a skater can let friends and clubmates see they are checked in, and since when. Off ends every one at once.');

-- bands: 1 under 10, 2 10 to 20, 3 20 to 35, 4 over 35.
-- The live answers: one a skater, gone after 90 minutes. Nobody reads this table; crowd_live() gives only numbers.
create table public.crowd_now (
  user_id uuid primary key references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  band smallint not null check (band between 1 and 4),
  day date not null,
  part text not null check (part in ('morning', 'afternoon', 'evening')),
  -- Whether it adds to the day's counts: only a skater's first in that part of the day does.
  counts boolean not null default true,
  at timestamptz not null default now(),
  -- The answer before the last change, shown until the next 5-minute mark, so nobody can time a tap by watching.
  was_band smallint check (was_band between 1 and 4),
  was_at timestamptz
);
create index crowd_now_rink on public.crowd_now (rink_id);
create index crowd_now_at on public.crowd_now (at);

-- What is kept: how many skaters gave each answer, per rink, day and part of the day. No skater, no time.
create table public.crowd_days (
  rink_id text not null references public.rinks on delete cascade,
  day date not null,
  part text not null check (part in ('morning', 'afternoon', 'evening')),
  b1 integer not null default 0 check (b1 >= 0),
  b2 integer not null default 0 check (b2 >= 0),
  b3 integer not null default 0 check (b3 >= 0),
  b4 integer not null default 0 check (b4 >= 0),
  primary key (rink_id, day, part)
);
create index crowd_days_day on public.crowd_days (day);

-- Today's number of answers a skater started, and the parts of today they already counted in, so one account can't fill
-- a day's history. No rink in it.
create table public.crowd_limits (
  user_id uuid primary key references auth.users on delete cascade,
  day date not null,
  n integer not null default 0,
  counted text[] not null default '{}'
);

alter table public.crowd_now enable row level security;
alter table public.crowd_days enable row level security;
alter table public.crowd_limits enable row level security;
revoke all on public.crowd_now, public.crowd_days, public.crowd_limits from public, anon, authenticated;

-- Answers older than 90 minutes become counts, and the skater goes. Every 5 minutes, and at each new answer. Counts are
-- kept 13 months, so "this week, last year" has something to show.
create function public.forget_old_crowd()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- One sweep at a time, or two could each hold what the other needs.
  if not pg_try_advisory_xact_lock(hashtextextended('forget_old_crowd', 0)) then return; end if;
  with gone as (
    delete from public.crowd_now c
      where c.ctid in (select o.ctid from public.crowd_now o where o.at < now() - interval '90 minutes' for update skip locked)
      returning c.rink_id, c.day, c.part, c.band, c.counts
  )
  insert into public.crowd_days as d (rink_id, day, part, b1, b2, b3, b4)
    select g.rink_id, g.day, g.part, count(*) filter (where g.band = 1), count(*) filter (where g.band = 2),
      count(*) filter (where g.band = 3), count(*) filter (where g.band = 4)
    from gone g where g.counts group by g.rink_id, g.day, g.part order by g.rink_id, g.day, g.part
  on conflict (rink_id, day, part) do update
    set b1 = d.b1 + excluded.b1, b2 = d.b2 + excluded.b2, b3 = d.b3 + excluded.b3, b4 = d.b4 + excluded.b4;
  delete from public.crowd_days d where d.day < (now() at time zone 'America/Los_Angeles')::date - 400;
end;
$$;

-- "About how many are on the ice?" Only from a skater checked in at that rink in the last 4 hours. Answering again within
-- 90 minutes changes their one answer; at most 4 new ones a day.
create function public.report_crowd(p_rink text, p_band integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
  local timestamp;
  v_day date;
  v_part text;
  used integer;
  parts text[];
begin
  perform public.ready_or_stop();
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'crowd_counts'), false) then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if p_band is null or p_band not between 1 and 4 then
    return jsonb_build_object('ok', false, 'why', 'band');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || me::text, 0));
  select h.at, k.time_zone into c from public.checkins h join public.rinks k on k.id = h.rink_id
    where h.user_id = me and h.rink_id = left(coalesce(p_rink, ''), 40) and h.at >= now() - interval '4 hours';
  if not found then
    return jsonb_build_object('ok', false, 'why', 'checkin');
  end if;
  -- Filed by the check-in's time, which is nearer the session's start than the tap.
  begin
    local := c.at at time zone coalesce(c.time_zone, 'America/Los_Angeles');
  exception when others then
    local := c.at at time zone 'America/Los_Angeles';
  end;
  v_day := local::date;
  v_part := case when extract(hour from local) < 12 then 'morning' when extract(hour from local) < 17 then 'afternoon' else 'evening' end;
  perform public.forget_old_crowd();
  update public.crowd_now w set band = p_band, at = now(),
      was_band = case when date_bin('5 minutes', w.at, timestamptz '2000-01-01') < date_bin('5 minutes', now(), timestamptz '2000-01-01') then w.band else w.was_band end,
      was_at = case when date_bin('5 minutes', w.at, timestamptz '2000-01-01') < date_bin('5 minutes', now(), timestamptz '2000-01-01') then w.at else w.was_at end
    where w.user_id = me and w.rink_id = left(p_rink, 40) and w.at >= now() - interval '90 minutes';
  if found then
    return jsonb_build_object('ok', true);
  end if;
  insert into public.crowd_limits as l (user_id, day, n) values (me, v_day, 1)
    on conflict (user_id) do update set n = case when l.day = excluded.day then l.n + 1 else 1 end,
      counted = case when l.day = excluded.day then l.counted else '{}' end, day = excluded.day
    returning n, counted into used, parts;
  if used > 4 then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Gone to another rink: the answer moves with them, and the first rink loses it.
  insert into public.crowd_now (user_id, rink_id, band, day, part, counts) values (me, left(p_rink, 40), p_band, v_day, v_part, not (v_part = any (parts)))
    on conflict (user_id) do update set rink_id = excluded.rink_id, band = excluded.band, day = excluded.day, part = excluded.part,
      counts = excluded.counts, at = now(), was_band = null, was_at = null;
  if not (v_part = any (parts)) then
    update public.crowd_limits l set counted = l.counted || v_part where l.user_id = me;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- For everyone, signed in or not: the middle answer at each rink now, how many skaters gave one, and the latest one's
-- time to 5 minutes. A tap shows from the next 5-minute mark and goes at one too, so watching this never times a skater
-- (the separate review, 2026-12-22). No skater in it.
create function public.crowd_live()
returns table (rink_id text, band integer, reports integer, at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with mark as (select date_bin('5 minutes', now(), timestamptz '2000-01-01') as t),
  shown as (
    select c.rink_id, case when date_bin('5 minutes', c.at, timestamptz '2000-01-01') < m.t then c.band else c.was_band end as band,
      date_bin('5 minutes', case when date_bin('5 minutes', c.at, timestamptz '2000-01-01') < m.t then c.at else c.was_at end, timestamptz '2000-01-01') as at, m.t
    from public.crowd_now c join public.profiles p on p.id = c.user_id cross join mark m
    where p.closed_at is null
      and coalesce((select k.enabled from public.kill_switches k where k.name = 'crowd_counts'), false)
  )
  select s.rink_id, (percentile_disc(0.5) within group (order by s.band))::integer, count(*)::integer, max(s.at)
  from shown s where s.band is not null and s.at > s.t - interval '90 minutes'
  group by s.rink_id;
$$;

-- For everyone: the middle answer by day and part of the day, for the last 5 weeks, and the weeks around a year ago.
-- Never how many answered: a run of ones at a small rink would be one skater's routine (the separate review).
create function public.crowd_history()
returns table (rink_id text, day date, part text, band integer)
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select x.*, x.b1 + x.b2 + x.b3 + x.b4 as n, (now() at time zone 'America/Los_Angeles')::date - x.day as ago from public.crowd_days x
  )
  select d.rink_id, d.day, d.part,
    case when d.b1 * 2 >= d.n then 1 when (d.b1 + d.b2) * 2 >= d.n then 2 when (d.b1 + d.b2 + d.b3) * 2 >= d.n then 3 else 4 end
  from d
  where d.n > 0 and (d.ago between 0 and 35 or d.ago between 345 and 371)
    and coalesce((select k.enabled from public.kill_switches k where k.name = 'crowd_counts'), false)
  order by d.day desc, d.rink_id, d.part;
$$;

-- ---------- 3. friends and clubmates see who is checked in ----------

create table public.checkin_shares (
  user_id uuid primary key references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  clubs boolean not null default false,
  -- The check-in's time, which is what they see; and when the skater tapped to show it.
  at timestamptz not null,
  tapped timestamptz not null default now(),
  until timestamptz not null check (until > at and until <= at + interval '3 hours')
);
create index checkin_shares_until on public.checkin_shares (until);
alter table public.checkin_shares enable row level security;
revoke all on public.checkin_shares from public, anon, authenticated;

create function public.forget_old_checkin_shares()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.checkin_shares s
    where s.ctid in (select o.ctid from public.checkin_shares o where o.until <= now() for update skip locked);
$$;

-- Checking in at another rink ends the share at the first one: it must never say someone is where they no longer are.
create function public.on_checkin_moves_share()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.checkin_shares s where s.user_id = new.user_id and s.rink_id <> new.rink_id;
  return null;
end;
$$;
create trigger on_checkin_moves_share after insert or update of at on public.checkins for each row execute function public.on_checkin_moves_share();

-- The switch off ends every one, so switching it on again brings nobody back.
create function public.on_checkin_shares_switch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name = 'checkin_shares' and not new.enabled then
    delete from public.checkin_shares;
  end if;
  return null;
end;
$$;
create trigger on_checkin_shares_switch after update of enabled on public.kill_switches for each row execute function public.on_checkin_shares_switch();

-- Friends, or in one club, since before a moment: a share only ever reaches who was there when the skater tapped, so
-- someone who becomes a friend or joins later, or is a friend again, doesn't see it. (Server only: they take two accounts.)
create function public.friends_since(x uuid, y uuid, t timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.friends f where f.a = least(x, y) and f.b = greatest(x, y) and f.since <= t);
$$;
create function public.clubmates_since(x uuid, y uuid, t timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id where a.user_id = x and b.user_id = y and a.since <= t and b.since <= t);
$$;

-- "Let them see I'm here", at a check-in of the last 45 minutes: friends, or friends and clubmates. Off unless chosen, at
-- every check-in. Clubmates is for 18 and over: a club has adults a skater of 13 to 17 may never have met, while a friend
-- is someone they said yes to. It ends 3 hours after the check-in, or at once with end_checkin_share.
create function public.share_checkin(p_rink text, p_who text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  seen timestamptz;
begin
  perform public.ready_or_stop();
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'checkin_shares'), false) then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if p_who is null or p_who not in ('friends', 'both') then
    return jsonb_build_object('ok', false, 'why', 'who');
  end if;
  if p_who = 'both' and not coalesce((select p.age_band = '18+' from public.profiles p where p.id = me), false) then
    return jsonb_build_object('ok', false, 'why', 'age');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || me::text, 0));
  -- Only the latest check-in, so a rink already left can't be shared.
  select c.at into seen from public.checkins c
    where c.user_id = me and c.rink_id = left(coalesce(p_rink, ''), 40) and c.at >= now() - interval '45 minutes'
      and not exists (select 1 from public.checkins o where o.user_id = me and o.at > c.at);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'checkin');
  end if;
  insert into public.checkin_shares as s (user_id, rink_id, clubs, at, until)
    values (me, left(p_rink, 40), p_who = 'both', seen, seen + interval '3 hours')
    on conflict (user_id) do update set rink_id = excluded.rink_id, clubs = excluded.clubs, at = excluded.at, tapped = now(), until = excluded.until;
  return jsonb_build_object('ok', true, 'until', seen + interval '3 hours');
end;
$$;

-- Always works, switch or no switch.
create function public.end_checkin_share()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.checkin_shares s where s.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Who the caller may see checked in now: friends who share, and clubmates who share with their clubs. Never anyone
-- blocked either way, never a paused account, never one that has ended. Clubmates only between two skaters of 18 and over:
-- one of 13 to 17 neither shows to clubmates nor is shown them (SECURITY.md section 1). Counted with the map's looks (60 in 10 minutes).
create function public.who_checked_in()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  grown boolean;
  mine jsonb;
begin
  perform public.ready_or_stop();
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'checkin_shares'), false) then
    return jsonb_build_object('on', false);
  end if;
  grown := coalesce((select p.age_band = '18+' from public.profiles p where p.id = me), false);
  select jsonb_build_object('rink', s.rink_id, 'clubs', s.clubs, 'at', s.at, 'until', s.until) into mine
    from public.checkin_shares s where s.user_id = me and s.until > now();
  -- Over the limit, the skater still sees whether they are shown, so they can always stop.
  if not public.map_look_ok(me) then
    return jsonb_build_object('on', true, 'why', 'limit', 'adult', grown, 'me', mine, 'people', '[]'::jsonb);
  end if;
  perform public.forget_old_checkin_shares();
  return jsonb_build_object(
    'on', true,
    'adult', grown,
    'me', mine,
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('rink', x.rink_id, 'username', x.username, 'colour', x.avatar_colour, 'at', x.at, 'friend', x.friend)
        order by x.at desc, x.username)
      from (
        select s.rink_id, p.username, p.avatar_colour, s.at, public.are_friends(me, s.user_id) as friend
        from public.checkin_shares s join public.profiles p on p.id = s.user_id
        where s.user_id <> me and s.until > now() and p.closed_at is null and p.username is not null
          and not public.is_blocked_between(me, s.user_id)
          and (public.friends_since(me, s.user_id, s.tapped) or (s.clubs and grown and p.age_band = '18+' and public.clubmates_since(me, s.user_id, s.tapped)))
        order by s.at desc limit 200) x), '[]'::jsonb));
end;
$$;

-- The skater's own, for "Download everything": the answer showing now, how many they started today, and what they share.
create function public.my_here_now()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'count', (select jsonb_build_object('rink', c.rink_id, 'band', c.band, 'day', c.day, 'part', c.part, 'at', c.at) from public.crowd_now c where c.user_id = me),
    'counts_today', (select jsonb_build_object('day', l.day, 'n', l.n, 'parts', l.counted) from public.crowd_limits l where l.user_id = me),
    'shown_to', (select jsonb_build_object('rink', s.rink_id, 'clubmates', s.clubs, 'at', s.at, 'until', s.until) from public.checkin_shares s where s.user_id = me));
end;
$$;
revoke execute on function public.my_here_now() from public, anon;
grant execute on function public.my_here_now() to authenticated;

-- ---------- start fresh (0048) takes these too ----------

create or replace function public.start_fresh()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  done timestamptz;
begin
  if uid is null or not public.account_ready() or not public.code_given_recently(300) then
    raise exception 'Type your code again first.' using errcode = '42501';
  end if;
  -- One at a time, and never beside a check-in (check_in takes the same lock).
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  if exists (select 1 from public.fresh_starts f where f.user_id = uid and f.at > now() - interval '1 hour') then
    return jsonb_build_object('ok', false, 'why', 'You started fresh less than an hour ago. Try again a little later.');
  end if;
  -- Waits for rows already on their way in (the trigger holds the same lock, shared), then holds back any others.
  perform pg_advisory_xact_lock(hashtextextended('start_fresh:' || uid::text, 0));
  insert into public.fresh_starts (user_id, at) values (uid, now()) on conflict (user_id) do update set at = excluded.at returning at into done;
  delete from public.coach_clip_notes where student = uid;
  delete from public.coach_clips where student = uid;
  delete from public.journal_pages where user_id = uid;
  delete from public.programs where user_id = uid;
  delete from public.practice_sessions where user_id = uid;
  delete from public.practice_plans where user_id = uid;
  delete from public.jump_results where user_id = uid;
  delete from public.rink_presence where user_id = uid;
  delete from public.checkins where user_id = uid;
  delete from public.rink_stamps where user_id = uid;
  delete from public.office_logs where user_id = uid;
  delete from public.weekly_goals where user_id = uid;
  delete from public.fresh_ice_days where user_id = uid;
  delete from public.fresh_ice_earned where user_id = uid;
  delete from public.inbox_read where user_id = uid;
  delete from public.schedule_alerts where user_id = uid;
  delete from public.shared_picks where user_id = uid;
  delete from public.sharpen_alerts where user_id = uid;
  delete from public.ice_picks where user_id = uid;
  delete from public.my_ice_choices where user_id = uid;
  delete from public.skill_drills where user_id = uid;
  delete from public.skates where user_id = uid;
  delete from public.aches where user_id = uid;
  delete from public.punch_cards where user_id = uid;
  delete from public.warmups where user_id = uid;
  delete from public.first_day where user_id = uid;
  delete from public.week_picks where user_id = uid;
  delete from public.crowd_now where user_id = uid;
  delete from public.checkin_shares where user_id = uid;
  -- What a level or badge had unlocked, and the outfit.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$$;
revoke execute on function public.start_fresh() from public, anon;
grant execute on function public.start_fresh() to authenticated;

-- ---------- who may call what ----------

revoke execute on function public.forget_old_crowd(), public.forget_old_checkin_shares(), public.on_checkin_moves_share(),
  public.on_checkin_shares_switch(), public.friends_since(uuid, uuid, timestamptz), public.clubmates_since(uuid, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.report_crowd(text, integer), public.share_checkin(text, text), public.end_checkin_share(), public.who_checked_in() from public, anon;
grant execute on function public.report_crowd(text, integer), public.share_checkin(text, text), public.end_checkin_share(), public.who_checked_in() to authenticated;
revoke execute on function public.crowd_live(), public.crowd_history() from public;
grant execute on function public.crowd_live(), public.crowd_history() to anon, authenticated;

-- Every 5 minutes, by Supabase's scheduler. CI's plain Postgres has none, so this does nothing there.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-crowd', '*/5 * * * *', 'select public.forget_old_crowd()')$cron$;
      execute $cron$select cron.schedule('forget-old-checkin-shares', '*/5 * * * *', 'select public.forget_old_checkin_shares()')$cron$;
    exception when others then
      raise warning 'The clean-up could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
