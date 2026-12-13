-- The rink map (the owner approved the drawing 2026-12-12, design/rink-map-final.html; the rules are SECURITY.md section 1;
-- the plan and "What could a stranger do with this?" are in LOG.md, 2026-12-12, "Plan for building the rink map").
--
-- Four things are kept, and nothing else:
--   rink_share_asks  "share rinks with me?" from one friend to another, until answered or ended.
--   rink_shares      two friends who have both said yes to sharing rinks. One row per pair; either can end it, and the
--                    other isn't told. It goes when they stop being friends, which a block also does.
--   rink_presence    "I am here": one row per skater (the rink, who may see it, a status from a menu, and when it ends).
--                    Deleted when it ends, so there is never a list of visits to keep or leak.
--   rink_map_limits  today's counts per skater (starts, minutes shared with everyone, looks in the last 10 minutes), with
--                    no rink in them.
-- Every table is closed to the API; only the functions below reach them, and each checks the caller (two-step sign-in,
-- a profile, not paused). The map has an off switch (kill_switches 'rink_map'), off unless the owner turns it on: on the
-- testing project by hand, on the real one only after the separate review and the owner's yes.

-- ---------- the switch ----------

insert into public.kill_switches (name, enabled, note)
values ('rink_map', false, 'On: the rink map and sharing rinks with friends. Off on the real project until its review is done and the owner says so.');

-- A second switch for sharing with everyone (the owner, 2026-12-12: "Friends only for now", until there is a stronger
-- location check). While it is off: nobody can choose "everyone", nobody is seen through it, and the page doesn't offer
-- it. The code for it stays, so it can come back by turning this on.
insert into public.kill_switches (name, enabled, note)
values ('rink_map_everyone', false, 'On: skaters of 18 and over may share with everyone sharing. Off until there is a stronger location check and the owner says so.');

create function public.rink_map_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'rink_map'), false);
$$;

create function public.rink_map_everyone_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'rink_map_everyone'), false);
$$;

-- Switching the map off ends every "I am here" at once, so turning it back on within 3 hours brings nobody back (the
-- separate review, 2026-12-12). Sharing between friends stays: it shows nothing by itself.
create function public.on_rink_map_switch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name = 'rink_map' and not new.enabled then
    delete from public.rink_presence;
  end if;
  -- And switching "everyone" off ends every "I am here" shared with everyone (friends-only ones stay).
  if new.name = 'rink_map_everyone' and not new.enabled then
    delete from public.rink_presence p where p.audience = 'everyone';
  end if;
  return null;
end;
$$;

-- A daily limit on asking to share (the same table as friend requests).
alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check
  check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share'));

-- ---------- tables ----------

