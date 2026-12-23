-- The third sweep's database fixes, in one paste (2026-12-23; SWEEP.md has the list, and each part
-- below names its number there). Run after 0058. Safe while the old pages are live: no function changes its name, its inputs or who may
-- call it. Every function here is the newest version of itself with only the named change. If 0058 is missing, or this ran already, it
-- stops at the first line and nothing changes.
--
-- The order locks are taken in, everywhere, so that two people at the same moment wait for each other and never block each other:
--   schedule changes, shops suggested, reported:  the skater ('limits:'), then the rink (hold_rink), then rows.
--   picks and homework:                           the skater ('limits:'), then rows.
--   friends and blocks:                           the skater's own daily count, then the pair (hold_pair), then friends, then chats.
--   clubs and channels (as in 0054 to 0058):      the club, then members, then chats by number.

do $$
begin
  if to_regprocedure('public.start_club(text)') is null or to_regprocedure('public.push_due_clubs()') is null then
    raise exception 'Run 0058_start_a_club.sql first. Nothing was changed.';
  end if;
  if to_regprocedure('public.hold_rink(text)') is not null then
    raise exception 'This update is already in. Nothing was changed.';
  end if;
  -- Every table changed below, held now and until the paste is done, in the order a message, a block, or a goodbye to a club takes
  -- them. Whoever is part way through finishes first, and whoever comes next waits a moment, so neither side cancels the other.
  lock table public.messages, public.safety_tries in access exclusive mode;
  lock table public.blocks, public.clubs, public.club_members in share row exclusive mode;
  lock table public.chats, public.message_alerts in share mode;
end;
$$;

-- ---------- indexes for chats (C7) and the tidying (D19) ----------

-- The same condition as the nightly tidy (tidy_messages), photos included.
drop index public.messages_gone;
create index messages_gone on public.messages (gone_at) where gone_at is not null and (body is not null or fwd is not null or photo);
create index messages_replies on public.messages (chat_id, seq desc) where parent is not null;
create index chats_club on public.chats (club_id) where club_id is not null;
create index message_alerts_chat on public.message_alerts (chat_id);

-- ---------- a club's code that is full (A1) ----------

-- Someone whose account this code opened has a place kept, so the code still opens the club's page for them, as use_club_link does.
create or replace function public.see_club_link(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  l record;
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select k.*, c.name, c.logo_at, public.club_sign(c.id) as sign into l from public.club_links k join public.clubs c on c.id = k.club_id and c.status = 'approved'
    where k.code = upper(trim(coalesce(p_code, ''))) and k.expires_at > now()
      and (k.used < k.most or exists (select 1 from public.club_code_accounts h where h.user_id = auth.uid() and h.code = k.code));
  if not found then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  -- The same answers as use_club_link, so the two together never say who is blocked, was told no, or was removed.
  if public.my_role(l.club_id) is null and not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
      where m.club_id = l.club_id and m.role = 'admin' and not public.is_blocked_between(auth.uid(), m.user_id)) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'sign', l.sign, 'logo', l.logo_at,
    'ask', l.ask or exists (select 1 from public.club_asks a where a.club_id = l.club_id and a.user_id = auth.uid()), 'in', public.my_role(l.club_id) is not null,
    'checked', public.club_checked(l.club_id), 'wait', public.my_role(l.club_id) is null and not public.is_adult(auth.uid()) and not public.club_open_young(l.club_id),
    'waiting', exists (select 1 from public.club_waits w where w.club_id = l.club_id and w.user_id = auth.uid()));
end;
$$;

-- ---------- the weekly goal (B1) ----------

-- The newest choice is the one that counts: a lower goal set for next week goes when a higher one is chosen now.
create or replace function public.set_weekly_goal(p_goal integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  starts date;
  now_goal integer;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if p_goal is null or p_goal < 1 or p_goal > 7 then
    return jsonb_build_object('ok', false, 'why', 'Choose 1 to 7 sessions a week.');
  end if;
  now_goal := coalesce((select g.goal from public.weekly_goals g where g.user_id = uid and g.from_week <= this_week
                        order by g.from_week desc limit 1), 3);
  starts := case when p_goal < now_goal -- (second look, 2026-12-05)
                   or exists (select 1 from public.practice_sessions s where s.user_id = uid and s.date >= this_week and s.date < this_week + 7)
                   or exists (select 1 from public.office_logs o where o.user_id = uid and o.day >= this_week and o.day < this_week + 7)
                 then this_week + 7 else this_week end;
  delete from public.weekly_goals g where g.user_id = uid and g.from_week > starts;
  insert into public.weekly_goals (user_id, from_week, goal) values (uid, starts, p_goal)
    on conflict (user_id, from_week) do update set goal = excluded.goal;
  return jsonb_build_object('ok', true, 'from_week', starts, 'goal', p_goal);
end;
$$;

-- ---------- alerts sent in one order (B17) ----------

-- By skater, as push_due and push_due_messages already do, so two of them at once never hold what the other needs.
create or replace function public.push_due_sharpen()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  who uuid[];
  mins integer[];
  out jsonb;
begin
  with due as (
    select a.id from public.sharpen_alerts a where a.pushed_at is null order by a.id limit 100 for update skip locked
  ), marked as (
    update public.sharpen_alerts a set pushed_at = now() from due where a.id = due.id
    returning a.user_id, a.at, a.minutes
  ), fresh as (
    select m.user_id, max(m.minutes) as minutes from marked m where m.at > now() - interval '1 day' group by m.user_id
  )
  select coalesce(array_agg(f.user_id order by f.user_id), '{}'), coalesce(array_agg(f.minutes order by f.user_id), '{}') into who, mins from fresh f;
  if not public.push_on() or cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  delete from public.push_sends where day < today - 1;
  with counted as (
    insert into public.push_sends as s (user_id, day, n)
    select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set n = least(s.n + 1, 1000)
    returning s.user_id, s.n
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'minutes', w.minutes)), '[]'::jsonb) into out
  from counted c
  join unnest(who, mins) as w(user_id, minutes) on w.user_id = c.user_id
  join public.push_phones p on p.user_id = c.user_id
  join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.n <= 10;
  return out;
end;
$$;

-- ---------- a clip that never arrived gives its try back (B21) ----------

-- Five a day that arrive, as before. A send that fails or is cleared doesn't count toward them, but starts stop at 8 a day
-- ('clipstart'), so failing on purpose can't fill the storage (a link to send a file
-- lasts hours longer than the send it was for).
alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode', 'clipstart'));

