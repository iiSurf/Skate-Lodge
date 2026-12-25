-- The weekly club challenge (the owner, 2026-12-25: "clubs working on a challenge together by each individual xp earned"; design/club-challenge.jpg,
-- "Yes, build it" the same day). Every member's XP counts toward one goal for the week, the more who skate the easier it gets, and
-- everyone who skated in a won week gets that week's stuffed animal for their skater to hold. Run after 0082. Safe while the old pages are live.
--
-- Only counts ever leave here, never who skated or who didn't. The numbers and how they were chosen are in ROADMAP.md. Which
-- animal belongs to which week is the page's own list (js/toy/list.js): here an animal is only the Monday it was won for.
-- To switch it off: update public.kill_switches set enabled = false where name = 'club_challenge';

insert into public.kill_switches (name, enabled) values ('club_challenge', true) on conflict (name) do nothing;

-- ---------- tables ----------

-- One row a club a week, from its first. Kept, so a year from now a skater can be told how many their club won.
create table public.club_weeks (
  club_id bigint not null references public.clubs on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  usual integer not null check (usual >= 3),
  goal integer not null check (goal > 0),
  skaters integer not null default 0 check (skaters >= 0),
  points integer not null default 0 check (points >= 0),
  won_at timestamptz,
  giant_at timestamptz,
  done boolean not null default false,
  worked_at timestamptz not null default now(),
  primary key (club_id, week)
);
-- A stuffed animal a skater has: one for each week, whichever of their clubs won it.
create table public.toys_won (
  user_id uuid not null references auth.users on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  club_id bigint references public.clubs on delete set null,
  giant boolean not null default false,
  at timestamptz not null default now(),
  picked_at timestamptz,
  giant_seen_at timestamptz,
  primary key (user_id, week)
);
alter table public.club_weeks enable row level security;
alter table public.toys_won enable row level security;
revoke all on public.club_weeks, public.toys_won from public, anon, authenticated;

-- holding: the Monday of the animal their skater holds. miss_seen: the last week they were told the club just missed.
alter table public.profiles add column holding date, add column miss_seen date;

-- ---------- the numbers ----------

-- The first week there is.
create function public.challenge_from()
returns date language sql immutable set search_path = '' as $$ select date '2026-12-28' $$;

create function public.challenge_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'club_challenge'), false);
$$;

