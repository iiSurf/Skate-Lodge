-- "Your ice moved" for the rinks' own calendars (the owner, 2027-01-01: "yes lets build it if it has not been built yet, that is huge!").
-- Run after 0104. Safe to run twice, and with the old pages live.
--
-- Until now only sessions that skaters keep (0017) alerted anyone. A starred session read from a rink's calendar could move or go, and nobody was told.
-- Each time a calendar is saved, the ice before and after is compared for the times skaters starred. One look is never enough: a change is noted, the
-- calendar is read again about 12 minutes later, and only if it still says the same is the skater told, in the bell and on their lock screen.
--
-- What could a stranger do with this? Nothing: only a rink's own calendar starts an alert, and each skater reads only their own. What someone starred
-- says where they plan to be, so the table is closed, the lock screen says no rink and no time, and it's all deleted a week after the day.

insert into public.kill_switches (name, enabled, note) values ('ice_watch', true, 'Alerts when a starred session on a rink''s calendar moves or goes') on conflict (name) do nothing;

create or replace function public.ice_watch_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'ice_watch'), false);
$$;

-- One line for each starred time that changed. told: what the skater last heard. saw: what the calendar says now, if that's different, and since when.
-- Both are 'on' (the whole time is still that kind of ice), 'gone', or the new time in minutes of the day, such as '360-420'.
create table if not exists public.ice_moves (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  day date not null,
  start_time time not null,
  end_time time not null,
  kind text not null,
  was int4multirange not null, -- that day's ice of this kind before the change, to tell a new time from one that was always there
  told text not null default 'on',
  told_at timestamptz,
  saw text,
  saw_at timestamptz,
  source_id text not null references public.schedule_sources on delete cascade, -- the calendar that changed: only its own next look can agree
  asks smallint not null default 0,
  asked_at timestamptz,
  pushed_at timestamptz,
  unique (user_id, rink_id, day, start_time, end_time, kind)
);
create index if not exists ice_moves_rink on public.ice_moves (rink_id, day);
create index if not exists ice_moves_waiting on public.ice_moves (saw_at) where saw is not null;
create index if not exists ice_moves_unpushed on public.ice_moves (id) where told_at is not null and pushed_at is null;
alter table public.ice_moves enable row level security;
revoke all on public.ice_moves from public, anon, authenticated, service_role;

create or replace function public.minute_of(p_time time)
returns integer language sql immutable set search_path = '' as $$
  select (extract(hour from p_time) * 60 + extract(minute from p_time))::integer;
$$;

-- Each day's ice at a rink, by kind, in minutes of the day. Half hours that touch or overlap are one stretch.
create or replace function public.ice_spans(p_rink text)
returns table (day date, kind text, r int4multirange) language sql stable security definer set search_path = '' as $$
  select s.date, s.kind, range_agg(int4range(public.minute_of(s.start_time), public.minute_of(s.end_time)))
    from public.sessions s where s.rink_id = p_rink and s.date >= public.la_today() and s.end_time > s.start_time group by s.date, s.kind;
$$;

-- What the calendar now says of one time: 'on', its new time, or 'gone'. Without a stretch in common, a new time only when exactly one appeared.
create or replace function public.ice_says(p_pick int4range, p_now int4multirange, p_was int4multirange)
returns text language sql immutable set search_path = '' as $$
  select case when p_now @> p_pick then 'on' else coalesce(
    (select lower(x) || '-' || upper(x) from unnest(p_now) x where x && p_pick order by upper(x * p_pick) - lower(x * p_pick) desc, lower(x) limit 1),
    (select min(lower(x) || '-' || upper(x)) from unnest(p_now) x where not x && p_was having count(*) = 1),
    'gone') end;
$$;

-- Every starred time at a rink from today on.
create or replace function public.ice_stars(p_rink text)
returns table (user_id uuid, day date, start_time time, end_time time, kind text) language sql stable security definer set search_path = '' as $$
  select p.user_id, split_part(k, '|', 2)::date, split_part(k, '|', 3)::time, split_part(k, '|', 4)::time, split_part(k, '|', 5)
    from public.ice_picks p cross join lateral unnest(p.keys) k
    where split_part(k, '|', 1) = p_rink and split_part(k, '|', 2) >= public.la_today()::text and split_part(k, '|', 4) > split_part(k, '|', 3);
$$;

