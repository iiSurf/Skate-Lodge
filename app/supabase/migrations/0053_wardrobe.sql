-- The wardrobe (the owner, 2026-12-22; drawn in design/wardrobe-sets.jpg and design/friends-pond-chat.jpg, approved the
-- same day): ten sets of clothes for the 3-D skater, each unlocked by a level. A choice from ten, never anything typed.
-- The server checks the level when a set is put on. Seen by whoever already sees the skater's outfit. Run after 0052.

alter table public.profiles add column wearing text check (wearing in ('signature', 'six-minute', 'varsity', 'kiss-cry', 'home-ice', 'atelier', 'rink-layer', 'sakura', 'bow-down', 'archive'));

-- The level each set unlocks at (the same list is in public/js/skill/setlist.js; a test checks they match).
create function public.set_level(p_set text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_set
    when 'signature' then 2
    when 'six-minute' then 4
    when 'varsity' then 6
    when 'kiss-cry' then 8
    when 'home-ice' then 10
    when 'atelier' then 13
    when 'rink-layer' then 16
    when 'sakura' then 19
    when 'bow-down' then 22
    when 'archive' then 25
  end;
$$;

-- Puts a set on, or takes it off (null). What was earned stays on if a later change to the log lowers the level.
create function public.wear_set(p_set text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  need integer := public.set_level(p_set);
begin
  perform public.ready_or_stop();
  -- Not while start_fresh() is clearing: the old level could be read here and the set written after it.
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  if p_set is not null then
    if need is null then
      return jsonb_build_object('ok', false, 'why', 'That set isn''t in the wardrobe.');
    end if;
    if (public.progress_state(me, public.all_items(me)) ->> 'level')::integer < need then
      return jsonb_build_object('ok', false, 'why', 'That set unlocks at level ' || need || '.');
    end if;
  end if;
  update public.profiles set wearing = p_set where id = me;
  return jsonb_build_object('ok', true, 'wearing', p_set);
end;
$$;

-- ---------- the set goes wherever the outfit goes ----------

create or replace function public.my_outfit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select jsonb_build_object('outfit', p.outfit, 'name', p.skater_name, 'wearing', p.wearing) from public.profiles p where p.id = auth.uid());
end;
$$;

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
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

create or replace function public.my_friends()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'title', p.title, 'since', f.since,
        'outfit', p.outfit, 'wearing', p.wearing, 'on', public.online_step(p.id)) order by p.username)
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      where (f.a = me or f.b = me) and p.closed_at is null), '[]'::jsonb),
    'asked_me', coalesce((
      -- The latest 100 (sweep 18).
      select jsonb_agg(jsonb_build_object('username', x.username, 'colour', x.avatar_colour, 'title', x.title) order by x.at desc)
      from (select p.username, p.avatar_colour, p.title, r.at
            from public.friend_requests r join public.profiles p on p.id = r.from_id
            where r.to_id = me and p.closed_at is null order by r.at desc limit 100) x), '[]'::jsonb),
    -- The asker's own records, the same for every name (second look, 2026-12-05).
    'i_asked', coalesce((
      select jsonb_agg(jsonb_build_object('username', k.username) order by k.at desc, k.username)
      from public.friend_asks k
      where k.from_id = me and not exists (
        select 1 from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
        where (f.a = me or f.b = me) and p.closed_at is null and p.username = k.username)), '[]'::jsonb),
    -- Whether friends see when you're on; null while it's switched off for everyone.
    'show_online', case when coalesce((select k.enabled from public.kill_switches k where k.name = 'online'), false)
      then (select coalesce(p.show_online, p.age_band = '18+') from public.profiles p where p.id = me) end,
    'who_may_ask', (select p.who_may_ask from public.profiles p where p.id = me),
    'adult', (select p.age_band = '18+' from public.profiles p where p.id = me));
end;
$$;

create or replace function public.friend_card(p_username text)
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
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  if other is null or other = me or not public.are_friends(me, other) or public.is_blocked_between(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.profiles where id = other;
  if p.closed_at is not null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'username', p.username, 'colour', p.avatar_colour, 'skater_name', p.skater_name, 'outfit', p.outfit, 'wearing', p.wearing,
    'on', public.online_step(other),
    'level', case when public.safety_try('card', 60) then (public.progress_state(other, public.all_items(other)) ->> 'level')::integer end,
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

create or replace function public.visit_pond(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
  p record;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  if other is null or other = me or not public.are_friends(me, other) or public.is_blocked_between(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.profiles where id = other;
  if p.closed_at is not null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'username', p.username, 'skater_name', p.skater_name, 'outfit', p.outfit, 'wearing', p.wearing,
    'stickers', coalesce((select jsonb_agg(x.sticker order by x.at desc) from (
      select s.sticker, s.at from public.pond_stickers s join public.profiles f on f.id = s.from_id and f.closed_at is null
      where s.pond = other order by s.at desc limit 12) x), '[]'::jsonb),
    'mine_today', (select s.sticker from public.pond_stickers s where s.pond = other and s.from_id = me
      and s.day = (now() at time zone 'America/Los_Angeles')::date));
end;
$$;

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
  update public.profiles set wearing = null where id = uid; -- the level it was earned with is gone
  delete from public.skater_names_past where user_id = uid and not taken_down;
  -- What a level or badge had unlocked, the outfit, and the skater's name.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null, skater_name = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$$;

revoke execute on function public.set_level(text) from public, anon, authenticated;
revoke execute on function public.wear_set(text) from public, anon;
grant execute on function public.wear_set(text) to authenticated;