create or replace function public.clip_start(p_coach text, p_kind text, p_bytes integer, p_seconds numeric, p_fps numeric, p_facts jsonb, p_points jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c uuid := public.account_of(p_coach);
  f jsonb := coalesce(p_facts, '{}'::jsonb);
  v_id uuid;
  v_level integer;
  v_points jsonb := public.clean_points(p_points);
begin
  perform public.ready_or_stop();
  if c is null or c = me or not public.clip_pair(c, me) then
    return jsonb_build_object('ok', false, 'why', 'coach');
  end if;
  if coalesce(p_kind, '') not in ('video', 'skeleton') then
    return jsonb_build_object('ok', false, 'why', 'kind');
  end if;
  if p_kind = 'video' and (p_bytes is null or p_bytes not between 1 and 52428800) then
    return jsonb_build_object('ok', false, 'why', 'size');
  end if;
  if p_kind = 'video' and (p_seconds is null or round(p_seconds, 2) <= 0 or p_seconds > 20.5) then
    return jsonb_build_object('ok', false, 'why', 'length');
  end if;
  if p_kind = 'video' and (p_fps is null or p_fps < 55 or p_fps > 240) then
    return jsonb_build_object('ok', false, 'why', 'fps');
  end if;
  if p_points is not null and v_points is null then
    return jsonb_build_object('ok', false, 'why', 'points');
  end if;
  -- A skeleton-only send is a jump: at least 10 frames with a body found, never an empty "clip" to hang replies on.
  if p_kind = 'skeleton' and (v_points is null
      or (select count(*) from jsonb_array_elements(v_points -> 'frames') x(fr) where (case when jsonb_typeof(x.fr) = 'array' then jsonb_array_length(x.fr) else 0 end) > 0) < 10) then
    return jsonb_build_object('ok', false, 'why', 'points');
  end if;
  if coalesce(f ->> 'jump', '') not in ('waltz', 'toe-loop', 'salchow', 'loop', 'flip', 'lutz', 'axel', 'other')
     or coalesce(f ->> 'level', '') !~ '^[1-4]$'
     or (f ? 'outcome' and f ->> 'outcome' is not null and f ->> 'outcome' not in ('landed', 'two-footed', 'stepped-out', 'under-rotated', 'popped', 'fell'))
     or (f ->> 'turns_low' is not null and (f ->> 'turns_low') !~ '^[0-9](\.[0-9]+)?$')
     or (f ->> 'turns_high' is not null and (f ->> 'turns_high') !~ '^[0-9](\.[0-9]+)?$')
     or (f ->> 'body_pct' is not null and (f ->> 'body_pct') !~ '^[0-9]{1,3}$')
     or (f ->> 'jump_ref' is not null and char_length(f ->> 'jump_ref') > 80) then
    return jsonb_build_object('ok', false, 'why', 'facts');
  end if;
  v_level := case when f ->> 'jump' = 'waltz' then 1 else (f ->> 'level')::integer end;
  if (select count(*) from public.coach_clips k where k.student = me) >= 20 then
    return jsonb_build_object('ok', false, 'why', 'kept');
  end if;
  if not public.safety_try('clip', 5) then
    -- A refusal isn't a send, so it leaves nothing behind that a try given back would have to undo first.
    update public.safety_tries t set n = 5 where t.user_id = me and t.kind = 'clip' and t.day = public.la_today() and t.n > 5;
    return jsonb_build_object('ok', false, 'why', 'today');
  end if;
  if not public.safety_try('clipstart', 8) then
    return jsonb_build_object('ok', false, 'why', 'today');
  end if;
  insert into public.coach_clips (student, coach, kind, status, bytes, seconds, fps, jump_ref, jump, level, outcome,
      turns_low, turns_high, clear, rough, body_pct, points)
    values (me, c, p_kind, case when p_kind = 'skeleton' then 'ready' else 'uploading' end,
      case when p_kind = 'video' then p_bytes end, case when p_kind = 'video' then p_seconds end,
      case when p_fps between 1 and 240 then round(p_fps, 2) end,
      f ->> 'jump_ref', f ->> 'jump', v_level, f ->> 'outcome',
      case when f ->> 'turns_low' is not null then least(9, (f ->> 'turns_low')::numeric) end,
      case when f ->> 'turns_high' is not null then least(9, (f ->> 'turns_high')::numeric) end,
      case when jsonb_typeof(f -> 'clear') = 'boolean' then (f ->> 'clear')::boolean end,
      case when jsonb_typeof(f -> 'rough') = 'boolean' then (f ->> 'rough')::boolean end,
      case when f ->> 'body_pct' is not null then least(100, (f ->> 'body_pct')::integer) end, v_points)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'path', case when p_kind = 'video' then public.clip_path(me, v_id) end);
end;
$$;

create or replace function public.on_clip_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.kind = 'video' then
    insert into public.coach_clip_trash (path, keep_until)
      values (public.clip_path(old.student, old.id), greatest(now(), old.sent_at + interval '3 hours'))
    on conflict (path) do update set keep_until = greatest(public.coach_clip_trash.keep_until, excluded.keep_until);
  end if;
  if old.status = 'uploading' then
    update public.safety_tries t set n = greatest(t.n - 1, 0) where t.user_id = old.student and t.kind = 'clip'
      and t.day = (old.sent_at at time zone 'America/Los_Angeles')::date;
  end if;
  return old;
end;
$$;

-- ---------- chats that stay quick as they grow (C7) ----------

-- Channels deleted or left: each writer is asked about once, at the first message of theirs that still has something in it. A block
-- or leaving only ever hides what came after it, so if that one can't be seen, none of theirs can.
create or replace function public.my_chats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  grown boolean;
  hide uuid[];
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"on": false}'::jsonb;
  end if;
  select p.age_band = '18+' into grown from public.profiles p where p.id = me;
  hide := public.hidden_from(me);
  return jsonb_build_object('on', true, 'photos', public.photos_on(), 'me', (select p.username from public.profiles p where p.id = me),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'admin', m.role = 'admin', 'can_lock', k.checked_at is not null and (m.role = 'admin' or m.can_lock),
        'open_small', k.open_small,
        'channels', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'main', c.main, 'locked', c.locked,
            'can_write', public.channel_big_enough(c.id), 'new', public.new_in_chat(me, c.id, coalesce(q.since, m.since), hide)) order by c.locked, c.main desc, c.name, c.id)
          from public.chats c left join public.chat_people q on q.chat_id = c.id and q.user_id = me
          where c.club_id = k.id and c.ended_at is null and (not c.locked or q.user_id is not null)), '[]'::jsonb)) order by k.name)
      from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved'
      where m.user_id = me), '[]'::jsonb),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'on', public.online_step(p.id), 'chat', c.id, 'can_write', (p.age_band = '18+') = grown, 'last', l.at,
        'new', case when c.id is null then 0 else public.new_in_chat(me, c.id, '-infinity', hide) end) order by l.at desc nulls last, p.username)
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      left join public.chats c on c.a = f.a and c.b = f.b
      left join lateral (select x.at from public.messages x where x.chat_id = c.id and x.gone_at is null order by x.seq desc limit 1) l on true
      where (f.a = me or f.b = me) and p.id <> all (hide)), '[]'::jsonb),
    -- Chats that closed with words from the other person in them: nobody can read them, but they can still be reported.
    'closed', coalesce((select jsonb_agg(p.username order by p.username) from public.chats c
      join public.profiles p on p.id = case when c.a = me then c.b else c.a end
      where (c.a = me or c.b = me) and (c.ended_at is not null or p.id = any (hide))
        and exists (select 1 from public.messages x where x.chat_id = c.id and x.sender = p.id and (x.body is not null or x.fwd is not null))), '[]'::jsonb),
    -- The same for channels deleted or left in the last 14 days: who wrote what this skater could see there.
    'closed_channels', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'club', z.club, 'who', z.who) order by z.club, z.name) from (
      select c.id, c.name, k.name as club, (select jsonb_agg(p.username order by p.username) from (select x.sender, min(x.at) as at from public.messages x
          where x.chat_id = c.id and not x.official and x.sender <> me and (x.body is not null or x.fwd is not null or x.photo) group by x.sender) w
          join public.profiles p on p.id = w.sender
          where exists (select 1 from public.messages x where x.sender = w.sender and x.at = w.at and x.chat_id = c.id and not x.official and public.could_see(me, x))) as who
        from public.chat_reads h join public.chats c on c.id = h.chat_id join public.clubs k on k.id = c.club_id
        where h.user_id = me and (c.ended_at is not null or h.left_at is not null) and least(c.ended_at, h.left_at) > now() - interval '14 days' offset 0) z -- offset 0: who is worked out once
      where z.who is not null), '[]'::jsonb));
