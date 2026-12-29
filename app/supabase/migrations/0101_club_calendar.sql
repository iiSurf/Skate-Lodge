-- The club's calendar, more like the one the team knows (the owner, 2026-12-29, "Build it"; design/club-calendar.jpg): a color of its
-- own, a time it ends, and events that come back every week. Run after 0100, before the new pages. Safe while the old pages are live,
-- and safe to run twice. The plan and "What could a stranger do with this?" are in LOG.md, 2026-12-29.
--
-- An event that comes back is a row for each day, tied together by "series". So reminders, who came, the phone's link and the nightly
-- tidy work on each one as they always have, and one day can be moved or taken off without the rest.

alter table public.club_dates add column if not exists until time;
alter table public.club_dates add column if not exists colour text;
alter table public.club_dates add column if not exists series uuid;
alter table public.club_dates drop constraint if exists club_dates_until;
alter table public.club_dates add constraint club_dates_until check (until is null or (at is not null and (last_day is not null or until > at)));
alter table public.club_dates drop constraint if exists club_dates_colour;
alter table public.club_dates add constraint club_dates_colour check (colour in ('red', 'pink', 'peach', 'orange', 'yellow', 'green', 'mint', 'teal', 'sky', 'blue', 'purple', 'gray'));
create index if not exists club_dates_series on public.club_dates (series, day) where series is not null;

-- As in 0060, with when the president's own events end, their color, and whether they come back.
drop function if exists public.club_days(bigint, date, date);
create function public.club_days(p_club bigint, p_from date, p_to date)
returns table (what text, ref bigint, kind text, title text, day date, last_day date, at time, until time, place text, colour text, weekly boolean)
language sql stable security definer set search_path = '' as $$
  select 'date', d.id, d.kind, d.title, d.day, d.last_day, d.at, d.until, d.place, d.colour, d.series is not null from public.club_dates d
    where d.club_id = p_club and d.day <= p_to and coalesce(d.last_day, d.day) >= p_from
  union all select 'fundraiser', f.id, 'fundraiser', f.name, f.day, null, f.starts, f.ends, f.place, null, false from public.club_fundraisers f
    where f.club_id = p_club and f.day between p_from and p_to
  union all select 'order', o.id, 'registration', o.name || ' close', (o.closes_at at time zone 'America/Los_Angeles')::date, null, (o.closes_at at time zone 'America/Los_Angeles')::time, null, null, null, false
    from public.club_orders o where o.club_id = p_club and o.opened_at is not null and (o.closes_at at time zone 'America/Los_Angeles')::date between p_from and p_to;
$$;

