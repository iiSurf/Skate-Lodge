-- "Run the club" (the owner, 2026-12-30, "Build it"; design/run-the-club.jpg): the board's list says which practice requests add up, so those can
-- be answered with one tap. Run after 0102, before the new page. Safe while the old page is live, and safe to run twice. It keeps nothing new.
-- The plan and "What could a stranger do with this?" are in LOG.md, 2026-12-30.

-- An adult's request the board needn't look into: they checked in at that rink from an hour before to the end of it, the rink had ice for all of it,
-- and nothing else is counted for that time (as decide_practice asks). The ice is what was read for that day, or what was kept with the request;
-- a rink whose times can't be kept says nothing once the day is over, and then the board looks. Someone under 18: always no, whatever the
-- reason, so the answer never depends on when they skated.
create or replace function public.practice_adds(t public.practice_times)
returns boolean language sql stable security definer set search_path = '' as $$
  select t.how = 'asked' and t.state = 'waiting' and not t.bare and public.is_adult(t.user_id) and t.ice = 'yes'
    and coalesce(t.seen_in between t.came - interval '1 hour' and t.went, false)
    and (coalesce((select j.ice = 'yes' and j.minutes >= t.asked from public.practice_judge(t.club_id, t.rink_id, t.came, t.went, true) j), false)
      or coalesce((select tstzmultirange(tstzrange(t.came, t.went)) <@ range_agg(tstzrange(public.la_at(t.day, (s ->> 'from')::time) - interval '30 minutes', public.la_at(t.day, (s ->> 'to')::time) + interval '15 minutes'))
        from jsonb_array_elements(coalesce(t.slots, '[]'::jsonb)) s), false))
    and not exists (select 1 from public.practice_times x where x.club_id = t.club_id and x.user_id = t.user_id and x.id <> t.id and x.state = 'yes'
      and case when x.bare then x.day = t.day else tstzrange(x.came, x.went) && tstzrange(t.came, t.went) end);
$$;

-- As in 0102, with what was asked for, whether they checked in at the rink that day (practice_line already tells the board), and whether it adds up.
create or replace function public.club_waiting(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'president', public.my_role(p_club) = 'admin',
    'hours', public.hours_waiting(p_club) - 'ok',
    'off', case when public.practice_on() then coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'from', o.from_day, 'to', o.to_day, 'username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = auth.uid(),
        'goal', case when q.practice is not null then public.practice_goal(q.practice, public.practice_days_off(p_club, o.user_id, q.starts, q.ends), q.starts, q.ends) end,
        'then', case when q.practice is not null then public.practice_goal(q.practice, public.practice_days_off(p_club, o.user_id, q.starts, q.ends) + (o.to_day - o.from_day + 1), q.starts, q.ends) end) order by o.made_at)
      from public.practice_off o join public.club_members m on m.club_id = o.club_id and m.user_id = o.user_id join public.profiles p on p.id = o.user_id and p.closed_at is null
        left join public.club_quarters q on q.club_id = o.club_id and o.from_day between q.starts and q.ends
      where o.club_id = p_club and o.state = 'waiting'), '[]'::jsonb) else '[]'::jsonb end,
    'times', case when public.practice_on() then coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'day', t.day, 'how', t.how, 'minutes', t.minutes, 'ice', t.ice,
        'asked', t.asked, 'seen', t.how = 'here' or t.seen_in is not null, 'adds', public.practice_adds(t), 'username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = auth.uid()) order by t.made_at)
      from public.practice_times t join public.club_members m on m.club_id = t.club_id and m.user_id = t.user_id join public.profiles p on p.id = t.user_id and p.closed_at is null
      where t.club_id = p_club and t.state = 'waiting'), '[]'::jsonb) else '[]'::jsonb end,
    'asks', case when public.my_role(p_club) = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'name', a.name, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'at', a.at) order by a.at, p.username)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(auth.uid(), a.user_id)), '[]'::jsonb) end);
end;
$$;

revoke execute on function public.practice_adds(public.practice_times) from public, anon, authenticated;
revoke execute on function public.club_waiting(bigint) from public, anon;
grant execute on function public.club_waiting(bigint) to authenticated;

notify pgrst, 'reload schema';
