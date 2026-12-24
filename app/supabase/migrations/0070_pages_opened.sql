-- 10 XP the first time a skater opens each page (the owner, 2026-12-24: "When users visit each webpage for the first time they
-- should earn 10 experience points as a thank you for checking out the new unvisited page"). Run after 0069.
--
-- What could a stranger do with this? Without an account, nothing. The pages and the 10 are written here, and a device sends
-- only a page's name. Someone signed in could name every page without looking and get the 230 XP that looking gives, once.
-- Nobody else can read which pages a skater opened.

create table public.pages_opened (
  user_id uuid not null references auth.users on delete cascade,
  page text not null check (page in ('home', 'ice', 'map', 'passport', 'practice', 'skill', 'sessions', 'warmup', 'jumplab', 'music', 'programs', 'journal',
    'coach', 'skates', 'shops', 'messages', 'friends', 'club', 'pond', 'wardrobe', 'trophies', 'account', 'privacy')),
  day date not null default public.la_today(),
  primary key (user_id, page)
);
alter table public.pages_opened enable row level security;
revoke all on public.pages_opened from public, anon, authenticated;

-- A page was opened. { ok, new, pages }: new is true the first time, pages is every page opened so far, with its day.
create function public.page_opened(p_page text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  first_time boolean := false;
begin
  perform public.ready_or_stop();
  begin
    insert into public.pages_opened (user_id, page) values (me, p_page) on conflict do nothing;
    first_time := found;
  exception when check_violation or not_null_violation then
    return '{"ok": false}'::jsonb; -- not one of the pages
  end;
  return public.my_pages_opened() || jsonb_build_object('new', first_time);
end;
$$;
create function public.my_pages_opened()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object('ok', true, 'pages', coalesce((select jsonb_object_agg(o.page, o.day) from public.pages_opened o where o.user_id = auth.uid()), '{}'::jsonb));
end;
$$;
revoke execute on function public.page_opened(text), public.my_pages_opened() from public, anon;
grant execute on function public.page_opened(text) to authenticated;
grant execute on function public.my_pages_opened() to authenticated;

-- As in 0068, with 10 XP for each page.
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
  from public.paid_finishes(p_uid) f
  union all
  select (o.day, 'page', o.page, 10, '{}'::jsonb, true)::public.xp_item
  from public.pages_opened o where o.user_id = p_uid;
$$;

-- As in 0068. A page's 10 count beside the day's limit and aren't doubled on a Fresh Ice day, like a quarter's 150: looking
-- around on the first day never uses up what the first practice would earn.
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
      from (select i.day, i.xp * (case when i.day = any(fresh) and i.kind not in ('stamp', 'event', 'finish', 'page') then 2 else 1 end) as xp, i.kind in ('finish', 'page') as finish from unnest(p_items) i where i.eligible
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

-- As in 0068. The pages' XP isn't part of the day's limit, so a receipt says it was reached only when it was.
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
      from (select i.xp * (case when day_cap > cap and i.kind not in ('stamp', 'event') then 2 else 1 end) as xp from unnest(items) i where i.eligible and i.kind not in ('finish', 'page') and i.day = s.day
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

-- As in 0053. The XP goes back to nothing, so the pages can be new again.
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
  delete from public.pond_stickers where pond = uid or from_id = uid;
  delete from public.last_on where user_id = uid;
  delete from public.pages_opened where user_id = uid;
  update public.profiles set wearing = null where id = uid; -- the level it was earned with is gone
  delete from public.skater_names_past where user_id = uid and not taken_down;
  -- What a level or badge had unlocked, the outfit, and the skater's name.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null, skater_name = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$$;