-- As in 0060, with how many more there are of one that comes back, and the last of them.
create or replace function public.club_date(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d public.club_dates;
begin
  perform public.ready_or_stop();
  select * into d from public.club_dates x where x.id = p_id;
  if not found or not public.in_club_life(d.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'club', d.club_id, 'can_edit', public.my_role(d.club_id) = 'admin', 'remind', public.my_reminders_on('date', d.id),
    'repeats', case when d.series is not null then (select jsonb_build_object('last', max(x.day), 'after', count(*) filter (where (x.day, x.id) > (d.day, d.id))) from public.club_dates x where x.series = d.series and x.club_id = d.club_id) end)
    || to_jsonb(d) - 'club_id' - 'series';
end;
$$;

-- p_id null: a new one. p_weekly: it comes back on the same weekday, up to and on that day. p_all: this one and the ones after it, moved
-- by as many days as this one is. Only the president, asked each time.
create or replace function public.save_club_event(p_club bigint, p_id bigint, p_kind text, p_title text, p_day date, p_last date, p_at time, p_until time, p_place text, p_details text, p_colour text, p_weekly date default null, p_all boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_title text := public.clean_line(p_title, 60);
  v_place text := nullif(trim(coalesce(p_place, '')), '');
  v_details text := nullif(trim(coalesce(p_details, '')), '');
  v_last date := nullif(p_last, p_day);
  v_until time := case when p_at is not null then p_until end;
  v_days date[];
  v_series uuid;
  was public.club_dates;
  x public.club_dates;
  v_id bigint := p_id;
  v_day date;
  n integer := 1; -- how many days this one save touches
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if p_kind is null or p_kind not in ('fundraiser', 'bonding', 'registration', 'collegiate', 'practice', 'competition', 'other') then
    return jsonb_build_object('ok', false, 'why', 'kind');
  end if;
  if p_colour is not null and p_colour not in ('red', 'pink', 'peach', 'orange', 'yellow', 'green', 'mint', 'teal', 'sky', 'blue', 'purple', 'gray') then
    return jsonb_build_object('ok', false, 'why', 'colour');
  end if;
  if v_title is null or (v_place is not null and public.clean_line(v_place, 80) is null) or (v_details is not null and public.clean_words(v_details, 500) is null) then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  v_place := public.clean_line(v_place, 80);
  v_details := public.clean_words(v_details, 500);
  if p_day is null or p_day not between public.la_today() - 400 and public.la_today() + 730 or (p_last is not null and (p_last < p_day or p_last > p_day + 31)) then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if v_until is not null and v_last is null and v_until <= p_at then
    return jsonb_build_object('ok', false, 'why', 'until');
  end if;
  -- A year of weeks at most, and never one on top of the next.
  if p_weekly is not null then
    if p_weekly not between p_day + 7 and p_day + 371 or p_weekly > public.la_today() + 730 or v_last > p_day + 6 then
      return jsonb_build_object('ok', false, 'why', 'weekly');
    end if;
    n := (p_weekly - p_day) / 7 + 1;
  end if;
  -- The same one again: a double tap, or the answer to the first got lost on the way.
  -- For one that comes back, the same one until a later day goes on with those weeks: only the days it doesn't have yet are added.
  if p_id is null and p_weekly is not null then
    select d.series into v_series from public.club_dates d where d.club_id = p_club and d.series is not null and (d.kind, d.title) = (p_kind, v_title)
      and d.day between p_day and p_weekly and (d.day - p_day) % 7 = 0
      and (d.last_day - d.day, d.at, d.until, d.place, d.details, d.colour) is not distinct from (v_last - p_day, p_at, v_until, v_place, v_details, p_colour) order by d.day, d.id limit 1;
    select array_agg(p_day + 7 * w order by w) into v_days from generate_series(0, n - 1) w
      where not exists (select 1 from public.club_dates d where d.club_id = p_club and d.series = v_series and d.day = p_day + 7 * w);
    n := coalesce(cardinality(v_days), 0);
    if n = 0 then
      select d.id into v_id from public.club_dates d where d.club_id = p_club and d.series = v_series and d.day = p_day order by d.id limit 1;
      return jsonb_build_object('ok', true, 'id', v_id);
    end if;
  elsif p_id is null then
    select d.id into v_id from public.club_dates d where d.club_id = p_club and (d.kind, d.title, d.day) = (p_kind, v_title, p_day)
      and (d.last_day, d.at, d.until, d.place, d.details, d.colour) is not distinct from (v_last, p_at, v_until, v_place, v_details, p_colour) and d.series is null order by d.id limit 1;
    if v_id is not null then
      return jsonb_build_object('ok', true, 'id', v_id);
    end if;
  else
    select * into was from public.club_dates d where d.id = p_id and d.club_id = p_club for update;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    -- One that comes back already isn't made to come back again.
    if p_weekly is not null and was.series is not null then
      return jsonb_build_object('ok', false, 'why', 'weekly');
    end if;
  end if;
  if not public.safety_try('date', 150) or ((p_id is null or p_weekly is not null) and (select count(*) from public.club_dates d where d.club_id = p_club) + n - (p_id is not null)::integer > 1000) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if p_id is null and p_weekly is not null then
    v_series := coalesce(v_series, gen_random_uuid());
    insert into public.club_dates (club_id, kind, title, day, last_day, at, until, place, details, colour, series)
      select p_club, p_kind, v_title, x_day, x_day + (v_last - p_day), p_at, v_until, v_place, v_details, p_colour, v_series from unnest(v_days) x_day;
    select d.id into v_id from public.club_dates d where d.club_id = p_club and d.series = v_series and d.day >= p_day order by d.day, d.id limit 1;
  elsif p_id is null then
    insert into public.club_dates (club_id, kind, title, day, last_day, at, until, place, details, colour, series)
      values (p_club, p_kind, v_title, p_day, v_last, p_at, v_until, v_place, v_details, p_colour, null) returning id into v_id;
  else
    v_series := case when p_weekly is not null then gen_random_uuid() else was.series end;
    -- All of them are looked at before any is changed: who came to one that is over holds its day and kind.
    if exists (select 1 from public.club_dates d join public.club_visits v on v.what = 'date' and v.ref = d.id
        where (d.id = p_id or (p_all and d.series = was.series and d.club_id = p_club and (d.day, d.id) > (was.day, was.id)))
          and (p_kind, p_day - was.day, v_last - p_day) is distinct from (d.kind, 0, d.last_day - d.day)) then
      return jsonb_build_object('ok', false, 'why', 'ticked');
    end if;
    if p_all and was.series is not null and exists (select 1 from public.club_dates d where d.series = was.series and d.club_id = p_club and d.day > was.day and d.day + (p_day - was.day) > public.la_today() + 730) then
      return jsonb_build_object('ok', false, 'why', 'day');
    end if;
    n := 0;
    for x in select * from public.club_dates d where d.id = p_id or (p_all and d.series = was.series and d.club_id = p_club and (d.day, d.id) > (was.day, was.id)) order by d.id for update loop
      v_day := x.day + (p_day - was.day);
      update public.club_visits v set title = v_title where v.what = 'date' and v.ref = x.id;
      update public.club_dates d set kind = p_kind, title = v_title, day = v_day, last_day = v_day + (v_last - p_day), at = p_at, until = v_until, place = v_place, details = v_details, colour = p_colour, series = v_series where d.id = x.id;
      perform public.move_reminders('date', x.id, x.day, x.at);
      n := n + 1;
    end loop;
  end if;
  if p_id is not null and p_weekly is not null then
    insert into public.club_dates (club_id, kind, title, day, last_day, at, until, place, details, colour, series)
      select p_club, p_kind, v_title, p_day + 7 * w, v_last + 7 * w, p_at, v_until, v_place, v_details, p_colour, v_series from generate_series(1, (p_weekly - p_day) / 7) w;
  end if;
  perform public.club_log(p_club, case when p_id is null then 'added ' else 'changed ' end || v_title || ' on the calendar' || case when p_weekly is not null then ', every week' when n > 1 then ', and the ones after it' else '' end);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- The pages from before ask with this one: it keeps the color and the end, unless the event now starts after its end.
create or replace function public.save_club_date(p_club bigint, p_id bigint, p_kind text, p_title text, p_day date, p_last date, p_at time, p_place text, p_details text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  was record;
begin
  perform public.ready_or_stop();
  select d.until, d.colour into was from public.club_dates d where d.id = p_id and d.club_id = p_club;
  return public.save_club_event(p_club, p_id, p_kind, p_title, p_day, p_last, p_at, case when nullif(p_last, p_day) is not null or was.until > p_at then was.until end, p_place, p_details, was.colour);
end;
$$;

-- As remove_club_date (0061), for one, or for it and the ones after it.
create or replace function public.remove_club_event(p_id bigint, p_all boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  d public.club_dates;
  x public.club_dates;
  n integer := 0;
begin
  perform public.ready_or_stop();
  select * into d from public.club_dates y where y.id = p_id;
  perform 1 from public.clubs c where c.id = d.club_id for no key update;
  if d.club_id is null or public.my_role(d.club_id) is distinct from 'admin' or not public.in_club_life(d.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  for x in select * from public.club_dates y where y.id = p_id or (p_all and y.series = d.series and y.club_id = d.club_id and (y.day, y.id) > (d.day, d.id)) order by y.id for update loop
    delete from public.club_dates y where y.id = x.id;
    if coalesce(x.last_day, x.day) >= public.la_today() - 14 then
      delete from public.club_visits v where v.what = 'date' and v.ref = x.id;
    end if;
    delete from public.club_reminders r where r.what = 'date' and r.ref = x.id;
    n := n + 1;
  end loop;
  perform public.club_log(d.club_id, 'took ' || d.title || ' off the calendar' || case when n > 1 then ', and the ones after it' else '' end);
  return jsonb_build_object('ok', true);
end;
$$;
create or replace function public.remove_club_date(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return public.remove_club_event(p_id, false);
end;
$$;

-- ---------- who may call what ----------

do $$
declare f regprocedure;
begin
  revoke execute on function public.club_days(bigint, date, date) from public, anon, authenticated;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('club_date', 'save_club_date', 'save_club_event', 'remove_club_date', 'remove_club_event') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
