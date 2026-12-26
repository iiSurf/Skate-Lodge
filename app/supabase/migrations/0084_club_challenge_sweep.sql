-- The weekly club challenge, after a sweep of it (2026-12-25). Run after 0083. Safe while the old pages are live, and safe to run twice.
-- 1. People who join on the Monday after a club's first week no longer raise that week's goal, which could take a win away. Best run
--    before the first week starts, Monday, December 28, 2026.
-- 2. Skate in a week the club has already won, and the stuffed animal is yours at once, not up to ten minutes later.
-- 3. "So close" is only for those who skated in that week as a member.
-- 4. In a club that went down to three, a stuffed animal won before can still be picked up.
-- 5. In a club's first week, someone leaving or being removed no longer makes the goal easier: the change said what was theirs, and
--    could turn a finished week into a win.

-- As in 0083, but the goal of a club's first week follows only those who had joined by its end.
create or replace function public.work_club_weeks(p_club bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  each_most constant integer := 150;
  this_week date := date_trunc('week', public.la_today())::date;
  from_week date;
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
      -- Its members as that week ended: people who join on the Monday after never make a finished week harder (the sweep, 2026-12-25).
      u := public.usual_skaters(p_club, w, (select count(*)::integer from public.club_members g join public.profiles p on p.id = g.user_id and p.closed_at is null
        where g.club_id = p_club and (g.since at time zone 'America/Los_Angeles')::date <= w + 6));
      -- Never down within the week, as with the numbers below: an easier goal as someone leaves would say what was theirs.
      u := greatest(u, k.usual);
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

-- As in 0083, with 2, 3 and 4.
create or replace function public.club_challenge(p_club bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := public.la_today();
  this_week date := date_trunc('week', today)::date;
  k public.club_weeks;
  last public.club_weeks;
  items public.xp_item[];
  went boolean;
  few boolean;
  free boolean;
  joined date;
  waiting jsonb;
  mine_from date; -- what you did this week before you joined isn't the club's
begin
  perform public.ready_or_stop();
  if not public.challenge_on() or public.my_role(p_club) is null then
    return jsonb_build_object('ok', false);
  end if;
  if this_week < public.challenge_from() then
    return jsonb_build_object('ok', true, 'today', today, 'starts', public.challenge_from());
  end if;
  -- With fewer than four, a count would say who: nothing is counted, and nothing of the week is told.
  few := public.challenge_people(p_club) < 4;
  select * into k from public.club_weeks c where c.club_id = p_club and c.week = this_week;
  -- Every ten minutes at most, whoever asks and whatever they just saved: counted on demand, two looks a moment apart would give
  -- one person's XP. Your own part below is always up to date.
  if not few and (k.club_id is null or k.worked_at < now() - interval '10 minutes') then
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
  -- First, so someone starting fresh at this very moment isn't given an animal by what they had before.
  free := pg_try_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  items := public.all_items(me);
  select (g.since at time zone 'America/Los_Angeles')::date into joined from public.club_members g where g.club_id = p_club and g.user_id = me;
  mine_from := greatest(this_week, joined);
  went := exists (select 1 from unnest(items) i where i.kind = 'session' and i.eligible and i.day between mine_from and this_week + 6);
  -- Skated in a week that's already won: theirs at once, not at the next count. It says nothing about anyone else.
  if k.won_at is not null and went and free then
    insert into public.toys_won as t (user_id, week, club_id, giant) values (me, this_week, p_club, k.giant_at is not null)
      on conflict (user_id, week) do update set giant = true, club_id = excluded.club_id where excluded.giant and not t.giant;
  end if;
  -- Won and not picked up yet, the oldest first.
  waiting := coalesce((select jsonb_agg(jsonb_build_object('week', t.week, 'giant', t.giant, 'picked', t.picked_at is not null, 'skaters', c.skaters) order by t.week)
    from public.toys_won t join public.club_weeks c on c.club_id = p_club and c.week = t.week
    where t.user_id = me and t.club_id = p_club and (t.picked_at is null or (t.giant and t.giant_seen_at is null))), '[]'::jsonb);
  if few then
    return jsonb_build_object('ok', true, 'today', today, 'week', this_week, 'small', true, 'open', waiting);
  end if;
  return jsonb_build_object('ok', true, 'today', today, 'week', this_week, 'usual', k.usual, 'goal', k.goal, 'skaters', k.skaters, 'points', k.points,
    'won', k.won_at is not null, 'giant', k.giant_at is not null,
    'mine', jsonb_build_object('xp', least(150, coalesce((select sum((e.v ->> 'xp')::integer) from jsonb_array_elements(public.progress_state(me, items) -> 'days') e(v) where (e.v ->> 'day')::date between mine_from and this_week + 6), 0)),
      'skated', went),
    'wins', coalesce((select jsonb_agg(jsonb_build_object('week', x.week, 'giant', x.giant_at is not null) order by x.week desc)
      from (select c.week, c.giant_at from public.club_weeks c where c.club_id = p_club and c.won_at is not null order by c.week desc limit 60) x), '[]'::jsonb),
    'open', waiting,
    -- Last week's near miss (70 percent or more), once, for those who skated in it, and only when it can't be won any more.
    'missed', case when last.done and last.won_at is null and last.points * 10 >= last.goal * 7 and coalesce((select p.miss_seen < last.week from public.profiles p where p.id = me), true)
        and exists (select 1 from unnest(items) i where i.kind = 'session' and i.eligible and i.day between greatest(last.week, joined) and last.week + 6)
      then jsonb_build_object('week', last.week, 'skaters', last.skaters, 'usual', last.usual, 'percent', floor(100.0 * last.points / last.goal)::integer) end);
end;
$$;

revoke execute on function public.work_club_weeks(bigint) from public, anon, authenticated;
revoke execute on function public.club_challenge(bigint) from public, anon;
grant execute on function public.club_challenge(bigint) to authenticated;
