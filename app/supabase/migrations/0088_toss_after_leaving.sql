-- A stuffed animal won in two clubs, after leaving one (the overnight bug hunt, 2026-12-26). Run after 0087. Safe while the old pages are
-- live, and safe to run twice. An animal is kept once a week, under the club that was counted first. A skater who left that club before
-- picking it up was never shown the toss, though their other club won the same week and its page said the animal was theirs. It was in
-- their Wardrobe all along. The only change is in "waiting".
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
    where t.user_id = me and (t.picked_at is null or (t.giant and t.giant_seen_at is null))
      -- Kept for another club that won the same week, and they've left that one: it's tossed here, or it never would be.
      and (t.club_id = p_club or (c.won_at is not null and joined <= t.week + 6
        and not exists (select 1 from public.club_members g where g.user_id = me and g.club_id = t.club_id)))), '[]'::jsonb);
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
revoke execute on function public.club_challenge(bigint) from public, anon;
grant execute on function public.club_challenge(bigint) to authenticated;