create function public.challenge_people(p_club bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club;
$$;

-- How many usually skate in a week: the middle of the club's last four. It starts at a third of the members, goes up by one a
-- week at most and down by three, and stays between a sixth and a half of them, never under 3.
create function public.usual_skaters(p_club bigint, p_week date, p_people integer)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  low integer := greatest(3, ceil(p_people / 6.0)::integer);
  high integer := greatest(3, floor(p_people / 2.0)::integer);
  before integer := (select k.usual from public.club_weeks k where k.club_id = p_club and k.week < p_week order by k.week desc limit 1);
  middle numeric;
begin
  if before is null then
    return least(greatest(round(p_people / 3.0)::integer, low), high);
  end if;
  select percentile_cont(0.5) within group (order by x.skaters) into middle
    from (select k.skaters from public.club_weeks k where k.club_id = p_club and k.week < p_week order by k.week desc limit 4) x;
  return least(greatest(least(greatest(round(middle)::integer, before - 3), before + 1), low), high);
end;
$$;

-- What a week is worth: each skater's XP up to 150, then everyone's together times 1 plus the skaters over the usual number,
-- 2.5 at most.
create function public.week_points(p_xp integer, p_skaters integer, p_usual integer)
returns integer language sql immutable set search_path = '' as $$
  select least(p_xp::bigint * (p_usual + p_skaters) / p_usual, p_xp::bigint * 5 / 2)::integer;
$$;

-- ---------- working a club's weeks out ----------

-- Every week that can still change: this one, and the last until Wednesday, when its Sunday can no longer be written down
-- (window_end). A week nobody looked at is worked out here later, the same. A won week stays won, whoever leaves.
create function public.work_club_weeks(p_club bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  each_most constant integer := 150;
  this_week date := date_trunc('week', public.la_today())::date;
  from_week date;
  people integer := public.challenge_people(p_club);
  m record;
  k public.club_weeks;
  items public.xp_item[];
  parts jsonb := '[]'::jsonb;
  w date;
  n integer;
  xp integer;
  pts integer;
  u integer;
begin
  select coalesce(min(c.week) filter (where not c.done), max(c.week) + 7, greatest(this_week, public.challenge_from())) into from_week
    from public.club_weeks c where c.club_id = p_club;
  if from_week > this_week then
    return;
  end if;
  -- Each member's weeks, from the XP the server works out for them. Only members with something in these weeks are worked out.
  for m in
    select g.user_id, (g.since at time zone 'America/Los_Angeles')::date as since
    from public.club_members g join public.profiles p on p.id = g.user_id and p.closed_at is null
    where g.club_id = p_club and (
      exists (select 1 from public.practice_sessions s where s.user_id = g.user_id and s.date >= from_week)
      or exists (select 1 from public.jump_results r where r.user_id = g.user_id and r.first_synced_at >= from_week::timestamp at time zone 'America/Los_Angeles')
      or exists (select 1 from public.rink_stamps t where t.user_id = g.user_id and t.first_visit >= from_week)
      or exists (select 1 from public.club_visits v where v.user_id = g.user_id and v.day >= from_week)
      or exists (select 1 from public.pages_opened o where o.user_id = g.user_id and o.day >= from_week)
      or exists (select 1 from public.office_logs l where l.user_id = g.user_id and l.day >= from_week)
      or exists (select 1 from public.hour_finishes h where h.user_id = g.user_id and h.at >= from_week::timestamp at time zone 'America/Los_Angeles'))
  loop
    -- Someone starting fresh or leaving right now is left out; from here to the end of this, their wipe waits, and then takes what's given here too.
    continue when not pg_try_advisory_xact_lock_shared(hashtextextended('start_fresh:' || m.user_id::text, 0));
    items := public.all_items(m.user_id);
    parts := parts || coalesce((
      select jsonb_agg(jsonb_build_object('u', m.user_id, 'w', x.week, 'xp', x.xp, 'on', x.skated)) from (
        select date_trunc('week', d.day)::date as week, sum(d.xp)::integer as xp, bool_or(d.skated) as skated from (
          select (e.v ->> 'day')::date as day, (e.v ->> 'xp')::integer as xp, false as skated
            from jsonb_array_elements(public.progress_state(m.user_id, items) -> 'days') e(v)
          union all select i.day, 0, true from unnest(items) i where i.kind = 'session' and i.eligible) d
        -- Only from the day they joined: what they did before is no news for the club.
        where d.day >= greatest(from_week, m.since) and d.day <= this_week + 6
        group by 1) x), '[]'::jsonb);
  end loop;

  for w in select g::date from generate_series(from_week, this_week, interval '7 days') g loop
    select * into k from public.club_weeks c where c.club_id = p_club and c.week = w;
    select count(*) filter (where (e.v ->> 'on')::boolean), coalesce(sum(least((e.v ->> 'xp')::integer, each_most)), 0) into n, xp
      from jsonb_array_elements(parts) e(v) where (e.v ->> 'w')::date = w;
    -- A week with fewer than four members isn't counted, not even later: the count would say who.
    if (select count(*) from public.club_members g join public.profiles p on p.id = g.user_id and p.closed_at is null
        where g.club_id = p_club and (g.since at time zone 'America/Los_Angeles')::date <= w + 6) < 4 then
      n := 0;
      xp := 0;
    end if;
    -- The goal is set when the week is first looked at. A club's very first week follows its members as they join.
    if k.club_id is null or (k.won_at is null and not exists (select 1 from public.club_weeks c where c.club_id = p_club and c.week < w)) then
      u := public.usual_skaters(p_club, w, people);
    else
      u := k.usual;
    end if;
    -- The club's numbers only ever go up: a drop as someone leaves, is removed or deletes a session would say what was theirs.
    n := greatest(n, coalesce(k.skaters, 0));
    pts := greatest(public.week_points(xp, n, u), coalesce(k.points, 0));
    insert into public.club_weeks as c (club_id, week, usual, goal, skaters, points, won_at, giant_at, done, worked_at)
      values (p_club, w, u, 220 * u, n, pts, case when pts >= 220 * u then now() end, case when pts >= 330 * u then now() end, now() >= public.window_end(w + 6), now())
      on conflict (club_id, week) do update set usual = excluded.usual, goal = excluded.goal, skaters = excluded.skaters, points = excluded.points,
        won_at = coalesce(c.won_at, excluded.won_at), giant_at = coalesce(c.giant_at, excluded.giant_at), done = excluded.done, worked_at = excluded.worked_at
      returning * into k;
    if k.won_at is not null then
      insert into public.toys_won as t (user_id, week, club_id, giant)
        select (e.v ->> 'u')::uuid, w, p_club, k.giant_at is not null from jsonb_array_elements(parts) e(v) where (e.v ->> 'w')::date = w and (e.v ->> 'on')::boolean order by 1
        -- In two clubs that won: the giant one counts, with the club it came from.
        on conflict (user_id, week) do update set giant = true, club_id = excluded.club_id where excluded.giant and not t.giant;
    end if;
  end loop;
end;
$$;

-- ---------- what the pages ask ----------

-- A club's week, for one of its members: counts for the club, and their own part.
create function public.club_challenge(p_club bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := public.la_today();
  this_week date := date_trunc('week', today)::date;
  k public.club_weeks;
  last public.club_weeks;
  items public.xp_item[];
  went boolean;
  mine_from date; -- what you did this week before you joined isn't the club's
begin
  perform public.ready_or_stop();
  if not public.challenge_on() or public.my_role(p_club) is null then
    return jsonb_build_object('ok', false);
  end if;
  if this_week < public.challenge_from() then
    return jsonb_build_object('ok', true, 'today', today, 'starts', public.challenge_from());
  end if;
  -- With fewer than four, a count would say who.
  if public.challenge_people(p_club) < 4 then
    return jsonb_build_object('ok', true, 'today', today, 'week', this_week, 'small', true);
  end if;
  select * into k from public.club_weeks c where c.club_id = p_club and c.week = this_week;
  -- Every ten minutes at most, whoever asks and whatever they just saved: counted on demand, two looks a moment apart would give
  -- one person's XP. Your own part below is always up to date.
  if k.club_id is null or k.worked_at < now() - interval '10 minutes' then
    -- One at a time for each club: anyone else is given what's kept.
    if k.club_id is null then
      perform pg_advisory_xact_lock(hashtextextended('club_week:' || p_club, 0));
      went := not exists (select 1 from public.club_weeks c where c.club_id = p_club and c.week = this_week);
    else
      went := pg_try_advisory_xact_lock(hashtextextended('club_week:' || p_club, 0));
    end if;
    if went then
      perform public.work_club_weeks(p_club);
    end if;
    select * into k from public.club_weeks c where c.club_id = p_club and c.week = this_week;
  end if;
  select * into last from public.club_weeks c where c.club_id = p_club and c.week = this_week - 7;
  items := public.all_items(me);
  select greatest(this_week, (g.since at time zone 'America/Los_Angeles')::date) into mine_from from public.club_members g where g.club_id = p_club and g.user_id = me;
  return jsonb_build_object('ok', true, 'today', today, 'week', this_week, 'usual', k.usual, 'goal', k.goal, 'skaters', k.skaters, 'points', k.points,
    'won', k.won_at is not null, 'giant', k.giant_at is not null,
    'mine', jsonb_build_object('xp', least(150, coalesce((select sum((e.v ->> 'xp')::integer) from jsonb_array_elements(public.progress_state(me, items) -> 'days') e(v) where (e.v ->> 'day')::date >= mine_from), 0)),
      'skated', exists (select 1 from unnest(items) i where i.kind = 'session' and i.eligible and i.day >= mine_from)),
    'wins', coalesce((select jsonb_agg(jsonb_build_object('week', x.week, 'giant', x.giant_at is not null) order by x.week desc)
      from (select c.week, c.giant_at from public.club_weeks c where c.club_id = p_club and c.won_at is not null order by c.week desc limit 60) x), '[]'::jsonb),
    -- Won and not picked up yet, the oldest first.
    'open', coalesce((select jsonb_agg(jsonb_build_object('week', t.week, 'giant', t.giant, 'picked', t.picked_at is not null, 'skaters', c.skaters) order by t.week)
      from public.toys_won t join public.club_weeks c on c.club_id = p_club and c.week = t.week
      where t.user_id = me and t.club_id = p_club and (t.picked_at is null or (t.giant and t.giant_seen_at is null))), '[]'::jsonb),
    -- Last week's near miss (70 percent or more), once, for those who skated in it, and only when it can't be won any more.
    'missed', case when last.done and last.won_at is null and last.points * 10 >= last.goal * 7 and coalesce((select p.miss_seen < last.week from public.profiles p where p.id = me), true)
        and exists (select 1 from unnest(items) i where i.kind = 'session' and i.eligible and i.day between last.week and last.week + 6)
      then jsonb_build_object('week', last.week, 'skaters', last.skaters, 'usual', last.usual, 'percent', floor(100.0 * last.points / last.goal)::integer) end);
end;
$$;

-- The stuffed animals you have, and the one your skater holds.
create function public.my_toys()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object('ok', true, 'holding', (select p.holding from public.profiles p where p.id = auth.uid()),
    'toys', coalesce((select jsonb_agg(jsonb_build_object('week', t.week, 'giant', t.giant, 'club', c.name) order by t.week desc)
      from public.toys_won t left join public.clubs c on c.id = t.club_id where t.user_id = auth.uid()), '[]'::jsonb));
end;
$$;

-- Holds one of them; null puts it away.
create function public.hold_toy(p_week date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  if p_week is not null and not exists (select 1 from public.toys_won t where t.user_id = me and t.week = p_week) then
    return jsonb_build_object('ok', false, 'why', 'That one isn''t yours yet.');
  end if;
  update public.profiles set holding = p_week where id = me;
  return jsonb_build_object('ok', true, 'holding', p_week);
end;
$$;

-- What was just shown, so it's shown once on every device: 'toy' picks a won animal up and holds it, 'giant' is the giant one
-- seen, and 'miss' a week that was close.
create function public.challenge_seen(p_what text, p_week date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  this_week date := date_trunc('week', public.la_today())::date;
begin
  perform public.ready_or_stop();
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  if p_what = 'toy' then
    update public.toys_won t set picked_at = now() where t.user_id = me and t.week = p_week and t.picked_at is null;
    if found then
      update public.profiles set holding = p_week where id = me;
      return jsonb_build_object('ok', true, 'holding', p_week);
    end if;
  elsif p_what = 'giant' then
    update public.toys_won t set giant_seen_at = now() where t.user_id = me and t.week = p_week and t.giant and t.giant_seen_at is null;
    return jsonb_build_object('ok', found);
  elsif p_what = 'miss' and p_week = this_week - 7 then
    update public.profiles p set miss_seen = p_week where p.id = me and (p.miss_seen is null or p.miss_seen < p_week);
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false);
end;
$$;

-- The latest giant one, which sits on their pond, for them and for friends who visit (the owner, 2026-12-25: "the giant animal should
-- show on the pond for those who have earned it"). A friend in the same club can tell from it that they skated that week.
create function public.giant_of(p_uid uuid)
returns date language sql stable security definer set search_path = '' as $$
  select max(t.week) from public.toys_won t where t.user_id = p_uid and t.giant and public.challenge_on();
$$;
-- The one they hold, which they choose, and their friends see. Nobody's while the challenge is switched off.
create function public.toy_held(p_uid uuid)
returns date language sql stable security definer set search_path = '' as $$
  select p.holding from public.profiles p where p.id = p_uid and public.challenge_on();
$$;

-- ---------- functions that stay as they are but for a line ----------

-- Each is made again from its own text with one part swapped, as in 0080: who may call it stays as it was. If a part isn't
-- there, nothing here is kept and the message says which.
do $do$
declare
  part record;
  def text;
begin
  for part in select * from (values
    (1, 'public.my_outfit()', $w$'stands', true,$w$, $w$'stands', true, 'toy', public.toy_held(p.id), 'toys', public.challenge_on(),$w$),
    (2, 'public.my_friends()', $w$'buddy', p.buddy,$w$, $w$'buddy', p.buddy, 'toy', public.toy_held(p.id),$w$),
    (3, 'public.visit_pond(text)', $w$'buddy', p.buddy,$w$, $w$'buddy', p.buddy, 'toy', public.toy_held(p.id), 'giant', public.giant_of(other),$w$),
    (4, 'public.my_pond()', $w$jsonb_build_object('stickers',$w$, $w$jsonb_build_object('giant', public.giant_of(auth.uid()), 'stickers',$w$),
    (5, 'public.start_fresh()', $w$  delete from public.pages_opened where user_id = uid;$w$, $w$  delete from public.pages_opened where user_id = uid;
  delete from public.toys_won where user_id = uid;
  update public.profiles set holding = null, miss_seen = null where id = uid;$w$)
  ) v(n, fn, old, new) order by n loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if (length(def) - length(replace(def, part.old, ''))) / length(part.old) <> 1 then
      raise exception '0083: part % of % isn''t there once', part.n, part.fn;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;

-- ---------- who may ask ----------

revoke execute on function public.challenge_from(), public.challenge_on(), public.challenge_people(bigint), public.usual_skaters(bigint, date, integer), public.week_points(integer, integer, integer),
  public.work_club_weeks(bigint), public.giant_of(uuid), public.toy_held(uuid) from public, anon, authenticated;
revoke execute on function public.club_challenge(bigint), public.my_toys(), public.hold_toy(date), public.challenge_seen(text, date) from public, anon;
grant execute on function public.club_challenge(bigint) to authenticated;
grant execute on function public.my_toys() to authenticated;
grant execute on function public.hold_toy(date) to authenticated;
grant execute on function public.challenge_seen(text, date) to authenticated;