create table public.rink_share_asks (
  from_id uuid not null references auth.users on delete cascade,
  to_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index rink_share_asks_to on public.rink_share_asks (to_id);

-- One row per pair, the smaller id first, like friends. It hangs on the friendship itself (the separate review,
-- 2026-12-12): when the friends row goes, for any reason and at any moment, this goes with it in the same step, so no
-- sharing can outlive a friendship and come back when they are friends again.
create table public.rink_shares (
  a uuid not null references auth.users on delete cascade,
  b uuid not null references auth.users on delete cascade,
  since timestamptz not null default now(),
  primary key (a, b),
  check (a < b),
  foreign key (a, b) references public.friends (a, b) on delete cascade
);
create index rink_shares_b on public.rink_shares (b);

-- The statuses are a fixed menu, never typed: with my coach, working on jumps, spins, edges and skills, running my
-- program, just skating, open to skating together, heads down.
create table public.rink_presence (
  user_id uuid primary key references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  audience text not null check (audience in ('friends', 'everyone')),
  status text not null default 'skating' check (status in ('coach', 'jumps', 'spins', 'skills', 'program', 'skating', 'together', 'quiet')),
  until timestamptz not null
);
create index rink_presence_until on public.rink_presence (until);
create index rink_presence_rink on public.rink_presence (rink_id);

-- Per skater, today only (Pacific): how many times "I am here" was started and how many minutes of "everyone" were used,
-- and how often the map was looked at in the last 10 minutes. No rink, no times of visits: one row per skater, reset
-- each day, gone with the account.
create table public.rink_map_limits (
  user_id uuid primary key references auth.users on delete cascade,
  day date not null,
  starts integer not null default 0 check (starts between 0 and 1000),
  everyone_minutes integer not null default 0 check (everyone_minutes between 0 and 100000),
  window_start timestamptz not null default now(),
  looks integer not null default 0 check (looks between 0 and 1000000)
);

alter table public.rink_share_asks enable row level security;
alter table public.rink_shares enable row level security;
alter table public.rink_presence enable row level security;
alter table public.rink_map_limits enable row level security;
revoke all on public.rink_share_asks, public.rink_shares, public.rink_presence, public.rink_map_limits from public, anon, authenticated;
-- No rules for anon or authenticated: nobody reaches these tables through the API. Only the functions below.
create trigger on_rink_map_switch after update of enabled on public.kill_switches for each row execute function public.on_rink_map_switch();

-- ---------- helpers (server functions only) ----------

create function public.map_status_ok(p_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_status, '') in ('coach', 'jumps', 'spins', 'skills', 'program', 'skating', 'together', 'quiet');
$$;

-- The skater's row of limits for today, locked for the rest of the call, made or reset to today first.
create function public.map_limits(me uuid)
returns public.rink_map_limits
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  v public.rink_map_limits;
begin
  insert into public.rink_map_limits (user_id, day) values (me, today) on conflict (user_id) do nothing;
  select * into v from public.rink_map_limits l where l.user_id = me for update;
  if v.day <> today then
    update public.rink_map_limits l set day = today, starts = 0, everyone_minutes = 0 where l.user_id = me returning * into v;
  end if;
  return v;
end;
$$;

-- Looking at the map: at most 60 looks in 10 minutes per skater (the page looks once a minute while open), so nobody
-- can poll it fast enough to piece together who comes and goes. One statement, so two looks at once can't both slip by.
create function public.map_look_ok(me uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  ok boolean;
begin
  insert into public.rink_map_limits (user_id, day) values (me, (now() at time zone 'America/Los_Angeles')::date)
    on conflict (user_id) do nothing;
  update public.rink_map_limits l
    set window_start = case when l.window_start <= now() - interval '10 minutes' then now() else l.window_start end,
        looks = case when l.window_start <= now() - interval '10 minutes' then 1 else l.looks + 1 end
    where l.user_id = me and (l.window_start <= now() - interval '10 minutes' or l.looks < 60)
    returning true into ok;
  return coalesce(ok, false);
end;
$$;

create function public.rink_sharing(x uuid, y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.rink_shares s where s.a = least(x, y) and s.b = greatest(x, y)) and public.are_friends(x, y);
$$;

-- Forgets every "I am here" that has ended: at every look at the map, and every 5 minutes by the scheduler. Rows another
-- call is busy with are left for the next sweep.
create function public.forget_old_presence()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.rink_presence p
    where p.ctid in (select o.ctid from public.rink_presence o where o.until <= now() for update skip locked);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- No longer friends (removed, blocked, or an account deleted): any asks between them go too (the sharing goes by its
-- foreign key). And on becoming friends (again): any ask left over from before, by two calls racing, is cleared, so
-- nothing from an old friendship carries into a new one.
create function public.on_friends_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  x uuid := case when tg_op = 'DELETE' then old.a else new.a end;
  y uuid := case when tg_op = 'DELETE' then old.b else new.b end;
begin
  delete from public.rink_share_asks k
    where (k.from_id = x and k.to_id = y) or (k.from_id = y and k.to_id = x);
  return null;
end;
$$;
create trigger on_friends_gone after delete on public.friends for each row execute function public.on_friends_gone();
create trigger on_friends_new after insert on public.friends for each row execute function public.on_friends_gone();

-- Who the skater "me" may see on the map right now, and nobody else (SECURITY.md section 1):
--   - nobody at all unless me is sharing ("I am here" now);
--   - approved friends (both said yes, still friends) who are sharing, at any rink;
--   - and, only when me is 18 and over and sharing with everyone, the others of 18 and over sharing with everyone, at
--     every rink;
--   - never anyone blocked either way, never a paused account, never me.
-- Only the rink, never anything finer, and never anything that has ended.
create function public.map_visible(me uuid)
returns table (user_id uuid, rink_id text, status text, friend boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select p.audience, coalesce((select pr.age_band = '18+' and pr.closed_at is null from public.profiles pr where pr.id = me), false) as adult
    from public.rink_presence p
    where p.user_id = me and p.until > now()
  )
  select v.user_id, v.rink_id, v.status, v.friend from (
    select o.user_id, o.rink_id, o.status, public.rink_sharing(me, o.user_id) as friend,
           (m.audience = 'everyone' and m.adult and o.audience = 'everyone' and op.age_band = '18+'
            and public.rink_map_everyone_on()) as everyone
    from public.rink_presence o
    join public.profiles op on op.id = o.user_id
    cross join mine m
    where o.user_id <> me
      and o.until > now()
      and public.rink_map_on()
      and op.closed_at is null
      and not public.is_blocked_between(me, o.user_id)
  ) v
  where v.friend or v.everyone;
$$;

-- ---------- for skaters: sharing rinks with a friend ----------

-- The same answer whatever happened, so asking tells a skater nothing about the other's choices.
create function public.ask_rink_share(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  perform public.ready_or_stop();
  if not public.rink_map_on() then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if not public.safety_try('share', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  if target is not null and target <> me and public.are_friends(me, target) and not public.is_blocked_between(me, target)
     and not public.rink_sharing(me, target)
     and exists (select 1 from public.profiles p where p.id = target and p.closed_at is null) then
    if exists (select 1 from public.rink_share_asks k where k.from_id = target and k.to_id = me) then
      -- Both asked: that is both yeses.
      begin
        insert into public.rink_shares (a, b) values (least(me, target), greatest(me, target)) on conflict do nothing;
      exception when foreign_key_violation then
        null; -- no longer friends, a moment ago: nothing to share
      end;
      delete from public.rink_share_asks k where (k.from_id = me and k.to_id = target) or (k.from_id = target and k.to_id = me);
    else
      insert into public.rink_share_asks (from_id, to_id) values (me, target) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.answer_rink_share(p_username text, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  asker uuid;
begin
  perform public.ready_or_stop();
  asker := public.account_of(p_username);
  if asker is null or not exists (select 1 from public.rink_share_asks k where k.from_id = asker and k.to_id = me) then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) then
    if not public.rink_map_on() then
      return jsonb_build_object('ok', false, 'why', 'off');
    end if;
    if public.are_friends(me, asker) and not public.is_blocked_between(me, asker) then
      begin
        insert into public.rink_shares (a, b) values (least(me, asker), greatest(me, asker)) on conflict do nothing;
      exception when foreign_key_violation then
        null; -- no longer friends, a moment ago: nothing to share
      end;
    end if;
  end if;
  delete from public.rink_share_asks k where (k.from_id = asker and k.to_id = me) or (k.from_id = me and k.to_id = asker);
  return jsonb_build_object('ok', true);
end;
$$;

-- Ends sharing (or takes back an ask) at once. The other skater isn't told; nothing records that it happened. Works with
-- the map switched off too, so ending is always possible.
create function public.end_rink_share(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  delete from public.rink_shares s where s.a = least(me, other) and s.b = greatest(me, other);
  delete from public.rink_share_asks k where (k.from_id = me and k.to_id = other) or (k.from_id = other and k.to_id = me);
  return jsonb_build_object('ok', true);
end;
$$;

-- The skater's own: whom they share rinks with, who asked them, whom they asked, and their own "I am here" if it is on.
-- Usernames and colours only. Also part of "Download everything".
create function public.my_rink_sharing()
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
    'on', public.rink_map_on(),
    'adult', (select p.age_band = '18+' from public.profiles p where p.id = me),
    'sharing', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'since', s.since) order by p.username)
      from public.rink_shares s join public.profiles p on p.id = case when s.a = me then s.b else s.a end
      where (s.a = me or s.b = me) and p.closed_at is null and public.are_friends(me, p.id)), '[]'::jsonb),
    'asked_me', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour) order by k.at desc)
      from public.rink_share_asks k join public.profiles p on p.id = k.from_id
      where k.to_id = me and p.closed_at is null), '[]'::jsonb),
    'i_asked', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour) order by k.at desc)
      from public.rink_share_asks k join public.profiles p on p.id = k.to_id
      where k.from_id = me and p.closed_at is null), '[]'::jsonb),
    'presence', (select jsonb_build_object('rink', r.rink_id, 'audience', r.audience, 'status', r.status, 'until', r.until)
      from public.rink_presence r where r.user_id = me and r.until > now()),
    -- Today's limits as counted (no rink in them).
    'today', (select jsonb_build_object('day', l.day, 'starts', l.starts, 'everyone_minutes', l.everyone_minutes)
      from public.rink_map_limits l where l.user_id = me));