end;
$$;

-- One question for a chat and one for a thread, so each can use its own index. The same answers. A locked channel that stopped because
-- the club's Checked mark was taken away says so ('unchecked'), not that it needs four people (D20).
create or replace function public.read_chat(p_chat bigint, p_thread uuid default null, p_before bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  hide uuid[];
  c record;
  ids uuid[];
  top bigint;
  boss boolean;
  chief boolean;
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"ok": false, "why": "off"}'::jsonb;
  end if;
  if p_chat is null or not public.can_read_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  hide := public.hidden_from(me);
  select * into c from public.chats x where x.id = p_chat;
  boss := public.runs_channel(me, p_chat);
  chief := c.club_id is not null and coalesce(public.my_role(c.club_id) = 'admin', false);
  if p_thread is not null and not exists (select 1 from public.messages m where m.id = p_thread and m.chat_id = p_chat and m.parent is null
      and (boss or m.official or m.sender is null or m.sender <> all (hide))) then
    return jsonb_build_object('ok', false);
  end if;
  -- Someone hidden is left out with nothing in their place, so a block doesn't show. Whoever looks after the
  -- channel gets an empty place instead, or blocking them would be a way to write what they can't delete. A deleted message keeps its place while
  -- it has replies, and for 14 days for everyone but its writer, who may want to report it.
  if p_thread is null then
    select array_agg(y.id) into ids from (select m.id from public.messages m
      where m.chat_id = p_chat and m.parent is null and (p_before is null or m.seq < p_before)
        and (m.sender is null or m.official or m.sender <> all (hide) or (boss and m.gone_at is null))
        and (m.gone_at is null or ((m.body is not null or m.fwd is not null or m.photo) and m.sender <> me) or exists (select 1 from public.messages q where q.parent = m.id and q.gone_at is null and (q.official or q.sender <> all (hide))))
      order by m.seq desc limit 51) y;
    select coalesce(max(m.seq), 0) into top from public.messages m where m.chat_id = p_chat and m.parent is null and (m.sender is null or m.official or m.sender <> all (hide));
  else
    select array_agg(y.id) into ids from (select m.id from public.messages m
      where m.chat_id = p_chat and m.parent = p_thread and (p_before is null or m.seq < p_before)
        and (m.sender is null or m.official or m.sender <> all (hide) or (boss and m.gone_at is null))
        and (m.gone_at is null or ((m.body is not null or m.fwd is not null or m.photo) and m.sender <> me) or exists (select 1 from public.messages q where q.parent = m.id and q.gone_at is null and (q.official or q.sender <> all (hide))))
      order by m.seq desc limit 51) y;
    select coalesce(max(m.seq), 0) into top from public.messages m where m.chat_id = p_chat and m.parent = p_thread and (m.sender is null or m.official or m.sender <> all (hide));
  end if;
  return jsonb_build_object('ok', true, 'stamp', c.stamp, 'more', coalesce(cardinality(ids), 0) > 50,
    'chat', jsonb_build_object('id', c.id, 'name', c.name, 'main', c.main, 'locked', c.locked, 'can_write', public.can_write_chat(me, p_chat),
      'small', c.club_id is not null and not public.channel_big_enough(p_chat) and (not c.locked or public.club_checked(c.club_id)),
      'unchecked', c.locked and not public.club_checked(c.club_id),
      'club', (select k.name from public.clubs k where k.id = c.club_id), 'club_id', c.club_id,
      'sign', case when c.club_id is not null then (select jsonb_build_object('name', public.club_sign(k.id), 'logo', k.logo_at) from public.clubs k where k.id = c.club_id) end,
      'admin', boss, 'as_club', chief and not c.locked,
      'can_delete', c.club_id is not null and not c.main and (boss or coalesce(c.made_by = me, false)),
      'people', case when c.locked then (select count(*) from public.chat_people q where q.chat_id = p_chat and q.user_id <> all (hide)) end,
      'photos', c.club_id is not null and public.photos_on() and public.club_checked(c.club_id),
      'with', (select p.username from public.profiles p where p.id = case when c.a = me then c.b else c.a end and c.club_id is null)),
    'root', (select public.message_seen(me, m, hide) from public.messages m where m.id = p_thread),
    'last', top,
    'threads', case when p_thread is null and p_before is null then
      coalesce((select jsonb_agg(jsonb_build_object('id', t.root, 'n', t.n)) from (select * from public.new_in_threads(me, p_chat, hide) limit 5) t), '[]'::jsonb) else '[]'::jsonb end,
    'messages', coalesce((select jsonb_agg(public.message_seen(me, m, hide) order by m.seq) from public.messages m where m.id = any (ids[1:50])), '[]'::jsonb),
    -- The pictures of whoever is on the page.
    'people', coalesce((select jsonb_object_agg(p.username, jsonb_build_object('colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing))
      from public.profiles p where p.id <> all (hide) and p.id in (
        select m.sender from public.messages m where (m.id = any (ids[1:50]) or m.parent = any (ids[1:50]) or m.id = p_thread) and m.gone_at is null and not m.official)), '{}'::jsonb));
end;
$$;

create or replace function public.mark_chat_read(p_chat bigint, p_seq bigint, p_thread uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  top bigint;
begin
  perform public.ready_or_stop();
  if p_chat is null or p_seq is null or not public.can_read_chat(me, p_chat)
     or (p_thread is not null and not exists (select 1 from public.messages m where m.id = p_thread and m.chat_id = p_chat and m.parent is null)) then
    return jsonb_build_object('ok', false);
  end if;
  if p_thread is null then
    select least(p_seq, coalesce(max(m.seq), 0)) into top from public.messages m where m.chat_id = p_chat and m.parent is null;
    insert into public.chat_reads as r (chat_id, user_id, seq) values (p_chat, me, top)
      on conflict (chat_id, user_id) do update set seq = greatest(r.seq, excluded.seq);
  else
    select least(p_seq, coalesce(max(m.seq), 0)) into top from public.messages m where m.chat_id = p_chat and m.parent = p_thread;
    insert into public.thread_reads as r (root, user_id, seq) values (p_thread, me, top)
      on conflict (root, user_id) do update set seq = greatest(r.seq, excluded.seq);
  end if;
  if public.new_in_chat(me, p_chat, '-infinity', public.hidden_from(me)) = 0 then
    delete from public.message_alerts l where l.user_id = me and l.chat_id = p_chat;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- days in Pacific time in "Download everything" (D7) ----------

create or replace function public.my_skate_extras()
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
    -- When each pair was found due for sharpening, and when the phone was told.
    'sharpen_alerts', (select coalesce(jsonb_agg(jsonb_build_object('pair', a.pair_id, 'cut_at', a.cut_at, 'minutes', a.minutes, 'at', a.at, 'pushed_at', a.pushed_at) order by a.at), '[]'::jsonb)
      from public.sharpen_alerts a where a.user_id = me),
    -- Shops this skater suggested, or confirmed for someone else: the shop, never who. The exact time is given only
    -- for the skater's own action (suggesting, or confirming, which makes it live); what someone else did is a day
    -- only, so the times can't point at another skater at a quiet rink (the review of 2026-12-12).
    'shop_suggestions', (select coalesce(jsonb_agg(case when s.by_user = me then jsonb_build_object(
        'you', 'suggested', 'name', s.name, 'rink', s.rink_id, 'at_rink', s.at_rink, 'services', to_jsonb(s.services),
        'site', s.site, 'status', s.status, 'suggested_at', s.created_at, 'live_on', (s.live_at at time zone 'America/Los_Angeles')::date, 'ended_on', (s.ended_at at time zone 'America/Los_Angeles')::date)
      else jsonb_build_object(
        'you', 'confirmed', 'name', s.name, 'rink', s.rink_id, 'at_rink', s.at_rink, 'services', to_jsonb(s.services),
        'site', s.site, 'status', s.status, 'confirmed_at', s.live_at, 'ended_on', (s.ended_at at time zone 'America/Los_Angeles')::date) end
      order by s.created_at), '[]'::jsonb)
      from public.shop_suggestions s where s.by_user = me or s.confirmed_by = me),
    -- Schedule changes this skater suggested or confirmed (07-a): the change, never who else. As for shops, the exact
    -- time only for the skater's own action; someone else's is a day.
    'ice_changes', (select coalesce(jsonb_agg(case when c.by_user = me then jsonb_build_object(
        'you', 'suggested', 'action', c.action, 'rink', c.rink_id, 'kind', c.kind, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'),
        'end', to_char(c.end_time, 'HH24:MI'), 'status', c.status, 'suggested_at', c.created_at, 'live_on', (c.live_at at time zone 'America/Los_Angeles')::date, 'ended_on', (c.ended_at at time zone 'America/Los_Angeles')::date)
      else jsonb_build_object(
        'you', 'confirmed', 'action', c.action, 'rink', c.rink_id, 'kind', c.kind, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'),
        'end', to_char(c.end_time, 'HH24:MI'), 'status', c.status, 'confirmed_at', c.live_at, 'ended_on', (c.ended_at at time zone 'America/Los_Angeles')::date) end
      order by c.created_at), '[]'::jsonb)
      from public.session_changes c where c.by_user = me or c.confirmed_by = me),
    -- "This is wrong" (or turning down) on a schedule change.
    'ice_reports', (select coalesce(jsonb_agg(jsonb_build_object('action', c.action, 'rink', c.rink_id, 'day', c.day,
        'start', to_char(c.start_time, 'HH24:MI'), 'at', r.at) order by r.at), '[]'::jsonb)
      from public.change_reports r join public.session_changes c on c.id = r.change_id where r.user_id = me),
    -- "This is wrong" on a shop.
    'shop_reports', (select coalesce(jsonb_agg(jsonb_build_object('shop', r.shop, 'at', r.at) order by r.at), '[]'::jsonb)
      from public.shop_reports r where r.user_id = me));
end;
$$;

-- ---------- a channel opens on the page when the fourth member joins, and stops when the Checked mark goes (D17, D20) ----------

-- A locked channel takes new messages only while its club is checked, as making one already needs.
create or replace function public.channel_big_enough(p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.chats c join public.clubs k on k.id = c.club_id where c.id = p_chat and (not c.locked or k.checked_at is not null) and (k.open_small
    or case when c.locked then (select count(*) >= 4 from public.chat_people q join public.profiles p on p.id = q.user_id and p.closed_at is null where q.chat_id = c.id)
      else public.club_big_enough(c.club_id) end));
$$;

-- An open page asks for the chat's stamp every few seconds, so a new stamp is what makes it look again.
create function public.on_members_open_channels()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k record;
begin
  -- Only for a club that these new members took to four. Several can join in one go (decide_asks).
  for k in select j.club_id from (select n.club_id, count(*) as more from joined n join public.profiles p on p.id = n.user_id and p.closed_at is null group by n.club_id) j
      join public.clubs c on c.id = j.club_id and c.grown and not c.open_small
      cross join lateral (select count(*) as n from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = j.club_id) now_in
      where now_in.n >= 4 and now_in.n - j.more < 4 order by j.club_id loop
    perform 1 from public.chats x where x.club_id = k.club_id and x.ended_at is null and not x.locked order by x.id for no key update;
    update public.chats x set stamp = x.stamp + 1 where x.club_id = k.club_id and x.ended_at is null and not x.locked;
  end loop;
  return null;
end;
$$;
create trigger on_members_open_channels after insert on public.club_members referencing new table as joined for each statement execute function public.on_members_open_channels();

-- The owner's Checked mark and small-club switch change who can write too.
create function public.on_club_opens_channels()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.chats x where x.club_id = new.id and x.ended_at is null order by x.id for no key update;
  update public.chats x set stamp = x.stamp + 1 where x.club_id = new.id and x.ended_at is null;
  return null;
end;
$$;
create trigger on_club_opens_channels after update of checked_at, open_small on public.clubs for each row
  when ((old.checked_at is null) is distinct from (new.checked_at is null) or old.open_small is distinct from new.open_small) execute function public.on_club_opens_channels();

-- A club everyone left stops counting toward its starter's three 30 days after it was started: sooner, and starting and leaving would make
-- three new clubs a day for ever. One still waiting for an answer has no members yet, and always counts.
create or replace function public.start_club(p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  made bigint;
begin
  perform public.ready_or_stop();
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'club_starts'), false) then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if v_name !~ '^[A-Za-z0-9][A-Za-z0-9 ''&.-]{1,59}$' or public.clean_line(v_name, 60) is null then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  if public.has_blocked_word(v_name) then
    return jsonb_build_object('ok', false, 'why', 'word');
  end if;
  if public.club_name_taken(v_name) then
    return jsonb_build_object('ok', false, 'why', 'taken');
  end if;
  -- This also holds the skater's own row, so two taps at once are counted one after the other.
  if not public.safety_try('club', 3) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if (select count(*) from public.clubs c where c.asked_by = me and c.checked_at is null
      and (c.status = 'pending' or (c.status in ('approved', 'paused')
        and (c.asked_at > now() - interval '30 days' or exists (select 1 from public.club_members m where m.club_id = c.id))))) >= 3
     or (not public.is_adult(me) and exists (select 1 from public.clubs c where c.asked_by = me and c.status = 'pending')) then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  insert into public.clubs (name, asked_by, checked_at, grown) values (v_name, me, null, false) returning id into made;
  if not public.is_adult(me) then
    return jsonb_build_object('ok', true, 'pending', true, 'club', v_name);
  end if;
  update public.clubs c set status = 'approved' where c.id = made;
  insert into public.club_members (club_id, user_id, role) values (made, me, 'admin');
  perform public.club_log(made, 'started the club');
  perform public.make_club_link(made);
  return jsonb_build_object('ok', true, 'id', made, 'club', v_name);
end;
$$;

-- ---------- two people at the same moment (D18) ----------

-- One change to a rink's shared schedule, or its shops, at a time. Held before any row, so confirming and undoing never block each other,
-- and the same session or shop can't be added twice.
create function public.hold_rink(p_rink text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('ice:' || p_rink, 0));
$$;

-- One change between two skaters at a time: becoming friends, asking, and blocking.
create function public.hold_pair(x uuid, y uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('pair:' || least(x, y)::text || greatest(x, y)::text, 0));
$$;

-- One at a time, over every rink, and never waiting on a row: whoever is busy with one will see it is too old (confirm_change).
create or replace function public.expire_waiting()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not pg_try_advisory_xact_lock(hashtextextended('expire_waiting', 0)) then return; end if;
  update public.session_changes c set status = 'declined', ended_at = now()
    where c.id in (select w.id from public.session_changes w
      where w.status = 'waiting' and (w.created_at < now() - interval '3 days' or w.day < public.la_today()) order by w.id for update skip locked);
end;
$$;

create or replace function public.suggest_change(p_action text, p_rink text default null, p_session uuid default null, p_kind text default null,
  p_day date default null, p_start text default null, p_end text default null, p_price integer default null, p_note text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.shared_sessions;
  rink text;
  st time;
  en time;
  mins integer;
  trusted boolean;
  today date := public.la_today();
  new_id bigint;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  if p_action not in ('add', 'move', 'cancel') then
    return jsonb_build_object('ok', false, 'why', 'That isn''t a change we know.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  if p_action = 'add' then
    rink := p_rink;
    if not exists (select 1 from public.rinks r where r.id = rink) then
      return jsonb_build_object('ok', false, 'why', 'That rink isn''t on our list.');
    end if;
  else
    select * into s from public.shared_sessions where id = p_session and not removed;
    if s.id is null then
      return jsonb_build_object('ok', false, 'why', 'That session isn''t on the list any more.');
    end if;
    rink := s.rink_id;
  end if;
  if not public.may_change(me, rink) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can suggest a change here.');
  end if;
  perform public.hold_rink(rink);
  if p_action <> 'add' then
    -- Read again, now that nobody else is changing it.
    select * into s from public.shared_sessions where id = p_session and not removed;
    if s.id is null then
      return jsonb_build_object('ok', false, 'why', 'That session isn''t on the list any more.');
    end if;
  end if;
  trusted := public.is_trusted(me);
  perform public.expire_waiting();
  if (select count(*) from public.session_changes c where c.by_user = me and c.created_at > now() - interval '1 day') >= (case when trusted then 40 else 10 end) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most suggestions for one day. Try again tomorrow.');
  end if;

  if p_action = 'cancel' then
    if s.cancelled then
      return jsonb_build_object('ok', false, 'why', 'That session is already cancelled.');
    end if;
    if not trusted and (select count(*) from public.session_changes c where c.by_user = me and c.rink_id = rink and c.action = 'cancel'
                        and c.created_at > now() - interval '1 day') >= 3 then
      return jsonb_build_object('ok', false, 'why', 'Cancelling more than 3 sessions at one rink in a day needs a coach or club admin.');
    end if;
    if trusted and (select count(*) from public.session_changes c where c.by_user = me and c.action = 'cancel'
                    and c.created_at > now() - interval '1 day') >= 10 then
      return jsonb_build_object('ok', false, 'why', 'Ten cancellations in a day is the most, even for a coach or club admin.');
    end if;
    if not trusted and (select count(*) from public.session_changes c where c.rink_id = rink and c.action = 'cancel'
                        and c.status in ('waiting', 'live') and c.how is distinct from 'coach-own' and c.created_at > now() - interval '1 day') >= 6 then
      return jsonb_build_object('ok', false, 'why', 'This rink has had a lot of cancellations today. A coach or club admin can make more.');
    end if;
    if s.day < today then
      return jsonb_build_object('ok', false, 'why', 'That session has already passed.');
    end if;
    p_kind := s.kind; p_day := s.day; st := s.start_time; en := s.end_time; p_price := s.price_cents;
    if p_note is null then p_note := 'cancelled'; end if;
  else
    if p_action = 'move' and s.day < today then
      return jsonb_build_object('ok', false, 'why', 'That session has already passed.');
    end if;
    if p_kind is null or p_kind not in ('freestyle', 'public', 'collegiate', 'stick', 'learn', 'adult', 'other') then
      return jsonb_build_object('ok', false, 'why', 'Choose the kind of session.');
    end if;
    if p_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      return jsonb_build_object('ok', false, 'why', 'Choose a start and an end time.');
    end if;
    st := p_start::time; en := p_end::time;
    mins := extract(epoch from (en - st))::integer / 60;
    if en <= st or mins < 30 or mins > 240 then
      return jsonb_build_object('ok', false, 'why', 'A session is between 30 minutes and 4 hours, and ends after it starts.');
    end if;
    if p_day is null or p_day < today or p_day > today + 35 then
      return jsonb_build_object('ok', false, 'why', 'Choose a day from today up to 5 weeks ahead.');
    end if;
    if p_price is not null and (p_price < 0 or p_price > 20000) then
      return jsonb_build_object('ok', false, 'why', 'Choose a price from $0 to $200, or leave it out.');
    end if;
    if exists (select 1 from public.shared_sessions o where o.rink_id = rink and o.day = p_day and o.start_time = st and o.kind = p_kind
               and not o.removed and not o.cancelled and o.id is distinct from p_session) then
      return jsonb_build_object('ok', false, 'why', 'That session is already on the list.');
    end if;
    if p_action = 'move' and s.day = p_day and s.start_time = st and s.end_time = en and s.kind = p_kind
       and s.price_cents is not distinct from p_price and not s.cancelled then
      return jsonb_build_object('ok', false, 'why', 'That''s how the session is already.');
    end if;
  end if;
  if p_note is not null and p_note not in ('holiday', 'moved', 'cancelled') then
    return jsonb_build_object('ok', false, 'why', 'Choose a reason from the list, or none.');
  end if;
  if p_action <> 'add' and exists (select 1 from public.session_changes c where c.session_id = s.id and c.status = 'waiting') then
    return jsonb_build_object('ok', false, 'why', 'A change to this session is already waiting to be confirmed.');
  end if;
  if p_action = 'add' and not trusted and (select count(*) from public.session_changes c where c.rink_id = rink and c.action = 'add'
      and c.status in ('waiting', 'live') and c.how is distinct from 'coach-own' and c.created_at > now() - interval '1 day') >= 6 then
    return jsonb_build_object('ok', false, 'why', 'This rink has had a lot of new sessions today. A coach or club admin can add more.');
  end if;
  if p_action = 'add' and exists (select 1 from public.session_changes c where c.rink_id = rink and c.action = 'add' and c.status = 'waiting'
                                  and c.day = p_day and c.start_time = st and c.kind = p_kind) then
    return jsonb_build_object('ok', false, 'why', 'That session is already waiting to be confirmed.');
  end if;

  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, price_cents, note, before, by_user)
  values (rink, case when p_action = 'add' then null else s.id end, p_action, p_kind, p_day, st, en, p_price, p_note,
          case when p_action = 'add' then null else public.session_json(s) end, me)
  returning id into new_id;
  if trusted then
    if not public.apply_change(new_id, me, 'coach-own') then
      return jsonb_build_object('ok', false, 'why', 'That session changed a moment ago. Look again and try once more.');
    end if;
    return jsonb_build_object('ok', true, 'live', true);
  end if;
  return jsonb_build_object('ok', true, 'live', false);
end;
$$;

create or replace function public.confirm_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.session_changes;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  perform public.hold_rink((select x.rink_id from public.session_changes x where x.id = p_id));
  perform public.expire_waiting();
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'waiting' or c.created_at < now() - interval '3 days' or c.day < public.la_today() then
    return jsonb_build_object('ok', false, 'why', 'That suggestion isn''t waiting any more.');
  end if;
  if c.by_user = me then
    return jsonb_build_object('ok', false, 'why', 'Someone else has to confirm your suggestion.');
  end if;
  if not public.may_change(me, c.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can confirm here.');
  end if;
  -- Two skaters can't keep confirming each other: once a week for the same pair, unless a coach or club admin confirms.
  if not public.is_trusted(me) and exists (select 1 from public.session_changes o where o.by_user = c.by_user and o.confirmed_by = me
                                           and o.live_at > now() - interval '7 days') then
    return jsonb_build_object('ok', false, 'why', 'Someone else needs to confirm this one.');
  end if;
  if not public.apply_change(p_id, me, case when public.is_trusted(me) then 'coach' else 'skaters' end) then
    return jsonb_build_object('ok', false, 'why', 'The session changed since this was suggested, or it''s already on the list, so the suggestion was turned down.');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.report_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.session_changes;
  n integer;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  perform public.hold_rink((select x.rink_id from public.session_changes x where x.id = p_id));
  perform public.expire_waiting();
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status not in ('waiting', 'live') then
    return jsonb_build_object('ok', false, 'why', 'That change can''t be reported now.');
  end if;
  if c.by_user = me then
    return jsonb_build_object('ok', false, 'why', 'That''s your own change.');
  end if;
  if not public.may_change(me, c.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club presidents can do that here.');
  end if;
  if (select count(*) from public.change_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  if c.status = 'waiting' then
    insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
    select count(*) into n from public.change_reports r where r.change_id = p_id;
    -- Two skaters (the owner, 2026-12-13), or one coach or club admin.
    if public.is_trusted(me) or n >= 2 then
      update public.session_changes set status = 'declined', ended_at = now(), ended_by = me where id = p_id;
      return jsonb_build_object('ok', true, 'done', 'declined');
    end if;
    return jsonb_build_object('ok', true, 'done', 'counted');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
  select count(*) into n from public.change_reports r where r.change_id = p_id;
  if public.is_trusted(me) or n >= 3 then
    perform public.revert_change(p_id, 'wrong', me);
    return jsonb_build_object('ok', true, 'done', 'undone');
  end if;
  return jsonb_build_object('ok', true, 'done', 'counted');
end;
$$;

create or replace function public.undo_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.session_changes;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  if not public.is_trusted(auth.uid()) then
    return jsonb_build_object('ok', false, 'why', 'Only a coach or club admin can undo a change.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  perform public.hold_rink((select x.rink_id from public.session_changes x where x.id = p_id));
  if (select count(*) from public.session_changes e where e.ended_by = auth.uid() and e.ended_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'Twenty in a day is the most. Try again tomorrow.');
  end if;
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'live' then
    return jsonb_build_object('ok', false, 'why', 'That change isn''t live.');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  if public.back_is_taken(p_id) then
    return jsonb_build_object('ok', false, 'why', 'That time is on the list again already, so there''s nothing to put back.');
  end if;
  perform public.revert_change(p_id, 'undone', auth.uid());
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.pick_shared(p_session uuid, p_on boolean)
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
  if not p_on then
    delete from public.shared_picks k where k.user_id = me and k.session_id = p_session;
    return jsonb_build_object('ok', true);
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  if not exists (select 1 from public.shared_sessions s where s.id = p_session and not s.removed and s.day >= public.la_today()) then
    return jsonb_build_object('ok', false, 'why', 'That session isn''t on the list any more.');
  end if;
  delete from public.shared_picks k where k.user_id = me
    and k.session_id in (select s.id from public.shared_sessions s where s.day < public.la_today());
  if (select count(*) from public.shared_picks k where k.user_id = me) >= 300 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most picks. Unpick some first.');
  end if;
  insert into public.shared_picks (user_id, session_id) values (me, p_session) on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.give_homework(p_student text, p_skill text, p_target_landed integer, p_target_of integer, p_target_stars integer, p_week date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  st uuid := public.account_of(p_student);
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  v_club bigint;
begin
  perform public.ready_or_stop();
  if st is null or not public.linked_coach(me, st) then
    return jsonb_build_object('ok', false, 'why', 'Not your student.');
  end if;
  if p_week is null or p_week not in (this_week, this_week + 7) or not public.is_skill(p_skill) -- a skill from the lists (second look, 2026-12-05)
     or (p_target_landed is null) <> (p_target_of is null) or (p_target_landed is not null and p_target_stars is not null)
     or p_target_landed not between 1 and 99 or p_target_of not between 1 and 99 or p_target_landed > p_target_of
     or p_target_stars not between 1 and 5 then
    return jsonb_build_object('ok', false, 'why', 'That homework isn''t complete.');
  end if;
  -- A jump's log line has tries and no stars, any other skill's has stars and no tries (bug hunt PR-5).
  if (p_target_landed is not null and not public.is_jump_skill(p_skill)) or (p_target_stars is not null and public.is_jump_skill(p_skill)) then
    return jsonb_build_object('ok', false, 'why', 'That target can''t be logged for this skill. Jumps take "land some of some", other skills take stars.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  if (select count(*) from public.homework h where h.student = st and h.coach = me and h.week >= this_week) >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s 10 lines already for these two weeks.');
  end if;
  if not public.safety_try('homework', 60) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for today.');
  end if;
  insert into public.homework (coach, student, skill_id, target_landed, target_of, target_stars, week)
    values (me, st, p_skill, p_target_landed, p_target_of, p_target_stars, p_week);
  select l.club_id into v_club from public.coach_links l where l.coach = me and l.student = st;
  perform public.club_log(v_club, 'gave homework to ' || public.name_of(st));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.suggest_shop(p_name text, p_rink text, p_at_rink boolean, p_services text[], p_site text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_name text := regexp_replace(trim(left(coalesce(p_name, ''), 200)), '\s+', ' ', 'g'); -- cut before any check (the review)
  v_site text := nullif(trim(left(coalesce(p_site, ''), 300)), '');
  v_id bigint;
  -- The name as a person reads it: look-alike characters made plain, hidden ones out (sweep 11).
  v_key text := regexp_replace(normalize(v_name, NFKC), '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]', '', 'g');
begin
  perform public.ready_or_stop();
  if not public.shops_on() then
    return jsonb_build_object('ok', false, 'why', 'Shop suggestions are paused for now.');
  end if;
  if not exists (select 1 from public.rinks r where r.id = p_rink) then
    return jsonb_build_object('ok', false, 'why', 'Pick a rink from the list.');
  end if;
  if not public.may_change(me, p_rink) then
    return jsonb_build_object('ok', false, 'why', 'Check in at this rink first (its stamp in your passport), then you can suggest a shop near it.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  perform public.hold_rink(p_rink);
  if (select count(*) from public.shop_suggestions s where s.by_user = me and s.created_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  -- Suggestions nobody answered in 60 days drop off, so they don't fill the rink or hold a name.
  update public.shop_suggestions set status = 'declined', ended_at = now()
    where rink_id = p_rink and status = 'waiting' and created_at <= now() - interval '60 days';
  if (select count(*) from public.shop_suggestions s where s.rink_id = p_rink and s.status = 'waiting') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'This rink has a lot of suggestions waiting already. Try again once some are confirmed.');
  end if;
  if exists (select 1 from public.shop_suggestions s where s.rink_id = p_rink and (lower(s.name) = lower(v_name) or lower(normalize(s.name, NFKC)) = lower(v_key)) and s.status in ('waiting', 'live')) then
    return jsonb_build_object('ok', false, 'why', 'That shop is already listed or waiting at this rink.');
  end if;
  if public.has_blocked_word(v_name) then
    return jsonb_build_object('ok', false, 'why', 'Try another name.');
  end if;
  -- The table's own check, read again on the plain form, with any web address (not only .com, .net and .org), and no
  -- hidden characters at all (sweep 11). A link's name must be in plain letters: an "xn--" name may not be a real one,
  -- and the shop page can't show it.
  if v_name ~ '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]'
     or v_key ~* '[0-9]+[a-z]?\s+([a-z.]+\s+){0,3}(st|street|ave|avenue|rd|road|blvd|boulevard|way|dr|drive|ln|lane|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace)\M'
     or v_key ~* '(https?:|www\.|@|[a-z0-9-]{2,}\.[a-z]{2,24}\M|[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9])'
     or v_site ~* '(//|\.)xn--' then
    return jsonb_build_object('ok', false, 'why', 'Check the name (no links, emails, phone numbers or street addresses), what they do, and the link (https only).');
  end if;
  begin
    insert into public.shop_suggestions (name, rink_id, at_rink, services, site, by_user)
      values (v_name, p_rink, coalesce(p_at_rink, true), (select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_services) x), v_site, me)
      returning id into v_id;
  exception when check_violation or not_null_violation or invalid_text_representation then
    return jsonb_build_object('ok', false, 'why', 'Check the name (no links, emails, phone numbers or street addresses), what they do, and the link (https only).');
  end;
  return jsonb_build_object('ok', true, 'id', 's-' || v_id);
end;
$$;

create or replace function public.report_shop(p_id text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.shop_suggestions;
  n integer;
  v_rink text;
begin
  perform public.ready_or_stop();
  if not public.shops_on() then
    return jsonb_build_object('ok', false, 'why', 'Shop suggestions are paused for now.');
  end if;
  if coalesce(p_id, '') !~ '^(s-[0-9]{1,18}|l-[a-z0-9-]{1,40})$' then
    return jsonb_build_object('ok', false, 'why', 'That shop can''t be reported now.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  if p_id like 'l-%' then
    perform public.hold_rink((select l.rink_id from public.listed_shops l where l.id = p_id));
  else
    perform public.hold_rink((select x.rink_id from public.shop_suggestions x where x.id = substr(p_id, 3)::bigint));
  end if;
  if (select count(*) from public.shop_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  if p_id like 'l-%' then
    -- One the app lists: its rink is the one kept with it here, never one the caller names.
    select l.rink_id into v_rink from public.listed_shops l where l.id = p_id;
    if v_rink is null then
      return jsonb_build_object('ok', false, 'why', 'That shop can''t be reported now.');
    end if;
    if not public.may_change(me, v_rink) then
      return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can report a shop here.');
    end if;
    insert into public.shop_reports (shop, user_id) values (p_id, me) on conflict do nothing;
    return jsonb_build_object('ok', true, 'done', 'counted');
  end if;
  select * into s from public.shop_suggestions x where x.id = substr(p_id, 3)::bigint for update;
  if s.id is null or s.status not in ('waiting', 'live') then
    return jsonb_build_object('ok', false, 'why', 'That shop can''t be reported now.');
  end if;
  if s.by_user = me then
    -- Your own suggestion, taken back.
    update public.shop_suggestions set status = 'declined', ended_at = now() where id = s.id;
    return jsonb_build_object('ok', true, 'done', 'declined');
  end if;
  if not public.may_change(me, s.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can report a shop here.');
  end if;
  insert into public.shop_reports (shop, user_id) values (p_id, me) on conflict do nothing;
  select count(*) into n from public.shop_reports r where r.shop = p_id;
  if s.status = 'waiting' then
    if public.is_trusted(me) or n >= 2 then
      update public.shop_suggestions set status = 'declined', ended_at = now() where id = s.id;
      return jsonb_build_object('ok', true, 'done', 'declined');
    end if;
    return jsonb_build_object('ok', true, 'done', 'counted');
  end if;
  if public.is_trusted(me) or n >= 3 then
    update public.shop_suggestions set status = 'wrong', ended_at = now() where id = s.id;
    return jsonb_build_object('ok', true, 'done', 'hidden');
  end if;
  return jsonb_build_object('ok', true, 'done', 'counted');
end;
$$;

-- Blocking and becoming friends. A block takes the pair first wherever it is made (block_user, report_account), and becoming friends
-- looks for a block again once it holds the pair.
create function public.on_block_pair()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.hold_pair(new.user_id, new.blocked);
  return new;
end;
$$;
create trigger on_block_pair before insert on public.blocks for each row execute function public.on_block_pair();

create or replace function public.make_friends(x uuid, y uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select public.hold_pair(x, y);
  insert into public.friends (a, b) select least(x, y), greatest(x, y) where not public.is_blocked_between(x, y) on conflict do nothing;
  delete from public.friend_requests r where (r.from_id = x and r.to_id = y) or (r.from_id = y and r.to_id = x);
  -- And the asks each kept (second look, 2026-12-05).
  delete from public.friend_asks k
    where (k.from_id = x and k.username = (select p.username from public.profiles p where p.id = y))
       or (k.from_id = y and k.username = (select p.username from public.profiles p where p.id = x));
$$;

create or replace function public.ask_friend(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target uuid;
  v_name text := lower(trim(left(coalesce(p_username, ''), 40)));
begin
  perform public.ready_or_stop();
  if not public.safety_try('ask', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  -- Kept whatever the name is, so "You asked" looks the same for every name (second look, 2026-12-05).
  if v_name ~ '^[a-z0-9_]{3,20}$' and target is distinct from me then
    insert into public.friend_asks (from_id, username) values (me, v_name)
      on conflict (from_id, username) do update set at = now();
    with gone as (
      delete from public.friend_asks k where k.from_id = me and k.username in (
        select o.username from public.friend_asks o where o.from_id = me order by o.at desc, o.username offset 100)
      returning k.username)
    delete from public.friend_requests r where r.from_id = me and r.to_id in (
      select p.id from public.profiles p join gone g on g.username = p.username);
  end if;
  if target is not null and target <> me then
    perform public.hold_pair(me, target);
  end if;
  if target is not null and target <> me and not public.are_friends(me, target) and public.may_ask(me, target) then
    if exists (select 1 from public.friend_requests r where r.from_id = target and r.to_id = me) then
      perform public.make_friends(me, target);
    else
      insert into public.friend_requests (from_id, to_id) values (me, target) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.answer_request(p_username text, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  asker uuid;
begin
  perform public.ready_or_stop();
  asker := public.account_of(p_username);
  perform public.hold_pair(me, asker);
  -- A paused account disappears: its waiting request can't be answered (sweep 09-a).
  if asker is null or not exists (select 1 from public.friend_requests r where r.from_id = asker and r.to_id = me)
     or exists (select 1 from public.profiles p where p.id = asker and p.closed_at is not null) then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) and not public.is_blocked_between(me, asker) then
    perform public.make_friends(me, asker);
  else
    delete from public.friend_requests r where r.from_id = asker and r.to_id = me;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.use_friend_code(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
  who record;
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if coalesce(p_code, '') !~ '^[A-HJ-NP-Z2-9]{10}$' then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  select * into c from public.friend_codes k where k.code = p_code and k.expires_at > now() for update;
  if not found or c.user_id = me then
    return jsonb_build_object('ok', false, 'why', case when found then 'own' else 'code' end);
  end if;
  perform public.hold_pair(me, c.user_id);
  select p.username, p.avatar_colour, p.closed_at into who from public.profiles p where p.id = c.user_id;
  if who.closed_at is not null or public.is_blocked_between(me, c.user_id) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  delete from public.friend_codes k where k.code = p_code;
  perform public.make_friends(me, c.user_id);
  return jsonb_build_object('ok', true, 'username', who.username, 'colour', who.avatar_colour);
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
      where (f.a = me or f.b = me) and p.closed_at is null and not public.is_blocked_between(me, p.id)), '[]'::jsonb),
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

-- Any pair the old race left as friends with a block between them: the block ends it, as it should have.
delete from public.friends f where exists (select 1 from public.blocks b where (b.user_id = f.a and b.blocked = f.b) or (b.user_id = f.b and b.blocked = f.a));

-- ---------- tidying (D19) ----------

create or replace function public.tidy_logs()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  out jsonb := '{}'::jsonb;
  n integer;
begin
  -- Daily-limit counts: only today's limits use them (safety_try keeps 2 days for the skater who calls it).
  delete from public.safety_tries t where t.day < today - 2;
  get diagnostics n = row_count; out := out || jsonb_build_object('safety_tries', n);
  -- Pushes per skater per day: "Only today's and yesterday's rows are kept" (0020).
  delete from public.push_sends s where s.day < today - 1;
  get diagnostics n = row_count; out := out || jsonb_build_object('push_sends', n);
  -- The map's counts: "today's count" (the privacy page). A row from an earlier day would tell the last day a skater used it.
  -- Not while its 10-minute window of map looks is still running (a look just after midnight keeps its limit).
  delete from public.rink_map_limits l where l.day < today and l.window_start < now() - interval '10 minutes';
  get diagnostics n = row_count; out := out || jsonb_build_object('rink_map_limits', n);
  -- Friend codes work for 10 minutes.
  delete from public.friend_codes c where c.expires_at < now();
  get diagnostics n = row_count; out := out || jsonb_build_object('friend_codes', n);
  -- Check-ins after about 4 hours, and ended "I am here": the scheduler clears these too (0005, 0036); this is a second net.
  -- Rows a check-in is busy with are skipped, as forget_old_checkins does (0005), so the clean-up never waits on one.
  delete from public.checkins c
    where c.ctid in (select o.ctid from public.checkins o where o.at < now() - interval '4 hours' for update skip locked);
  get diagnostics n = row_count; out := out || jsonb_build_object('checkins', n);
  delete from public.rink_presence p where p.until <= now();
  get diagnostics n = row_count; out := out || jsonb_build_object('rink_presence', n);
  -- Invites used or run out more than 30 days ago (a sign-up invite holds an email). A deleted invite answers as one that
  -- doesn't match, as a used or old one already does.
  delete from public.invites i
    where (i.used_at is not null and i.used_at < now() - interval '30 days') or (i.used_at is null and i.expires_at < now() - interval '30 days');
  get diagnostics n = row_count; out := out || jsonb_build_object('invites', n);
  delete from public.club_invites i
    where (i.used_at is not null and i.used_at < now() - interval '30 days') or (i.used_at is null and i.expires_at < now() - interval '30 days');
  get diagnostics n = row_count; out := out || jsonb_build_object('club_invites', n);
  -- The spike alerts' "sent" claims (server/spikes.js), after 30 days.
  delete from public.job_runs j where j.name like 'spike:%' and j.last_started < now() - interval '30 days';
  get diagnostics n = row_count; out := out || jsonb_build_object('spike_claims', n);
  -- The owner's record, after its stated 2 years (forget_closed does this too, 0012).
  delete from public.owner_actions a where a.at < now() - interval '2 years';
  get diagnostics n = row_count; out := out || jsonb_build_object('owner_actions', n);
  -- Clips to a coach after their 30 days, and sends whose upload never finished after 3 hours (0044). Their files go on
  -- the list the server empties right after (server/housekeeping.js).
  delete from public.coach_clips c where c.deletes_at <= now() or (c.status = 'uploading' and c.sent_at < now() - interval '3 hours');
  get diagnostics n = row_count; out := out || jsonb_build_object('coach_clips', n);
  -- The day a skater last said how busy a rink was, once it is older than yesterday (0050): the privacy page says only a count is kept.
  delete from public.crowd_limits l where l.day < today - 1;
  get diagnostics n = row_count; out := out || jsonb_build_object('crowd_limits', n);
  -- The scheduler's own history, after 7 days and some at a time. Skipped where there is no scheduler, or it isn't ours to tidy.
  if to_regclass('cron.job_run_details') is not null then
    begin
      delete from cron.job_run_details d where d.runid in (select o.runid from cron.job_run_details o
        where coalesce(o.end_time, o.start_time) < now() - interval '7 days' order by o.runid limit 20000);
      get diagnostics n = row_count; out := out || jsonb_build_object('scheduler_history', n);
    exception when others then
      null;
    end;
  end if;
  return out;
end;
$$;

-- ---------- who may call what ----------

-- Replacing a function keeps who may call it, so only the new ones are closed here.
revoke execute on function public.hold_rink(text), public.hold_pair(uuid, uuid), public.on_block_pair(), public.on_members_open_channels(), public.on_club_opens_channels()
  from public, anon, authenticated;
