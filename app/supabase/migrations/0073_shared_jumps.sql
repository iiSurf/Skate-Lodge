-- Two things the new look shows (design/new-look-more-gear.jpg and new-look-more-jump.jpg, the owner's yes 2026-12-24).
-- Run after 0072.
--
-- 1. The Coach page: each student as their own skater, with the last 7 days beside their name.
--    What could a stranger do with this? Nothing: it answers only for students linked to the coach who asks, as before. The
--    counts follow the student's own switches (sessions, landed counts), start at yesterday as coach_view does, and never
--    say a rink, a time or a day.
-- 2. "Landed in Jump Lab" on a friend's page: which jumps they've landed on film.
--    What could a stranger do with this? Nothing: it is off until the skater turns it on, only accepted friends see it (a
--    clubmate who isn't a friend doesn't), and it is a list of jump names. No video, skeleton, date, rink or number is in
--    it, and turning it off takes it away at once.

alter table public.profiles add column if not exists jumps_shown boolean not null default false;

create or replace function public.my_students()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
      'since', l.since, 'club', (select c.name from public.clubs c where c.id = l.club_id),
      'week', jsonb_build_object(
        'sessions', case when sh.sessions then (select count(*) from public.practice_sessions s
          where s.user_id = l.student and s.date < today and s.date >= today - 7 and not s.before_account) end,
        'landed', case when sh.landed then w.landed end,
        'tries', case when sh.landed then w.tries end)) order by p.username)
    from public.coach_links l join public.profiles p on p.id = l.student
    left join public.coach_shares sh on sh.student = l.student and sh.coach = l.coach
    left join lateral (select coalesce(sum(e.landed), 0)::integer as landed,
        coalesce(sum(coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0)), 0)::integer as tries
      from public.practice_sessions s join public.practice_entries e on e.user_id = s.user_id and e.session_id = s.id
      where sh.landed and s.user_id = l.student and s.date < today and s.date >= today - 7 and not s.before_account) w on true
    where l.coach = auth.uid() and public.linked_coach(auth.uid(), l.student)), '[]'::jsonb);
end;
$$;

-- ---------- landed jumps, for friends ----------

create or replace function public.landed_jumps(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(distinct r.jump), '[]'::jsonb) from public.jump_results r
  where r.user_id = p_uid and r.outcome = 'landed' and r.jump <> 'other';
$$;
revoke all on function public.landed_jumps(uuid) from public, anon, authenticated;

-- p_on null only asks. The answer is what's kept now.
create or replace function public.show_jumps(p_on boolean default null)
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
  if p_on is not null then
    update public.profiles set jumps_shown = p_on where id = me and jumps_shown is distinct from p_on;
  end if;
  return jsonb_build_object('ok', true, 'on', (select p.jumps_shown from public.profiles p where p.id = me));
end;
$$;
revoke all on function public.show_jumps(boolean) from public, anon;
grant execute on function public.show_jumps(boolean) to authenticated;

create or replace function public.friend_profile(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
  p record;
  st jsonb;
  clubmates boolean;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  if other is null or other = me or public.is_blocked_between(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  clubmates := exists (select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id
                       join public.clubs c on c.id = a.club_id and c.status = 'approved'
                       where a.user_id = me and b.user_id = other);
  if not public.are_friends(me, other) and not clubmates then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.profiles where id = other;
  if p.closed_at is not null then
    return jsonb_build_object('ok', false);
  end if;
  -- Each look works through the friend's whole record, so 25 a day (sweep 18).
  if not public.safety_try('look', 25) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  st := public.look_state(other);
  return jsonb_build_object('ok', true,
    -- Friends only, not clubmates (the owner, 2026-12-22: "Friends too").
    'skater_name', case when public.are_friends(me, other) then p.skater_name end,
    'username', p.username, 'colour', p.avatar_colour, 'title', p.title,
    'picture', p.picture, 'ring', p.ring_colour, 'charm', p.charm, 'outfit', p.outfit, 'wearing', p.wearing,
    'level', st -> 'level', 'badge_count', jsonb_array_length(st -> 'badges'),
    'badges', coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements_text(st -> 'badges') x limit 4) y), '[]'::jsonb),
    'stamps', (select count(*) from public.rink_stamps s where s.user_id = other),
    -- Friends only, and only once the skater turned it on (0073).
    'jumps', case when p.jumps_shown and public.are_friends(me, other) then public.landed_jumps(other) end,
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;