end;
$$;

-- ---------- for skaters: "I am here" ----------

-- "I am here", checked by the server (the separate review, 2026-12-12). A web page can't prove where a phone is, so this
-- is a check and a set of limits, not proof:
--   - the phone's one reading at the check-in (latitude, longitude, accuracy) must put it at this rink: within 0.5 km of
--     the rink plus the reading's accuracy, at most 1 km in all; a reading rougher than 500 m is refused. The reading is
--     only compared here: it is never stored, returned or written anywhere. A rink with no location can't be used for
--     "everyone";
--   - a check-in at this same rink in the last 45 minutes (check_in: 3 rinks in 4 hours, no impossible travel);
--   - "everyone" only for 18 and over, and only when chosen: nothing remembers it;
--   - it can't be extended: while one is on, another can't start (End now, then start again);
--   - at most 3 starts a day, and at most 4 hours of "everyone" a day (Pacific days), counted in rink_map_limits, which
--     holds no rink;
--   - it ends by itself after the minutes asked for (15 to 180), never more than 3 hours after the check-in.
create function public.start_presence(p_rink text, p_audience text, p_status text, p_minutes integer,
  p_lat double precision, p_lng double precision, p_accuracy double precision)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_rink text := left(coalesce(p_rink, ''), 40);
  r record;
  checked timestamptz;
  lim record;
  mins integer := least(greatest(coalesce(p_minutes, 180), 15), 180);
  v_until timestamptz;
  used integer;
