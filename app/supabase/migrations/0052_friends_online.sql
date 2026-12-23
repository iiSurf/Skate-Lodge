-- Friends online, the friend card, and visiting a friend's pond (the owner, 2026-12-22; drawn in
-- design/friends-pond-chat.jpg, approved the same day; the plan and "What could a stranger do with this?" are in LOG.md).
-- Run after 0051.
--
-- Last on: one time per skater, never a history, seen only by friends and only in rough steps, never where. Adults are
-- shown from the start, once they've seen the note that says so; under 18 it starts off. A skater who isn't shown has no time kept at all.
-- The pond: a friend can visit and leave one of six stickers, one a day. No typing, no names shown to other visitors.

insert into public.kill_switches (name, enabled) values ('online', true) on conflict (name) do nothing;

-- ---------- last on ----------

alter table public.profiles add column show_online boolean, add column online_told_at timestamptz;

create table public.last_on (
  user_id uuid primary key references auth.users on delete cascade,
  at timestamptz not null default now()
);
alter table public.last_on enable row level security;
revoke all on public.last_on from public, anon, authenticated;

-- When someone was last on, in rough steps, or null when they aren't shown. For server functions only. Past "now" it
-- counts from the start of that clock hour, so watching for the moment a step changes tells the hour and no more (the
-- separate review, 2026-12-22).
create function public.online_step(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not coalesce((select k.enabled from public.kill_switches k where k.name = 'online'), false) then null
    when l.at > now() - interval '6 minutes' then jsonb_build_object('step', 'now')
    when l.hr > now() - interval '1 hour' then jsonb_build_object('step', 'hour')
    when l.hr > now() - interval '1 day' then jsonb_build_object('step', 'hours', 'n', floor(extract(epoch from now() - l.hr) / 3600))
    when l.hr > now() - interval '7 days' then jsonb_build_object('step', 'days', 'n', floor(extract(epoch from now() - l.hr) / 86400))
    else jsonb_build_object('step', 'week') end
  from (select o.user_id, o.at, date_trunc('hour', o.at) as hr from public.last_on o) l join public.profiles p on p.id = l.user_id
  where l.user_id = p_uid and p.closed_at is null and coalesce(p.show_online, p.age_band = '18+');
$$;

-- The app is open: called by each page now and then. Written at most once a minute. "tell": say once that friends see this.
create function public.i_am_on()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  p record;
begin
  perform public.ready_or_stop();
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'online'), false) then
    return jsonb_build_object('on', false);
  end if;
  -- Held until this is done, so a tap on "Hide me" at the same moment always has the last word (the separate review).
  select show_online, online_told_at, age_band into p from public.profiles where id = me for update;
  if not coalesce(p.show_online, p.age_band = '18+') then
    delete from public.last_on where user_id = me;
    return jsonb_build_object('on', true, 'shown', false, 'tell', false);
  end if;
  -- Nothing is kept until they've been shown the note that friends see this (online_told), or used the switch.
  if p.show_online is null and p.online_told_at is null then
    return jsonb_build_object('on', true, 'shown', true, 'tell', true);
  end if;
  insert into public.last_on as l (user_id) values (me)
    on conflict (user_id) do update set at = now() where l.at < now() - interval '1 minute';
  return jsonb_build_object('on', true, 'shown', true, 'tell', false);
end;
$$;

-- The skater has read that friends see when they're on.
create function public.online_told()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  update public.profiles set online_told_at = now() where id = auth.uid() and online_told_at is null;
  return jsonb_build_object('ok', true);
end;
$$;

