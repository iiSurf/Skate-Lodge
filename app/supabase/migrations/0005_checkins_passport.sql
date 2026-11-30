-- Check-in and the rink passport (LOG.md, 2026-11-29: the plan and "What could a stranger do with this?").
--
-- The check-in rule (Decided): location is asked on the phone only at the tap, and the phone works out "at this rink" by
-- itself; no coordinates are ever sent here. A check-in is remembered for 4 hours (the rink and the time), then deleted.
-- Only the stamp stays: the rink, the first visit and a count. Nobody else can see any of it.

-- ---------- where each rink is (public places; the same numbers as data/rinks.json, which a test checks) ----------
-- Used only for "no two rinks far apart within minutes" (SECURITY.md section 11). Rink locations © OpenStreetMap
-- contributors, ODbL.
alter table public.rinks add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180);
update public.rinks set lat = 47.38604, lng = -122.25817 where id = 'kent';
update public.rinks set lat = 47.57862, lng = -122.61996 where id = 'bremerton';
update public.rinks set lat = 47.70626, lng = -122.32523 where id = 'kraken';
update public.rinks set lat = 47.48983, lng = -122.12122 where id = 'snoking-renton';
update public.rinks set lat = 47.52484, lng = -121.86886 where id = 'snoking-snoqualmie';
update public.rinks set lat = 47.7304, lng = -122.17373 where id = 'snoking-kirkland';
update public.rinks set lat = 47.18587, lng = -122.47345 where id = 'tacoma-twin';
update public.rinks set lat = 47.12413, lng = -122.4401 where id = 'sprinker';
update public.rinks set lat = 47.61194, lng = -122.20439 where id = 'bellevue';
update public.rinks set lat = 47.81939, lng = -122.32486 where id = 'lynnwood';
update public.rinks set lat = 47.79713, lng = -122.32838 where id = 'olympicview';
update public.rinks set lat = 47.9786, lng = -122.20302 where id = 'everett';

-- ---------- the stamp ----------

create table public.rink_stamps (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  first_visit date not null,
  visits integer not null default 1 check (visits between 1 and 100000),
  primary key (user_id, rink_id)
);

-- ---------- the check-in itself, for 4 hours only ----------

create table public.checkins (
  user_id uuid not null references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  at timestamptz not null default now(),
  -- One per rink: an older one is deleted before a new one can go in, so two at once can't both count.
  primary key (user_id, rink_id)
);
create index checkins_at on public.checkins (at);

alter table public.rink_stamps enable row level security;
alter table public.checkins enable row level security;
revoke all on public.rink_stamps, public.checkins from anon, authenticated;

-- A skater reads their own stamps (with two-step sign-in and a profile). Nobody writes them except check_in below.
grant select on public.rink_stamps to authenticated;
create policy "own stamps" on public.rink_stamps for select to authenticated using (user_id = (select auth.uid()));
create policy "ready: stamps" on public.rink_stamps as restrictive for all to authenticated using ((select public.account_ready()));
-- checkins: no rules for anon or authenticated, so nobody reaches it through the API. Only check_in uses it.

-- Forgets every check-in older than 4 hours: at each check-in, and every 10 minutes by the scheduler. Rows another
-- check-in is busy with are left for the next sweep, so two never wait on each other.
create function public.forget_old_checkins()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.checkins c
    where c.ctid in (select o.ctid from public.checkins o where o.at < now() - interval '4 hours' for update skip locked);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- How far apart two places are, in km (the haversine formula).
create function public.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))));
$$;

-- "I'm at this rink" (worked out on the phone). Returns what happened, for the page:
--   { ok, why, rink, new_stamp, again, first_visit, visits }
create function public.check_in(p_rink text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r record;
  recent integer;
  day date;
  s record;
  fresh boolean;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  -- One check-in at a time per skater, so sending several at once can't get past the limits below.
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  select k.id, k.name, k.time_zone, k.lat, k.lng into r from public.rinks k where k.id = left(coalesce(p_rink, ''), 40);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'That rink isn''t on the list.');
  end if;
  perform public.forget_old_checkins();
  -- One visit per rink per 4 hours: checking in again changes nothing.
  if exists (select 1 from public.checkins c where c.user_id = uid and c.rink_id = r.id) then
    select * into s from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id;
    return jsonb_build_object('ok', true, 'again', true, 'new_stamp', false, 'rink', r.id,
      'first_visit', s.first_visit, 'visits', s.visits);
  end if;
  -- No two rinks far apart within minutes: getting here from another rink checked in at in the last 4 hours must not
  -- need more than 100 km/h.
  if r.lat is not null and exists (
    select 1 from public.checkins c join public.rinks o on o.id = c.rink_id
    where c.user_id = uid and o.lat is not null
      and public.km_between(o.lat, o.lng, r.lat, r.lng) > 2
      and public.km_between(o.lat, o.lng, r.lat, r.lng) / greatest(extract(epoch from now() - c.at) / 3600, 1.0 / 3600) > 100
  ) then
    return jsonb_build_object('ok', false, 'why', 'You checked in at another rink too recently to be here already. Try again later.');
  end if;
  -- At most 3 check-ins in 4 hours.
  select count(*) into recent from public.checkins c where c.user_id = uid;
  if recent >= 3 then
    return jsonb_build_object('ok', false, 'why', 'That''s 3 check-ins in 4 hours, the most there can be. Try again later.');
  end if;
  insert into public.checkins (user_id, rink_id) values (uid, r.id);
  -- The day of the visit, in the rink's own time zone.
  begin
    day := (now() at time zone r.time_zone)::date;
  exception when others then
    day := (now() at time zone 'America/Los_Angeles')::date;
  end;
  fresh := not exists (select 1 from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id);
  insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (uid, r.id, day, 1)
    on conflict (user_id, rink_id) do update set visits = public.rink_stamps.visits + 1;
  select * into s from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id;
  return jsonb_build_object('ok', true, 'again', false, 'new_stamp', fresh, 'rink', r.id,
    'first_visit', s.first_visit, 'visits', s.visits);
end;
$$;

revoke execute on function public.forget_old_checkins() from public, anon, authenticated;
revoke execute on function public.km_between(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.check_in(text) from public, anon;
grant execute on function public.check_in(text) to authenticated;

-- The clean-up every 10 minutes by Supabase's scheduler (pg_cron). Without it, old check-ins would stay until someone
-- checks in, so a failure here is a WARNING to act on (check: select * from cron.job). CI's plain Postgres has no
-- pg_cron, so this does nothing there.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-checkins', '*/10 * * * *', 'select public.forget_old_checkins()')$cron$;
    exception when others then
      raise warning 'The clean-up of old check-ins could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