begin
  perform public.ready_or_stop();
  if not public.rink_map_on() then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if coalesce(p_audience, '') not in ('friends', 'everyone') then
    return jsonb_build_object('ok', false, 'why', 'audience');
  end if;
  if p_audience = 'everyone' and not public.rink_map_everyone_on() then
    return jsonb_build_object('ok', false, 'why', 'everyone_off');
  end if;
  if p_audience = 'everyone' and not exists (select 1 from public.profiles p where p.id = me and p.age_band = '18+') then
    return jsonb_build_object('ok', false, 'why', 'adult');
  end if;
  if not public.map_status_ok(p_status) then
    return jsonb_build_object('ok', false, 'why', 'status');
  end if;
  select k.lat, k.lng into r from public.rinks k where k.id = v_rink;
  if not found then
    return jsonb_build_object('ok', false, 'why', 'checkin');
  end if;
  if r.lat is null or r.lng is null then
    if p_audience = 'everyone' then
      return jsonb_build_object('ok', false, 'why', 'place');
    end if;
  else
    -- NaN and infinity fail these ranges too.
    if p_lat is null or p_lng is null or p_accuracy is null or not (p_lat between -90 and 90) or not (p_lng between -180 and 180)
       or not (p_accuracy between 0 and 500) then
      return jsonb_build_object('ok', false, 'why', 'rough');
    end if;
    if public.km_between(p_lat, p_lng, r.lat, r.lng) > 0.5 + least(p_accuracy / 1000.0, 0.5) then
      return jsonb_build_object('ok', false, 'why', 'far');
    end if;
  end if;
  select c.at into checked from public.checkins c
    where c.user_id = me and c.rink_id = v_rink and c.at > now() - interval '45 minutes';
  if checked is null then
    return jsonb_build_object('ok', false, 'why', 'checkin');
  end if;
  -- One at a time per skater, so two starts sent together can't both pass the limits below.
  perform pg_advisory_xact_lock(hashtextextended('presence:' || me::text, 0));
  if exists (select 1 from public.rink_presence p where p.user_id = me and p.until > now()) then
    return jsonb_build_object('ok', false, 'why', 'already');
  end if;
  select * into lim from public.map_limits(me);
  if lim.starts >= 3 then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if p_audience = 'everyone' then
    if 240 - lim.everyone_minutes < 15 then
      return jsonb_build_object('ok', false, 'why', 'everyone_day');
    end if;
    mins := least(mins, 240 - lim.everyone_minutes);
  end if;
  v_until := least(now() + make_interval(mins => mins), checked + interval '3 hours');
  used := greatest(1, ceil(extract(epoch from v_until - now()) / 60))::integer;
  update public.rink_map_limits l
    set starts = l.starts + 1, everyone_minutes = l.everyone_minutes + case when p_audience = 'everyone' then used else 0 end
    where l.user_id = me;
  insert into public.rink_presence (user_id, rink_id, audience, status, until)
  values (me, v_rink, p_audience, p_status, v_until)
  on conflict (user_id) do update set rink_id = excluded.rink_id, audience = excluded.audience, status = excluded.status, until = excluded.until;
  return jsonb_build_object('ok', true, 'until', v_until);
end;
$$;