-- The switch. Off forgets the time kept.
create function public.set_show_online(p_show boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  update public.profiles set show_online = coalesce(p_show, false), online_told_at = coalesce(online_told_at, now()) where id = auth.uid();
  if coalesce(p_show, false) then
    insert into public.last_on (user_id) values (auth.uid()) on conflict (user_id) do update set at = now();
  else
    delete from public.last_on where user_id = auth.uid();
  end if;
  return jsonb_build_object('ok', true, 'shown', coalesce(p_show, false));
end;
$$;

-- ---------- the pond's stickers ----------

create table public.pond_stickers (
  pond uuid not null references auth.users on delete cascade,
  from_id uuid not null references auth.users on delete cascade,
  day date not null,
  sticker text not null check (sticker in ('star', 'snow', 'skate', 'heart', 'pine', 'fire')),
  at timestamptz not null default now(),
  primary key (pond, from_id, day),
  check (pond <> from_id)
);
create index pond_stickers_from on public.pond_stickers (from_id);
alter table public.pond_stickers enable row level security;
revoke all on public.pond_stickers from public, anon, authenticated;

-- When a friendship ends (removed, or blocked), so do the stickers between the two.
create function public.on_friends_end()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.pond_stickers s where (s.pond = old.a and s.from_id = old.b) or (s.pond = old.b and s.from_id = old.a);
  return old;
end;
$$;

create trigger on_friends_end after delete on public.friends for each row execute function public.on_friends_end();

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker'));

-- A friend's card: who they are and when they were last on. Working out a level reads their whole record, so 60 a day.
create function public.friend_card(p_username text)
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
  return jsonb_build_object('ok', true, 'username', p.username, 'colour', p.avatar_colour, 'skater_name', p.skater_name, 'outfit', p.outfit,
    'on', public.online_step(other),
    'level', case when public.safety_try('card', 60) then (public.progress_state(other, public.all_items(other)) ->> 'level')::integer end,
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

-- A friend's pond, with the stickers on it. Never who left them: that would show a friend's other friends.
create function public.visit_pond(p_username text)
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
  return jsonb_build_object('ok', true, 'username', p.username, 'skater_name', p.skater_name, 'outfit', p.outfit,
    'stickers', coalesce((select jsonb_agg(x.sticker order by x.at desc) from (
      select s.sticker, s.at from public.pond_stickers s join public.profiles f on f.id = s.from_id and f.closed_at is null
      where s.pond = other order by s.at desc limit 12) x), '[]'::jsonb),
    'mine_today', (select s.sticker from public.pond_stickers s where s.pond = other and s.from_id = me
      and s.day = (now() at time zone 'America/Los_Angeles')::date));
end;
$$;

-- One sticker a day on each friend's pond; another the same day takes its place.
create function public.leave_sticker(p_username text, p_sticker text)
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
  if p_sticker is null or p_sticker not in ('star', 'snow', 'skate', 'heart', 'pine', 'fire') then
    return jsonb_build_object('ok', false);
  end if;
  other := public.account_of(p_username);
  if other is null or other = me or not public.are_friends(me, other) or public.is_blocked_between(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.profiles where id = other;
  if p.closed_at is not null then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('sticker', 60) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Still friends, and held so until the sticker is down: a friendship ending at the same moment then clears it too.
  perform 1 from public.friends f where f.a = least(me, other) and f.b = greatest(me, other) for key share;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.pond_stickers (pond, from_id, day, sticker) values (other, me, (now() at time zone 'America/Los_Angeles')::date, p_sticker)
    on conflict (pond, from_id, day) do update set sticker = excluded.sticker, at = now();
  return jsonb_build_object('ok', true, 'sticker', p_sticker);
end;
$$;

-- Your own pond: the newest stickers and who left them, by the day. Never the time: that would say when a friend was on,
-- even one who isn't shown (the separate review, 2026-12-22).
create function public.my_pond()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object('stickers', coalesce((select jsonb_agg(jsonb_build_object('sticker', x.sticker, 'from', x.username, 'day', x.day) order by x.at desc) from (
    select s.sticker, s.at, s.day, p.username from public.pond_stickers s join public.profiles p on p.id = s.from_id and p.closed_at is null
    where s.pond = auth.uid() and public.are_friends(auth.uid(), s.from_id) order by s.at desc limit 12) x), '[]'::jsonb));
end;
$$;

-- Sweep the pond: every sticker off your own.
create function public.sweep_pond()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.pond_stickers where pond = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Stickers come off the ice after 60 days, once a day.
create function public.forget_old_stickers()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.pond_stickers s where s.at < now() - interval '60 days';
$$;

-- What is kept about you here, for "Download everything".
create function public.my_online_kept()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'last_on', (select l.at from public.last_on l where l.user_id = auth.uid()),
    'stickers_on_your_pond', coalesce((select jsonb_agg(jsonb_build_object('sticker', s.sticker, 'from', p.username, 'day', s.day) order by s.at)
      from public.pond_stickers s join public.profiles p on p.id = s.from_id where s.pond = auth.uid()), '[]'::jsonb),
    'stickers_you_left', coalesce((select jsonb_agg(jsonb_build_object('sticker', s.sticker, 'on', p.username, 'at', s.at) order by s.at)
      from public.pond_stickers s join public.profiles p on p.id = s.pond where s.from_id = auth.uid()), '[]'::jsonb));
end;
$$;

-- ---------- the friends list and starting fresh ----------

-- Friends now come with their skater's outfit and when they were last on.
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
        'outfit', p.outfit, 'on', public.online_step(p.id)) order by p.username)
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
  delete from public.skater_names_past where user_id = uid and not taken_down;
  -- What a level or badge had unlocked, the outfit, and the skater's name.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null, skater_name = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.online_step(uuid), public.on_friends_end(), public.forget_old_stickers() from public, anon, authenticated;
revoke execute on function public.i_am_on(), public.online_told(), public.set_show_online(boolean), public.friend_card(text), public.visit_pond(text), public.leave_sticker(text, text), public.my_pond(), public.sweep_pond(), public.my_online_kept() from public, anon;
grant execute on function public.i_am_on() to authenticated;
grant execute on function public.online_told() to authenticated;
grant execute on function public.set_show_online(boolean) to authenticated;
grant execute on function public.friend_card(text) to authenticated;
grant execute on function public.visit_pond(text) to authenticated;
grant execute on function public.leave_sticker(text, text) to authenticated;
grant execute on function public.my_pond() to authenticated;
grant execute on function public.sweep_pond() to authenticated;
grant execute on function public.my_online_kept() to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-stickers', '23 10 * * *', 'select public.forget_old_stickers()')$cron$;
    exception when others then
      raise warning 'Clearing stickers after 60 days could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
