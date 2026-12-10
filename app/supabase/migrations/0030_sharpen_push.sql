-- Time to sharpen, on the lock screen (the owner, 2026-12-09: page D, "Once, when the blade fills. A lock-screen alert
-- (with alerts on) and the same card when you open the app"; the plan in LOG.md, "Yes, build it").
--
-- The database works out the time on a pair's blades from the account's own rows, the way the phone does
-- (js/skates/model.js, bladeMinutes): the pair's last sharpening, or its set-up with the time already on it then, plus
-- every session skated in that pair after it. It never takes a number from the page. When a pair reaches its limit, one
-- alert is noted for that sharpening (a second save past the limit notes nothing new). push_due_sharpen hands the
-- server the phones to ring, once, under the same cap of 10 alerts a day as schedule changes (0020).
--
-- What the phone shows is fixed words plus the hours and minutes: never which pair, which blades, which shop, which rink
-- or when (sw.js). Only the account's own phones get it. Nobody reads these rows but the server's key.

create table public.sharpen_alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  pair_id text not null check (pair_id ~ '^[A-Za-z0-9-]{1,64}$'),
  cut_at timestamptz not null,
  minutes integer not null check (minutes between 0 and 100000),
  at timestamptz not null default now(),
  pushed_at timestamptz,
  unique (user_id, pair_id, cut_at)
);
create index sharpen_alerts_unpushed on public.sharpen_alerts (id) where pushed_at is null;
-- The sum for one pair reads only that pair's sessions, so even a save of many sessions at once stays quick
-- (the review of 2026-12-09).
create index practice_sessions_pair on public.practice_sessions (user_id, skates_id) where skates_id is not null;
alter table public.sharpen_alerts enable row level security;
revoke all on public.sharpen_alerts from public, anon, authenticated;

-- Where a pair's count starts: its last sharpening since it was set up, or its set-up (with the time on it then).
-- The shapes were checked when the record was saved (0029), so the times read here are well formed.
create function public.blade_cut(p jsonb, sharps jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('at', s ->> 'at', 'day', s ->> 'day', 'base', 0)
       from jsonb_array_elements(coalesce(sharps, '[]'::jsonb)) s
       where s ->> 'pairId' = p ->> 'id' and (s ->> 'at')::timestamptz >= (p -> 'since' ->> 'at')::timestamptz
       order by (s ->> 'at')::timestamptz desc, s ->> 'id' desc
       limit 1),
    jsonb_build_object('at', p -> 'since' ->> 'at', 'day', p -> 'since' ->> 'day', 'base', (p ->> 'startMin')::integer));
$$;

-- Minutes on a pair's blades now: the base, plus sessions skated in it on a later day than the cut, or on that day and
-- saved after it. As the phone counts.
create function public.blade_minutes(u uuid, p jsonb, sharps jsonb)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with c as (select public.blade_cut(p, sharps) as cut)
  select ((c.cut ->> 'base')::integer + coalesce((
    select sum(ps.minutes) from public.practice_sessions ps
    where ps.user_id = u and ps.skates_id = p ->> 'id' and ps.minutes > 0
      and (ps.date > (c.cut ->> 'day')::date
        or (ps.date = (c.cut ->> 'day')::date and ps.saved_at > (c.cut ->> 'at')::timestamptz))), 0))::integer
  from c;
$$;

-- Notes an alert for each pair (or just the one named) at or past its limit, once for each sharpening. Never refuses a
-- save: if anything here goes wrong, the session or the record is kept and no alert is noted, and the database's log
-- gets a warning with the error's code only (nothing of the skater's), so a fault that stops every alert is seen.
create function public.sharpen_check(u uuid, only_pair text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  rec public.skates;
  p jsonb;
  m integer;
begin
  select * into rec from public.skates k where k.user_id = u;
  if not found then
    return;
  end if;
  for p in select x from jsonb_array_elements(rec.pairs) x where only_pair is null or x ->> 'id' = only_pair loop
    m := public.blade_minutes(u, p, rec.sharpenings);
    if m >= (p ->> 'limitMin')::integer then
      insert into public.sharpen_alerts (user_id, pair_id, cut_at, minutes)
        values (u, p ->> 'id', (public.blade_cut(p, rec.sharpenings) ->> 'at')::timestamptz, least(m, 100000))
        on conflict (user_id, pair_id, cut_at) do nothing;
    end if;
  end loop;
  -- At most 30 kept for each skater: the oldest go.
  delete from public.sharpen_alerts a where a.user_id = u and a.id not in (
    select b.id from public.sharpen_alerts b where b.user_id = u order by b.id desc limit 30);
exception when others then
  raise warning 'sharpen_check skipped: %', sqlstate;
  return;
end;
$$;

-- A session saved (or changed) in a pair: that pair is checked. The record saved (a new pair, a lower limit): every pair.
create function public.sharpen_after_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.skates_id is not null and new.minutes > 0 then
    perform public.sharpen_check(new.user_id, new.skates_id);
  end if;
  return null;
end;
$$;

create function public.sharpen_after_skates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sharpen_check(new.user_id, null);
  return null;
end;
$$;

create trigger sharpen_after_session after insert or update of minutes, date, skates_id, saved_at on public.practice_sessions
  for each row execute function public.sharpen_after_session();
create trigger sharpen_after_skates after insert or update of pairs, sharpenings on public.skates
  for each row execute function public.sharpen_after_skates();

-- The phones to ring for full blades, each with the minutes to show: claimed once (pushed_at), only alerts from the last
-- day, one per skater, only accounts not paused, and counted against the same 10 a day as schedule changes (0020).
create function public.push_due_sharpen()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  who uuid[];
  mins integer[];
  out jsonb;
begin
  with due as (
    select a.id from public.sharpen_alerts a where a.pushed_at is null order by a.id limit 100 for update skip locked
  ), marked as (
    update public.sharpen_alerts a set pushed_at = now() from due where a.id = due.id
    returning a.user_id, a.at, a.minutes
  ), fresh as (
    select m.user_id, max(m.minutes) as minutes from marked m where m.at > now() - interval '1 day' group by m.user_id
  )
  select coalesce(array_agg(f.user_id), '{}'), coalesce(array_agg(f.minutes), '{}') into who, mins from fresh f;
  if not public.push_on() or cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  delete from public.push_sends where day < today - 1;
  with counted as (
    insert into public.push_sends as s (user_id, day, n)
    select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set n = least(s.n + 1, 1000)
    returning s.user_id, s.n
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'minutes', w.minutes)), '[]'::jsonb) into out
  from counted c
  join unnest(who, mins) as w(user_id, minutes) on w.user_id = c.user_id
  join public.push_phones p on p.user_id = c.user_id
  join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.n <= 10;
  return out;
end;
$$;

revoke execute on function public.blade_cut(jsonb, jsonb), public.blade_minutes(uuid, jsonb, jsonb), public.sharpen_check(uuid, text),
  public.sharpen_after_session(), public.sharpen_after_skates(), public.push_due_sharpen() from public, anon, authenticated;
grant execute on function public.push_due_sharpen() to service_role;