-- End now. Always works, switch or no switch.
create function public.end_presence()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.rink_presence p where p.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create function public.set_map_status(p_status text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if not public.map_status_ok(p_status) then
    return jsonb_build_object('ok', false, 'why', 'status');
  end if;
  update public.rink_presence p set status = p_status where p.user_id = auth.uid() and p.until > now();
  return jsonb_build_object('ok', found);
end;
$$;

-- ---------- for skaters: the map ----------

-- Exactly what the caller may see (map_visible), as { on, adult, me, friends_sharing, people }. people is empty unless the
-- caller is sharing. Each person: rink, username, colour, status, and whether they are an approved friend. Nothing about
-- when anyone arrived, how long they stay, or where they were before.
create function public.rink_map()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_rink text;
  v_audience text;
  v_status text;
  v_until timestamptz;
begin
  perform public.ready_or_stop();
  if not public.rink_map_on() then
    return jsonb_build_object('on', false);
  end if;
  if not public.map_look_ok(me) then
    return jsonb_build_object('on', true, 'why', 'limit');
  end if;
  perform public.forget_old_presence();
  select p.rink_id, p.audience, p.status, p.until into v_rink, v_audience, v_status, v_until
    from public.rink_presence p where p.user_id = me and p.until > now();
  return jsonb_build_object(
    'on', true,
    'adult', (select p.age_band = '18+' from public.profiles p where p.id = me),
    -- Whether "everyone" is offered at all (its own switch).
    'everyone', public.rink_map_everyone_on(),
    'me', case when v_rink is null then null
               else jsonb_build_object('rink', v_rink, 'audience', v_audience, 'status', v_status, 'until', v_until) end,
    'friends_sharing', (select count(*) from public.rink_shares s join public.profiles p on p.id = case when s.a = me then s.b else s.a end
      where (s.a = me or s.b = me) and p.closed_at is null and public.are_friends(me, p.id) and not public.is_blocked_between(me, p.id)),
    'people', case when v_rink is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('rink', x.rink_id, 'username', x.username, 'colour', x.colour, 'status', x.status, 'friend', x.friend)
        order by x.rink_id, x.friend desc, x.username)
      from (select v.rink_id, p.username, p.avatar_colour as colour, v.status, v.friend
            from public.map_visible(me) v join public.profiles p on p.id = v.user_id
            order by v.friend desc, p.username limit 500) x), '[]'::jsonb) end);
end;
$$;

-- Tap a rink: who the caller may see there now (the same rule), avatars and usernames only.
create function public.who_is_here(p_rink text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  if not public.rink_map_on() then
    return '[]'::jsonb;
  end if;
  if not public.map_look_ok(me) then
    return jsonb_build_object('why', 'limit');
  end if;
  perform public.forget_old_presence();
  return coalesce((
    select jsonb_agg(jsonb_build_object('username', x.username, 'colour', x.colour, 'status', x.status, 'friend', x.friend)
      order by x.friend desc, x.username)
    from (select p.username, p.avatar_colour as colour, v.status, v.friend
          from public.map_visible(me) v join public.profiles p on p.id = v.user_id
          where v.rink_id = left(coalesce(p_rink, ''), 40)
          order by v.friend desc, p.username limit 200) x), '[]'::jsonb);
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.rink_map_on(), public.rink_map_everyone_on(), public.map_status_ok(text), public.map_limits(uuid), public.map_look_ok(uuid), public.rink_sharing(uuid, uuid),
  public.forget_old_presence(), public.on_friends_gone(), public.on_rink_map_switch(), public.map_visible(uuid) from public, anon, authenticated;
revoke execute on function public.ask_rink_share(text), public.answer_rink_share(text, boolean), public.end_rink_share(text),
  public.start_presence(text, text, text, integer, double precision, double precision, double precision), public.end_presence(), public.set_map_status(text),
  public.rink_map(), public.who_is_here(text) from public, anon;
grant execute on function public.ask_rink_share(text), public.answer_rink_share(text, boolean), public.end_rink_share(text),
  public.start_presence(text, text, text, integer, double precision, double precision, double precision), public.end_presence(), public.set_map_status(text),
  public.rink_map(), public.who_is_here(text) to authenticated;
-- Also read by "Download everything" (account.js), which a test checks by these two lines.
revoke execute on function public.my_rink_sharing() from public, anon;
grant execute on function public.my_rink_sharing() to authenticated;

-- The clean-up every 5 minutes by Supabase's scheduler (pg_cron). The map also clears ended rows each time it is looked
-- at, so this only keeps rows from lingering when nobody looks. CI's plain Postgres has no pg_cron, so this does nothing
-- there.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-presence', '*/5 * * * *', 'select public.forget_old_presence()')$cron$;
    exception when others then
      raise warning 'The clean-up of ended "I am here" could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