-- Compares a rink's ice with what it was (p_old: day and kind to its stretches), and tells those whose time has changed for two looks running at the
-- same calendar. A rink with no ice left at all is far more likely a calendar in trouble than a closed rink, so nobody is told while it's so.
-- (enable_nestloop off: the database can't tell how many stars there are, and went through them one against another: minutes, for 3,000 skaters.)
create or replace function public.ice_watch(p_rink text, p_source text, p_old jsonb)
returns integer language plpgsql volatile security definer set search_path = '' set enable_nestloop = off as $$
declare
  n integer := 0;
  bare boolean := not exists (select 1 from public.ice_spans(p_rink));
begin
  if not public.ice_watch_on() then
    return 0;
  end if;
  -- New: whole before, and not now. Ice that has begun is left alone, and so is a time the Ice page moved a star to, whose first line goes on.
  insert into public.ice_moves (user_id, rink_id, day, start_time, end_time, kind, was, saw, saw_at, source_id)
    select s.user_id, p_rink, s.day, s.start_time, s.end_time, s.kind, o.r, public.ice_says(t.r, coalesce(i.r, '{}'), o.r), now(), p_source
    from public.ice_stars(p_rink) s
    cross join lateral (select int4range(public.minute_of(s.start_time), public.minute_of(s.end_time)) as r) t
    cross join lateral (select (p_old ->> (s.day || '|' || s.kind))::int4multirange as r) o
    left join public.ice_spans(p_rink) i on i.day = s.day and i.kind = s.kind
    where o.r @> t.r and not coalesce(i.r @> t.r, false) and public.la_at(s.day, s.start_time) > now()
      and not exists (select 1 from public.ice_moves m where m.user_id = s.user_id and m.rink_id = p_rink and m.day = s.day and m.kind = s.kind
        and m.start_time < s.end_time and m.end_time > s.start_time)
    on conflict (user_id, rink_id, day, start_time, end_time, kind) do nothing;
  with cur as materialized (
    select m.id, public.ice_says(int4range(public.minute_of(m.start_time), public.minute_of(m.end_time)), coalesce(i.r, '{}'), m.was) as says
    from public.ice_moves m left join public.ice_spans(p_rink) i on i.day = m.day and i.kind = m.kind
    where m.rink_id = p_rink and public.la_at(m.day, m.start_time) > now() and exists (select 1 from public.ice_stars(p_rink) s
      where s.user_id = m.user_id and s.day = m.day and s.kind = m.kind and ((s.start_time < m.end_time and s.end_time > m.start_time)
        or m.told = public.minute_of(s.start_time) || '-' || public.minute_of(s.end_time)))
  ), next as (
    select c.id, c.says, c.says <> m.told and c.says = m.saw and m.source_id = p_source and m.saw_at <= now() - interval '10 minutes' and not bare as sure
    from cur c join public.ice_moves m on m.id = c.id where m.saw is not null or c.says <> m.told
  ), done as (
    update public.ice_moves m set
        told = case when x.sure then x.says else m.told end,
        told_at = case when x.sure then now() else m.told_at end,
        pushed_at = case when x.sure then null else m.pushed_at end,
        saw = case when x.sure or x.says = m.told then null else x.says end,
        saw_at = case when x.sure or x.says = m.told then null when x.says is distinct from m.saw then now() else m.saw_at end,
        source_id = case when x.says is distinct from m.saw then p_source else m.source_id end,
        asks = case when x.says is distinct from m.saw then 0 else m.asks end,
        asked_at = case when x.says is distinct from m.saw then null else m.asked_at end
      from next x where x.id = m.id
      returning x.sure
  )
  select count(*) into n from done where sure;
  -- Put back, or unstarred, before anyone was told.
  delete from public.ice_moves m where m.rink_id = p_rink and m.told_at is null and m.saw is null;
  delete from public.ice_moves m where m.rink_id = p_rink and m.told_at is null and not exists (select 1 from public.ice_stars(p_rink) s
    where s.user_id = m.user_id and s.day = m.day and s.kind = m.kind and s.start_time < m.end_time and s.end_time > m.start_time);
  return n;
end;
$$;

-- Saves one calendar's sessions, as before (0001), and now compares. Trouble in the comparing never stops the ice times from being saved.
create or replace function public.replace_source_sessions(p_source text, p_from date, p_rows jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
  rink text;
  old jsonb;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'rows must be an array of at most 5000';
  end if;
  select x.rink_id into rink from public.schedule_sources x where x.id = p_source;
  -- One calendar of a rink at a time, so each compares with what the other left.
  perform pg_advisory_xact_lock(hashtextextended('ice:' || coalesce(rink, p_source), 0));
  begin
    select coalesce(jsonb_object_agg(i.day || '|' || i.kind, i.r::text), '{}') into old from public.ice_spans(rink) i;
  exception when others then
    raise warning 'ice_watch: before (%)', sqlstate;
  end;
  delete from public.sessions where source_id = p_source;
  insert into public.sessions (source_id, rink_id, date, start_time, end_time, kind, title)
    select p_source, r.rink_id, r.date, r.start_time, r.end_time, r.kind, r.title
    from jsonb_to_recordset(p_rows) as r(rink_id text, date date, start_time time, end_time time, kind text, title text)
    where r.date >= p_from;
  get diagnostics n = row_count;
  begin
    if old is not null and public.ice_watch(rink, p_source, old) > 0 then
      perform public.ring_ice();
    end if;
  exception when others then
    raise warning 'ice_watch: after (%)', sqlstate;
  end;
  return n;
end;
$$;
revoke all on function public.replace_source_sessions(text, date, jsonb) from public, anon, authenticated;
grant execute on function public.replace_source_sessions(text, date, jsonb) to service_role;

-- A rink that takes back its yes: what its calendar said goes from here too, and nobody is told their ice went.
create or replace function public.forget_source(p_source text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.schedule_sources set approved = false, terms_checked = null where id = p_source;
  delete from public.ice_moves where rink_id = (select x.rink_id from public.schedule_sources x where x.id = p_source);
  delete from public.sessions where source_id = p_source;
  get diagnostics n = row_count;
  delete from public.source_checks where source_id = p_source;
  return n;
end;
$$;
revoke all on function public.forget_source(text) from public, anon, authenticated;
grant execute on function public.forget_source(text) to service_role;

-- Asks the site to send what's due, with a ticket that works once (0062), if anyone told has a phone to ring.
create or replace function public.ring_ice()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  ticket text;
begin
  if not public.push_on() or to_regnamespace('net') is null or not exists (select 1 from public.ice_moves m join public.push_phones p on p.user_id = m.user_id
      where m.told_at > now() - interval '1 day' and m.pushed_at is null) then
    return false;
  end if;
  delete from public.push_tickets where hash in (select x.hash from public.push_tickets x where x.made_at < now() - interval '2 minutes' for update skip locked);
  ticket := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.push_tickets (hash) values (sha256(convert_to(ticket, 'UTF8')));
  perform net.http_post(url := 'https://skate-lodge.vercel.app/api/push', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Ticket ' || ticket), timeout_milliseconds := 30000);
  return true;
end;
$$;

-- The timer, every 5 minutes: rings for anything still waiting, asks for the second look at a calendar that seemed to change (three times at most, a
-- quarter of an hour apart), and deletes what's a week past. With nothing waiting it asks nobody anything.
create or replace function public.ice_second_look()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  j text;
  n integer := 0;
begin
  delete from public.ice_moves m where m.day < public.la_today() - 7;
  if not public.ice_watch_on() then
    return 0;
  end if;
  perform public.ring_ice();
  for j in
    with asked as (
      update public.ice_moves m set asks = m.asks + 1, asked_at = now()
        where m.saw is not null and m.saw_at <= now() - interval '11 minutes' and m.asks < 3 and (m.asked_at is null or m.asked_at <= now() - interval '14 minutes')
          and public.la_at(m.day, m.start_time) > now()
        returning m.source_id
    ) select distinct case when x.via = 'browser' then 'kraken-calendar' else 'refresh' end from asked a join public.schedule_sources x on x.id = a.source_id and x.approved
  loop
    perform public.start_job(j);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- For the Ice page: the skater's own changed times from today on, crossed out where they were.
create or replace function public.my_ice_moves()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return (select coalesce(jsonb_agg(jsonb_build_object('rink', m.rink_id, 'date', m.day, 'start', to_char(m.start_time, 'HH24:MI'), 'end', to_char(m.end_time, 'HH24:MI'), 'kind', m.kind,
      'now', case when m.told = 'gone' then null else jsonb_build_array(to_char(time '00:00' + split_part(m.told, '-', 1)::integer * interval '1 minute', 'HH24:MI'), to_char(time '00:00' + split_part(m.told, '-', 2)::integer * interval '1 minute', 'HH24:MI')) end)
      order by m.day, m.start_time), '[]'::jsonb)
    from public.ice_moves m where m.user_id = auth.uid() and m.told_at is not null and m.told <> 'on' and m.day >= public.la_today());
end;
$$;

revoke all on function public.ice_watch_on(), public.minute_of(time), public.ice_spans(text), public.ice_says(int4range, int4multirange, int4multirange), public.ice_stars(text),
  public.ice_watch(text, text, jsonb), public.ring_ice(), public.ice_second_look() from public, anon, authenticated, service_role;
revoke all on function public.my_ice_moves() from public, anon;
grant execute on function public.my_ice_moves() to authenticated;

-- The lock screen: these join the alerts for sessions skaters keep (0020, 0022), as one push with the same fixed words and the same 10 a day.
create or replace function public.push_due()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
  who uuid[];
  out jsonb;
begin
  with due as (
    select a.id from public.schedule_alerts a where a.pushed_at is null order by a.id limit 100 for update skip locked
  ), marked as (
    update public.schedule_alerts a set pushed_at = now() from due where a.id = due.id
    returning a.user_id, a.at
  ), ice as (
    select m.id from public.ice_moves m where m.told_at is not null and m.pushed_at is null order by m.id limit 500 for update skip locked
  ), moved as (
    update public.ice_moves m set pushed_at = now() from ice where m.id = ice.id
    returning m.user_id, m.told_at as at
  )
  select coalesce(array_agg(distinct m.user_id), '{}') into who from (select * from marked union all select * from moved) m where m.at > now() - interval '1 day';
  if not public.push_on() or cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  delete from public.push_sends where day < today - 1;
  -- Count this push against each skater's day, and keep only those under the cap.
  with counted as (
    insert into public.push_sends as s (user_id, day, n)
    select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set n = least(s.n + 1, 1000) -- (second look, 2026-12-05)
    returning s.user_id, s.n
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb) into out
  from counted c join public.push_phones p on p.user_id = c.user_id
  join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.n <= 10;
  return out;
end;
$$;
revoke all on function public.push_due() from public, anon, authenticated;
grant execute on function public.push_due() to service_role;

-- Two functions get a few words more, and the rest of each stays as it is.
create or replace function pg_temp.swap(p_name text, p_old text, p_new text) returns void language plpgsql as $$
declare
  def text;
  n integer;
begin
  select pg_get_functiondef(p.oid) into strict def from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_name;
  if position(p_new in def) > 0 then
    return;
  end if;
  n := (length(def) - length(replace(def, p_old, ''))) / length(p_old);
  if n <> 1 then
    raise exception '0105: % has the old words % times, not once: %', p_name, n, left(p_old, 80);
  end if;
  execute replace(def, p_old, p_new);
end;
$$;

select pg_temp.swap('start_fresh', $w$  delete from public.ice_picks where user_id = uid;$w$, $w$  delete from public.ice_picks where user_id = uid;
  delete from public.ice_moves where user_id = uid;$w$);

-- The bell.
select pg_temp.swap('inbox_items', $w$    -- Your own change went live: how many it reached, and the token.$w$, $w$    -- A starred time on a rink's own calendar changed (0105). Its key changes with each change, so the bell shows it as new.
    union all select 'icecal:' || m.id || ':' || extract(epoch from m.told_at)::bigint, 'ice',
      case m.told when 'gone' then 'Off the calendar: ' || public.kind_words(m.kind) when 'on' then 'Back on the calendar: ' || public.kind_words(m.kind)
        else 'Your ' || public.kind_words(m.kind) || ' changed' end,
      k.name || ' · ' || case when m.told in ('gone', 'on') then public.when_words(m.day, m.start_time, m.end_time)
        else 'now ' || public.when_words(m.day, time '00:00' + split_part(m.told, '-', 1)::integer * interval '1 minute', time '00:00' + split_part(m.told, '-', 2)::integer * interval '1 minute')
          || ' (was ' || public.when_words(m.day, m.start_time, m.end_time) || ')' end || ' · From the rink''s calendar',
      (m.told_at at time zone 'America/Los_Angeles')::date
      from public.ice_moves m join public.rinks k on k.id = m.rink_id where m.user_id = p_uid and m.told_at is not null
    -- Your own change went live: how many it reached, and the token.$w$);

-- The bell's ice lines as one bar, the old time beside the new (the owner, 2027-01-01: "Build side by side"): the times on their own, for those above and for
-- the sessions skaters keep. The words stay with each line, for the pages before this one.
create or replace function public.ice_bars(p_uid uuid)
returns table (key text, ice jsonb) language sql stable security definer set search_path = '' as $$
  with t (key, kind, rink, how, was_day, was_from, was_to, now_day, now_from, now_to, said) as (
    select 'icecal:' || m.id || ':' || extract(epoch from m.told_at)::bigint, m.kind, m.rink_id, case m.told when 'gone' then 'gone' when 'on' then 'back' else 'moved' end,
      case when m.told <> 'on' then m.day end, m.start_time, m.end_time, case when m.told <> 'gone' then m.day end,
      case when m.told = 'on' then m.start_time when m.told <> 'gone' then time '00:00' + split_part(m.told, '-', 1)::integer * interval '1 minute' end,
      case when m.told = 'on' then m.end_time when m.told <> 'gone' then time '00:00' + split_part(m.told, '-', 2)::integer * interval '1 minute' end, null::text
      from public.ice_moves m where m.user_id = p_uid and m.told_at is not null
    union all select 'ice:' || a.what || ':' || c.id, c.kind, c.rink_id, h.how,
      case when h.how in ('canceled', 'removed') or (a.what = 'undone' and c.action = 'move') then c.day when h.how = 'moved' then b.day end,
      case when h.how = 'moved' and a.what = 'live' then b.s else c.start_time end, case when h.how = 'moved' and a.what = 'live' then b.e else c.end_time end,
      case when h.how in ('canceled', 'removed') then null when a.what = 'undone' then b.day else c.day end,
      case when a.what = 'undone' then b.s else c.start_time end, case when a.what = 'undone' then b.e else c.end_time end,
      case when a.what = 'undone' then 'A change was undone' when c.how = 'skaters' then 'Confirmed by 2 skaters' when c.how = 'coach' then 'Confirmed by a coach' else 'Changed by a coach' end
      from public.schedule_alerts a join public.session_changes c on c.id = a.change_id
      cross join lateral (select (c.before ->> 'day')::date as day, (c.before ->> 'start')::time as s, (c.before ->> 'end')::time as e, coalesce(c.before ->> 'cancelled', 'false') = 'true' as off) b
      cross join lateral (select case when a.what = 'undone' and c.action = 'add' then 'removed' when a.what = 'undone' and b.off then 'canceled' when a.what = 'undone' and c.action = 'cancel' then 'back'
        when a.what = 'undone' then 'moved'
        when c.action = 'cancel' then 'canceled' when c.action = 'move' and b.off then 'back' when c.action = 'move' then 'moved' else 'new' end as how) h
      -- Only the kind, price or note changed: the words say it, since both halves would be the same.
      where a.user_id = p_uid and not (h.how = 'moved' and (b.day, b.s, b.e) is not distinct from (c.day, c.start_time, c.end_time))
  )
  select t.key, jsonb_build_object('kind', t.kind, 'rink', k.name, 'how', t.how, 'by', t.said,
      'was', case when t.was_day is not null then jsonb_build_object('day', t.was_day, 'start', to_char(t.was_from, 'HH24:MI'), 'end', to_char(t.was_to, 'HH24:MI')) end,
      'now', case when t.now_day is not null then jsonb_build_object('day', t.now_day, 'start', to_char(t.now_from, 'HH24:MI'), 'end', to_char(t.now_to, 'HH24:MI')) end)
    from t join public.rinks k on k.id = t.rink;
$$;
revoke all on function public.ice_bars(uuid) from public, anon, authenticated, service_role;
select pg_temp.swap('my_inbox', $w$'day', it.day, 'new', it.fresh) order by it.day desc, it.key) from it)$w$, $w$'day', it.day, 'new', it.fresh)
        || case when b.ice is null then '{}'::jsonb else jsonb_build_object('ice', b.ice) end order by it.day desc, it.key) from it left join public.ice_bars(uid) b on b.key = it.key)$w$);

do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    begin
      execute 'create extension if not exists pg_cron';
      execute 'create extension if not exists pg_net with schema extensions';
      execute $cron$select cron.schedule('ice-second-look', '2-59/5 * * * *', 'select public.ice_second_look()')$cron$;
    exception when others then
      raise warning 'The second look''s timer could not be scheduled (%). Switch on pg_cron and pg_net (Database, Extensions) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end $do$;

notify pgrst, 'reload schema';
