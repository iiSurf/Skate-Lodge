-- Anyone can start a club and set it up themselves (the owner, 2026-12-22: "users can create clubs and set everything up themselves in
-- just a few clicks"; design/start-a-club.jpg approved the same day). The plan and "What could a stranger do with this?" are in
-- CLUBS.md. Run after 0057. Safe while the old pages are live.

insert into public.kill_switches (name, enabled) values ('club_starts', true) on conflict (name) do nothing;

-- checked_at: the owner looked and it's a real club. Every club here now was approved by the owner, so it counts as checked, and so does
-- any club the owner approves; only start_club makes one that isn't. grown: the four-person rule for channels applies (0055), because
-- the club has had four members or anyone under 18. Before that everyone in it is 18 or over, and its channels work from the first.
alter table public.clubs add column checked_at timestamptz default now(), add column grown boolean not null default true,
  add column open_at timestamptz, add column page text check (char_length(page) <= 200),
  add column told_at timestamptz, add column wait_told_at timestamptz;
alter table public.clubs drop constraint clubs_status_check;
alter table public.clubs add constraint clubs_status_check check (status in ('pending', 'approved', 'declined', 'paused'));

-- Someone under 18 who asked to be told when a new club opens to them. Nobody in the club sees this.
create table public.club_waits (
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_waits_user on public.club_waits (user_id);
alter table public.club_waits enable row level security;
revoke all on public.club_waits from public, anon, authenticated;
grant select on public.club_waits to authenticated;
create policy "own waits" on public.club_waits for select to authenticated using (user_id = (select auth.uid()));
create policy "two-step" on public.club_waits as restrictive for all to authenticated using ((select public.passed_two_step()));

-- One account for each robot check passed, within the hour (server/start.js). Nothing about who.
create table public.start_tickets (
  code text primary key,
  made_at timestamptz not null default now(),
  used_at timestamptz
);
alter table public.start_tickets enable row level security;
revoke all on public.start_tickets from public, anon, authenticated;

-- ---------- who may be in a new club ----------

create function public.is_adult(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = p_uid and p.age_band = '18+');
$$;

create function public.club_checked(p_club bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clubs c where c.id = p_club and c.checked_at is not null);
$$;

-- Whether someone under 18 may join.
create function public.club_open_young(p_club bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clubs c where c.id = p_club and c.checked_at is not null and (c.grown or c.open_small));
$$;

-- Whether a name is a checked club's already, or could be taken for Skate Lodge's own. Capitals, spaces and signs don't count.
create function public.club_name_taken(p_name text, p_except bigint default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select regexp_replace(lower(p_name), '[^a-z0-9]', '', 'g') like '%skatelodge%'
    or exists (select 1 from public.clubs c where c.checked_at is not null and c.status in ('approved', 'paused') and c.id is distinct from p_except
      and regexp_replace(lower(c.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(p_name), '[^a-z0-9]', '', 'g'));
$$;

create function public.club_has_young(p_club bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.club_members m where m.club_id = p_club and not public.is_adult(m.user_id));
$$;

-- Notes that a checked club has grown, and when it first opened to everyone.
create function public.tend_club(p_club bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.clubs c set grown = true where c.id = p_club and not c.grown and c.checked_at is not null
    and (select count(*) >= 4 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club);
  update public.clubs c set open_at = now() where c.id = p_club and c.open_at is null and public.club_open_young(p_club);
end;
$$;

-- The last word, whichever way someone comes in: nobody under 18 is ever added to a club that isn't open to them.
create function public.on_member_age()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_adult(new.user_id) or exists (select 1 from public.clubs c where c.id = new.club_id and c.checked_at is not null and c.grown) then
    return new;
  end if;
  if not public.club_open_young(new.club_id) then
    raise exception 'This club isn''t open to everyone yet.' using errcode = '42501';
  end if;
  update public.clubs c set grown = true where c.id = new.club_id;
  return new;
end;
$$;
create trigger on_member_age before insert on public.club_members for each row execute function public.on_member_age();
create function public.on_member_grown()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.tend_club(new.club_id);
  delete from public.club_waits w where w.club_id = new.club_id and w.user_id = new.user_id;
  return null;
end;
$$;
create trigger on_member_grown after insert on public.club_members for each row execute function public.on_member_grown();

-- As in 0055, and a club with only adults in it, not grown yet, works from the first member.
create or replace function public.club_big_enough(p_club bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clubs c where c.id = p_club and (c.open_small or not c.grown))
    or (select count(*) >= 4 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club);
$$;

-- As in 0017, only in clubs the owner has checked: starting a club must not let anyone change every rink's schedule.
create or replace function public.is_trusted(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.club_members m join public.clubs c on c.id = m.club_id and c.status = 'approved' and c.checked_at is not null
                 where m.user_id = p_uid and m.role in ('coach', 'admin'));
$$;

-- As in 0015 and 0050, and not while the club is paused.
create or replace function public.linked_coach(p_coach uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.coach_links l
      join public.clubs k on k.id = l.club_id and k.status = 'approved'
      join public.club_members a on a.club_id = l.club_id and a.user_id = l.coach and a.role in ('coach', 'admin')
      join public.club_members b on b.club_id = l.club_id and b.user_id = l.student
      join public.profiles pc on pc.id = l.coach and pc.closed_at is null
      join public.profiles ps on ps.id = l.student and ps.closed_at is null
    where l.coach = p_coach and l.student = p_student)
    and not public.is_blocked_between(p_coach, p_student);
$$;

create or replace function public.clubmates_since(x uuid, y uuid, t timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id join public.clubs k on k.id = a.club_id and k.status = 'approved' where a.user_id = x and b.user_id = y and a.since <= t and b.since <= t);
$$;

-- As in 0056: locked channels wait for the check, and so do photos.
create or replace function public.make_channel(p_club bigint, p_name text, p_locked boolean default false, p_people text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v text := regexp_replace(regexp_replace(lower(trim(left(coalesce(p_name, ''), 60))), '^#+\s*', ''), '\s+', '-', 'g');
  v_locked boolean := coalesce(p_locked, false);
  made bigint;
begin
  perform public.ready_or_stop();
  -- The club first, as in every change to one.
  perform 1 from public.clubs k where k.id = p_club for no key update;
  if not public.messages_on() or public.my_role(p_club) is null
     or (v_locked and not public.club_checked(p_club))
     or (v_locked and not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = me and (m.role = 'admin' or m.can_lock))) then
    return jsonb_build_object('ok', false);
  end if;
  if v !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v) not between 2 and 24 then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  if public.has_blocked_word(v) or public.has_blocked_word(replace(v, '-', ' ')) then
    return jsonb_build_object('ok', false, 'why', 'word');
  end if;
  -- Locked ones are counted only among your own, so a no never tells anyone they exist.
  if not v_locked and (select count(*) from public.chats c where c.club_id = p_club and c.ended_at is null and not c.locked) >= 50 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  if v_locked and (select count(*) from public.chats c where c.club_id = p_club and c.ended_at is null and c.locked and c.made_by = me) >= 20 then
    return jsonb_build_object('ok', false, 'why', 'manylocked');
  end if;
  if not public.safety_try('channel', 10) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if v_locked then
    insert into public.chats (club_id, name, locked, made_by) values (p_club, v, true, me) returning id into made;
    insert into public.chat_people (chat_id, user_id) values (made, me);
    insert into public.chat_people (chat_id, user_id) select made, m.user_id from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
      where m.club_id = p_club and m.user_id <> me and p.username = any (p_people[1:200]) and not public.is_blocked_between(me, m.user_id);
    return jsonb_build_object('ok', true, 'chat', made, 'name', v);
  end if;
  insert into public.chats (club_id, name, made_by) values (p_club, v, me) on conflict (club_id, name) where ended_at is null and not locked do nothing returning id into made;
  if made is null then
    return jsonb_build_object('ok', false, 'why', 'taken');
  end if;
  perform public.club_log(p_club, 'made the channel #' || v);
  return jsonb_build_object('ok', true, 'chat', made, 'name', v);
end;
$$;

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
      select c.id, c.name, k.name as club, (select jsonb_agg(w.username order by w.username) from (select distinct p.username from public.messages x
          join public.profiles p on p.id = x.sender where x.chat_id = c.id and not x.official and public.could_see(me, x)) w) as who
        from public.chat_reads h join public.chats c on c.id = h.chat_id join public.clubs k on k.id = c.club_id
        where h.user_id = me and (c.ended_at is not null or h.left_at is not null) and least(c.ended_at, h.left_at) > now() - interval '14 days') z
      where z.who is not null), '[]'::jsonb));
end;
$$;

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
  select array_agg(y.id) into ids from (select m.id from public.messages m
    where m.chat_id = p_chat and m.parent is not distinct from p_thread and (p_before is null or m.seq < p_before)
      and (m.sender is null or m.official or m.sender <> all (hide) or (boss and m.gone_at is null))
      and (m.gone_at is null or ((m.body is not null or m.fwd is not null or m.photo) and m.sender <> me) or exists (select 1 from public.messages q where q.parent = m.id and q.gone_at is null and (q.official or q.sender <> all (hide))))
    order by m.seq desc limit 51) y;
  return jsonb_build_object('ok', true, 'stamp', c.stamp, 'more', coalesce(cardinality(ids), 0) > 50,
    'chat', jsonb_build_object('id', c.id, 'name', c.name, 'main', c.main, 'locked', c.locked, 'can_write', public.can_write_chat(me, p_chat),
      'small', c.club_id is not null and not public.channel_big_enough(p_chat),
      'club', (select k.name from public.clubs k where k.id = c.club_id), 'club_id', c.club_id,
      'sign', case when c.club_id is not null then (select jsonb_build_object('name', public.club_sign(k.id), 'logo', k.logo_at) from public.clubs k where k.id = c.club_id) end,
      'admin', boss, 'as_club', chief and not c.locked,
      'can_delete', c.club_id is not null and not c.main and (boss or coalesce(c.made_by = me, false)),
      'people', case when c.locked then (select count(*) from public.chat_people q where q.chat_id = p_chat and q.user_id <> all (hide)) end,
      'photos', c.club_id is not null and public.photos_on() and public.club_checked(c.club_id),
      'with', (select p.username from public.profiles p where p.id = case when c.a = me then c.b else c.a end and c.club_id is null)),
    'root', (select public.message_seen(me, m, hide) from public.messages m where m.id = p_thread),
    'last', (select coalesce(max(m.seq), 0) from public.messages m where m.chat_id = p_chat and m.parent is not distinct from p_thread and (m.sender is null or m.official or m.sender <> all (hide))),
    'threads', case when p_thread is null and p_before is null then
      coalesce((select jsonb_agg(jsonb_build_object('id', t.root, 'n', t.n)) from (select * from public.new_in_threads(me, p_chat, hide) limit 5) t), '[]'::jsonb) else '[]'::jsonb end,
    'messages', coalesce((select jsonb_agg(public.message_seen(me, m, hide) order by m.seq) from public.messages m where m.id = any (ids[1:50])), '[]'::jsonb),
    -- The pictures of whoever is on the page.
    'people', coalesce((select jsonb_object_agg(p.username, jsonb_build_object('colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing))
      from public.profiles p where p.id <> all (hide) and p.id in (
        select m.sender from public.messages m where (m.id = any (ids[1:50]) or m.parent = any (ids[1:50]) or m.id = p_thread) and m.gone_at is null and not m.official)), '{}'::jsonb));
end;
$$;

create or replace function public.send_message(p_chat bigint, p_id uuid, p_body text default null, p_thread uuid default null, p_forward uuid default null,
  p_at text[] default '{}', p_official boolean default false, p_photo text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
  told uuid[] := '{}';
  v_official boolean := coalesce(p_official, false);
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"ok": false, "why": "off"}'::jsonb;
  end if;
  if p_chat is null or p_id is null or not public.can_write_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  if (select count(*) from public.messages m where m.sender = me and m.at > now() - interval '1 minute') >= 20 and not exists (select 1 from public.messages m where m.id = p_id) then
    return jsonb_build_object('ok', false, 'why', 'slow');
  end if;
  -- The friendship or membership is held first, then the chat: a block or a goodbye takes them in the same order, so neither
  -- ever waits for the other in a ring. One ending at the same moment comes after this message, or stops it.
  select * into c from public.chats x where x.id = p_chat;
  if c.club_id is null then
    perform 1 from public.friends f where f.a = c.a and f.b = c.b for key share;
  else
    perform 1 from public.club_members m where m.club_id = c.club_id and m.user_id = me for share;
  end if;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if c.locked then
    perform 1 from public.chat_people q where q.chat_id = p_chat and q.user_id = me for share;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
  end if;
  -- One at a time in each chat, so the order everyone sees is the order they were written in; and asked again now it's held.
  perform 1 from public.chats x where x.id = p_chat for no key update;
  if not found or not public.can_write_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  -- The same message sent again after a lost answer is already here.
  if exists (select 1 from public.messages m where m.id = p_id) then
    return jsonb_build_object('ok', exists (select 1 from public.messages m where m.id = p_id and m.sender = me and m.chat_id = p_chat));
  end if;
  if (p_body is null and p_forward is null and p_photo is null) or (p_forward is not null and p_photo is not null)
     or (p_body is not null and (p_body !~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' or char_length(p_body) not between 40 and 12000)) then
    return jsonb_build_object('ok', false);
  end if;
  -- As the club: only its president, and never in a locked channel.
  if v_official and (c.club_id is null or c.locked or public.my_role(c.club_id) is distinct from 'admin') then
    return jsonb_build_object('ok', false);
  end if;
  if p_photo is not null then
    if c.club_id is null or not public.photos_on() or not public.club_checked(c.club_id) then
      return jsonb_build_object('ok', false, 'why', 'photos');
    end if;
    if char_length(p_photo) not between 200 and 900000 or p_photo !~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' then
      return jsonb_build_object('ok', false, 'why', 'photo');
    end if;
    -- Room for everyone: the whole database is 500 MB on our plan.
    if (select coalesce(sum(f.size), 0) from public.message_photos f) > 250000000 then
      return jsonb_build_object('ok', false, 'why', 'space');
    end if;
    -- And no one person, or club, can use up everyone's.
    if (select coalesce(sum(f.size), 0) from public.message_photos f where f.sender = me) > 40000000
       or (select coalesce(sum(f.size), 0) from public.message_photos f join public.chats x on x.id = f.chat_id where x.club_id = c.club_id) > 125000000 then
      return jsonb_build_object('ok', false, 'why', 'space');
    end if;
  end if;
  if p_thread is not null and not exists (select 1 from public.messages m where m.id = p_thread and m.chat_id = p_chat and m.parent is null) then
    return jsonb_build_object('ok', false);
  end if;
  -- Only an open channel's message can be forwarded, by someone who can read it, and never a forward of a forward. A photo
  -- stays in its club.
  if p_forward is not null and not exists (select 1 from public.messages m join public.chats k on k.id = m.chat_id
      where m.id = p_forward and k.club_id is not null and not k.locked and m.gone_at is null and not m.forwarded
        and (not m.photo or k.club_id is not distinct from c.club_id)
        and public.can_read_chat(me, m.chat_id) and (m.official or public.shown_to(me, m.sender))) then
    return jsonb_build_object('ok', false, 'why', 'forward');
  end if;
  if p_thread is not null and (select count(*) from public.messages m where m.parent = p_thread) >= 500 then
    return jsonb_build_object('ok', false, 'why', 'full');
  end if;
  -- An @ reaches only people who can read this chat, and never across a block.
  if c.club_id is not null and cardinality(p_at) > 0 then
    select coalesce(array_agg(z.id), '{}') into told from (select distinct p.id from unnest(p_at[1:10]) n join public.profiles p on p.username = lower(n)
      where p.id <> me and p.closed_at is null and public.can_read_chat(p.id, p_chat) and not public.is_blocked_between(me, p.id)) z;
  end if;
  if cardinality(told) > 0 and not public.safety_try('mention', 100) then
    return jsonb_build_object('ok', false, 'why', 'mention');
  end if;
  if v_official and p_thread is null and not public.safety_try('official', 10) then
    return jsonb_build_object('ok', false, 'why', 'official');
  end if;
  if p_photo is not null and not public.safety_try('photo', 30) then
    return jsonb_build_object('ok', false, 'why', 'photolimit');
  end if;
  if not public.safety_try('message', 500) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Counted again: the line above lets one of a skater's messages through at a time, so many sent at once all count.
  if (select count(*) from public.messages m where m.sender = me and m.at > now() - interval '1 minute') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'slow');
  end if;
  insert into public.messages (id, chat_id, sender, body, parent, fwd, forwarded, official, photo)
    values (p_id, p_chat, me, p_body, p_thread, p_forward, p_forward is not null, v_official, p_photo is not null);
  if p_photo is not null then
    insert into public.message_photos (id, chat_id, sender, size, body) values (p_id, p_chat, me, char_length(p_photo), p_photo);
  end if;
  insert into public.message_mentions (message_id, user_id) select p_id, u from unnest(told) u;
  update public.chats x set stamp = x.stamp + 1 where x.id = p_chat;
  if v_official then
    perform public.club_log(c.club_id, 'posted as the club in #' || c.name);
  end if;
  -- Alerts: the friend; everyone in the club for a post from the club; whoever was @'d; in a thread, whoever is already in it.
  -- Other channel messages only count up quietly. Someone @'d, or a post from the club, can ring again after ten minutes.
  insert into public.message_alerts as l (user_id, chat_id)
    select w.id, p_chat from (
      select case when c.a = me then c.b else c.a end as id where c.club_id is null
      union
      select m.user_id from public.club_members m where m.club_id = c.club_id and v_official and p_thread is null
      union
      select unnest(told)
      union
      select t.sender from public.messages t where c.club_id is not null and p_thread is not null and (t.id = p_thread or t.parent = p_thread) and t.gone_at is null) w
    where w.id is not null and w.id <> me and (v_official or public.shown_to(w.id, me)) and (c.club_id is null or public.can_read_chat(w.id, p_chat))
    on conflict (user_id, chat_id) do update set at = now(),
      pushed_at = case when (v_official or l.user_id = any (told)) and l.pushed_at < now() - interval '10 minutes' then null else l.pushed_at end;
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0057: codes made by a president only in a checked club.
create or replace function public.make_password_code(p_username text, p_club bigint default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid := public.account_of(p_username);
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
begin
  perform public.ready_or_stop();
  if p_club is null then
    perform public.owner_check();
  else
    perform 1 from public.clubs c where c.id = p_club for no key update;
    if public.my_role(p_club) is distinct from 'admin' or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = other)
       or public.is_blocked_between(me, other) or not public.club_checked(p_club) then
      return jsonb_build_object('ok', false);
    end if;
  end if;
  if other is null or other = me or exists (select 1 from public.staff s where s.user_id = other)
     or not exists (select 1 from public.profiles p where p.id = other and p.closed_at is null) then
    return jsonb_build_object('ok', false);
  end if;
  if not public.has_two_step(other) then
    return jsonb_build_object('ok', false, 'why', 'twostep');
  end if;
  if not public.safety_try('pwcode', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  for i in 0..9 loop
    -- Byte 6 holds the UUID's fixed version bits: skipped, as in the club's codes.
    v_code := v_code || substr(alphabet, (get_byte(bytes, case when i < 6 then i else i + 1 end) % 32) + 1, 1);
  end loop;
  insert into public.password_codes as t (user_id, code_hash, made_by, club_id) values (other, sha256(convert_to(v_code, 'UTF8')), me, p_club)
    on conflict (user_id) do update set code_hash = excluded.code_hash, made_by = excluded.made_by, club_id = excluded.club_id, made_at = now(), expires_at = now() + interval '1 day';
  insert into public.password_notices (user_id, by_club) values (other, p_club is not null);
  if p_club is null then
    insert into public.owner_actions (action, username) values ('made a new-password code for', public.name_of(other));
  else
    perform public.club_log(p_club, 'made a new-password code for ' || public.name_of(other));
  end if;
  return jsonb_build_object('ok', true, 'code', v_code);
end;
$$;

create or replace function public.use_password_code(p_email text, p_code text, p_password text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 40), '[^A-Za-z0-9]', '', 'g'));
  k record;
begin
  if char_length(coalesce(p_email, '')) not between 3 and 254 or char_length(coalesce(p_password, '')) < 10 or octet_length(p_password) > 72 then
    return false;
  end if;
  select t.* into k from public.password_codes t join auth.users u on u.id = t.user_id
    where lower(u.email) = lower(trim(p_email)) and t.expires_at > now() and t.code_hash = sha256(convert_to(v_code, 'UTF8')) limit 1 for update of t;
  if not found then
    return false;
  end if;
  if k.club_id is null then
    if not exists (select 1 from public.staff s where s.user_id = k.made_by and s.role = 'owner') then
      return false;
    end if;
  elsif not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = k.club_id and m.user_id = k.made_by and m.role = 'admin')
     or not exists (select 1 from public.club_members m where m.club_id = k.club_id and m.user_id = k.user_id)
     or public.is_blocked_between(k.made_by, k.user_id)
     or not exists (select 1 from public.clubs c where c.id = k.club_id and c.status = 'approved' and c.checked_at is not null) then
    return false;
  end if;
  if not public.has_two_step(k.user_id) or exists (select 1 from public.staff s where s.user_id = k.user_id) then
    return false;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = k.user_id;
  if not found then
    return false;
  end if;
  delete from auth.sessions s where s.user_id = k.user_id;
  delete from public.password_codes t where t.user_id = k.user_id;
  insert into public.password_notices (user_id, by_club, used) values (k.user_id, k.club_id is not null, true);
  return true;
end;
$$;

-- ---------- starting one ----------

-- For someone with an account. An adult's club runs at once; someone under 18 asks, and it opens when the owner has checked it.
create function public.start_club(p_name text)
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
  if (select count(*) from public.clubs c where c.asked_by = me and c.checked_at is null and c.status in ('pending', 'approved', 'paused')) >= 3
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

-- For our own server, after Cloudflare's robot check. Null when switched off, or when the day's are used up.
create function public.make_start_ticket()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'club_starts'), false) then
    return null;
  end if;
  perform pg_advisory_xact_lock(580058);
  delete from public.start_tickets t where t.made_at < now() - interval '1 day';
  if (select count(*) from public.start_tickets) >= 300 then
    return null;
  end if;
  v_code := upper(replace(gen_random_uuid()::text, '-', ''));
  insert into public.start_tickets (code) values (v_code);
  return v_code;
end;
$$;

-- As in 0057, and a ticket from the robot check opens one account.
create or replace function public.on_new_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(coalesce(new.raw_user_meta_data ->> 'invite', ''));
begin
  -- Only email accounts. (to_jsonb reads is_anonymous where Supabase has it, and finds nothing in CI's stand-in.)
  if coalesce(new.email, '') = '' or coalesce((to_jsonb(new) ->> 'is_anonymous')::boolean, false) then
    raise exception 'Skate Lodge accounts need an email.' using errcode = 'P0001';
  end if;
  if not public.signups_open() then
    perform 1 from public.invites i
      where i.code = v_code and i.email = lower(new.email) and i.used_at is null and i.expires_at > now()
      for update;
    if found then
      update public.invites set used_at = now(), used_by = new.id
        where invites.code = v_code and invites.email = lower(new.email) and invites.used_at is null;
    elsif v_code ~ '^[0-9A-F]{32}$' then
      update public.start_tickets t set used_at = now() where t.code = v_code and t.used_at is null and t.made_at > now() - interval '1 hour'
        and exists (select 1 from public.kill_switches k where k.name = 'club_starts' and k.enabled);
      if not found then
        raise exception 'Sign-ups aren''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
      end if;
    elsif not public.club_code_opens(v_code, new.id) then
      raise exception 'Sign-ups aren''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
    end if;
  end if;
  -- The profile (username and age answer) is made later, by the skater, after two-step sign-in: create_my_profile.
  return new;
end;
$$;

-- The club's own web page, so the owner can check it's them. Only the owner sees it.
create function public.set_club_page(p_club bigint, p_page text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text := trim(left(coalesce(p_page, ''), 300));
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or public.club_checked(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if v !~* '^https?://' then
    v := 'https://' || v;
  end if;
  v := regexp_replace(v, '^http://', 'https://', 'i');
  if char_length(v) > 200 or v !~ '^https://([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,24}(/[A-Za-z0-9._~/?=&%+@-]*)?$' then
    return jsonb_build_object('ok', false, 'why', 'page');
  end if;
  if not public.safety_try('sign', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  update public.clubs c set page = v where c.id = p_club;
  return jsonb_build_object('ok', true, 'page', v);
end;
$$;

-- ---------- joining one ----------

-- As in 0056, and it says when a club is checked, or not open yet to someone under 18.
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
    where k.code = upper(trim(coalesce(p_code, ''))) and k.expires_at > now() and k.used < k.most;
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

create function public.wait_for_club(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  perform public.ready_or_stop();
  r := public.see_club_link(p_code);
  if not coalesce((r ->> 'ok')::boolean and (r ->> 'wait')::boolean, false) then
    return jsonb_build_object('ok', false, 'why', coalesce(r ->> 'why', 'code'));
  end if;
  insert into public.club_waits (club_id, user_id) values ((r ->> 'id')::bigint, auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0057, and nobody under 18 until it's open to them.
create or replace function public.use_club_link(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  l record;
  boss uuid;
  held boolean := exists (select 1 from public.club_code_accounts h where h.user_id = auth.uid() and h.code = upper(trim(coalesce(p_code, ''))));
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select k.club_id into l from public.club_links k where k.code = upper(trim(coalesce(p_code, '')));
  if found then
    perform 1 from public.clubs c where c.id = l.club_id for no key update;
  end if;
  select k.*, c.name into l from public.club_links k join public.clubs c on c.id = k.club_id and c.status = 'approved'
    where k.code = upper(trim(coalesce(p_code, ''))) and k.expires_at > now() and (k.used < k.most or held);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  select m.user_id into boss from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = l.club_id and m.role = 'admin';
  if boss is null or public.is_blocked_between(me, boss) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  if public.my_role(l.club_id) is not null then
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
  end if;
  if not public.is_adult(me) and not public.club_open_young(l.club_id) then
    return jsonb_build_object('ok', false, 'why', 'young');
  end if;
  -- Asked already, or told no: the same answer, and nothing changes.
  if exists (select 1 from public.club_asks a where a.club_id = l.club_id and a.user_id = me) then
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  -- An account this code opened was counted then, and its place was kept.
  if held then
    delete from public.club_code_accounts h where h.user_id = me;
  else
    update public.club_links k set used = k.used + 1 where k.club_id = l.club_id;
  end if;
  if l.ask then
    insert into public.club_asks (club_id, user_id) values (l.club_id, me);
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  insert into public.club_members (club_id, user_id, role) values (l.club_id, me, 'skater');
  perform public.club_log(l.club_id, 'joined with the link');
  return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
end;
$$;

create or replace function public.use_club_invite(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  inv record;
  maker_role text;
  rank_of jsonb := '{"skater": 1, "coach": 2, "admin": 3}';
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- The club first, as in every change to one.
  perform 1 from public.clubs c where c.id = (select i.club_id from public.club_invites i where i.code = upper(trim(coalesce(p_code, '')))) for no key update;
  select i.*, c.name into inv from public.club_invites i join public.clubs c on c.id = i.club_id
    where i.code = upper(trim(coalesce(p_code, ''))) and i.used_at is null and i.expires_at > now() and c.status = 'approved'
    for update of i;
  if not found or inv.made_by = me or public.is_blocked_between(me, inv.made_by) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  -- The maker's role now, not when the invite was made: removed, left or paused, and the invite is no good.
  select m.role into maker_role from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
    where m.club_id = inv.club_id and m.user_id = inv.made_by;
  if maker_role is null or maker_role = 'skater' or (maker_role = 'coach' and inv.role <> 'skater') then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  if not public.is_adult(me) and not public.club_open_young(inv.club_id) then
    return jsonb_build_object('ok', false, 'why', 'young');
  end if;
  update public.club_invites set used_at = now(), used_by = me where code = inv.code;
  insert into public.club_members (club_id, user_id, role) values (inv.club_id, me, inv.role)
    on conflict (club_id, user_id) do update set role = case
      when (rank_of ->> excluded.role)::int > (rank_of ->> public.club_members.role)::int then excluded.role else public.club_members.role end;
  -- Only a coach's skater invite links a student; an admin's invite just adds a member.
  if inv.role = 'skater' and maker_role = 'coach' then
    insert into public.coach_links (coach, student, club_id) values (inv.made_by, me, inv.club_id) on conflict do nothing;
    insert into public.coach_shares (student, coach) values (me, inv.made_by) on conflict do nothing;
  end if;
  insert into public.club_history (club_id, actor, action)
    values (inv.club_id, public.name_of(me), 'joined as ' || inv.role || ', invited by ' || public.name_of(inv.made_by));
  return jsonb_build_object('ok', true, 'club', inv.name, 'id', inv.club_id, 'role', inv.role,
    'coach', case when inv.role = 'skater' and maker_role = 'coach' then public.name_of(inv.made_by) end);
end;
$$;

create or replace function public.decide_asks(p_club bigint, p_yes text[] default '{}', p_no text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_in text[];
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  with ok as (select a.user_id, p.username from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and p.username = any (p_yes) and p.username <> all (coalesce(p_no, '{}')) and not public.is_blocked_between(me, a.user_id)
        and (public.is_adult(a.user_id) or public.club_open_young(p_club))),
    ins as (insert into public.club_members (club_id, user_id, role) select p_club, ok.user_id, 'skater' from ok on conflict do nothing returning user_id)
  select array_agg(ok.username order by ok.username) into v_in from ok where ok.user_id in (select ins.user_id from ins);
  update public.club_asks a set no_at = now() from public.profiles p where p.id = a.user_id and a.club_id = p_club and a.no_at is null and p.username = any (p_no)
    and not public.is_blocked_between(me, a.user_id);
  if v_in is not null then
    perform public.club_log(p_club, 'let in ' || case when cardinality(v_in) > 1 then cardinality(v_in) || ' people: ' else '' end || array_to_string(v_in, ', '));
  end if;
  return jsonb_build_object('ok', true, 'n', coalesce(cardinality(v_in), 0));
end;
$$;

create or replace function public.my_clubs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role, 'title', m.title) order by c.name)
      from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid() and c.status = 'approved'), '[]'::jsonb),
    'paused', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name) from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid() and c.status = 'paused'), '[]'::jsonb),
    'waiting', coalesce((select jsonb_agg(c.name order by c.name) from public.club_asks a join public.clubs c on c.id = a.club_id and c.status = 'approved'
      where a.user_id = auth.uid() and not a.removed), '[]'::jsonb),
    'asked', (select case when c.status in ('pending', 'declined') then jsonb_build_object('name', c.name, 'status', c.status) end
      from public.clubs c where c.asked_by = auth.uid() order by c.asked_at desc limit 1));
end;
$$;

create or replace function public.club_roster(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := public.my_role(p_club);
begin
  perform public.ready_or_stop();
  if me is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'role', me,
    'name', (select c.name from public.clubs c where c.id = p_club),
    'checked', public.club_checked(p_club), 'grown', case when me = 'admin' then public.club_open_young(p_club) end,
    'page', case when me = 'admin' then (select c.page from public.clubs c where c.id = p_club) end,
    'general', (select x.id from public.chats x where x.club_id = p_club and x.main),
    'short', (select c.short_name from public.clubs c where c.id = p_club), 'logo', (select c.logo_at from public.clubs c where c.id = p_club),
    'members', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'role', m.role, 'title', m.title,
        'me', m.user_id = auth.uid(), 'my_coach', exists (select 1 from public.coach_links l where l.coach = m.user_id and l.student = auth.uid()))
        || case when me = 'admin' then jsonb_build_object('can_lock', m.can_lock) else '{}'::jsonb end
        order by m.role <> 'admin', m.title is null, (m.role = 'skater'), p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      where m.club_id = p_club and p.closed_at is null and (m.user_id = auth.uid() or not public.is_blocked_between(auth.uid(), m.user_id))), '[]'::jsonb),
    'link', case when me = 'admin' then (select jsonb_build_object('code', l.code, 'until', l.expires_at, 'most', l.most, 'used', case when public.club_checked(p_club) then l.used end, 'ask', l.ask)
      from public.club_links l where l.club_id = p_club and l.expires_at > now()) end,
    'asks', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'at', a.at) order by a.at, p.username)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(auth.uid(), a.user_id)), '[]'::jsonb) end,
    'history', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc)
        from (select * from public.club_history h where h.club_id = p_club order by h.at desc limit 50) h), '[]'::jsonb) end);
end;
$$;

-- As in 0057, and a club someone waited for is open to them.
create or replace function public.inbox_items(p_uid uuid)
returns table (key text, kind text, title text, detail text, day date)
language plpgsql
stable
set search_path = ''
as $$
declare
  items public.xp_item[] := public.all_items(p_uid);
  st jsonb := public.progress_state(p_uid, items);
begin
  if st is null then
    return;
  end if;
  return query
  with lv as (
    -- The day each level was reached, from each day's XP.
    select (d ->> 'day')::date as day, sum((d ->> 'xp')::integer) over (order by (d ->> 'day')::date) as total
    from jsonb_array_elements(st -> 'days') d
  ),
  levels as (
    -- XP to reach level n: 100 (n - 1) + 25 (n - 1)(n - 2), the sum of the approved level costs.
    select g.n as level, min(lv.day) as day
    from generate_series(2, 200) g(n) join lv on lv.total >= 100 * (g.n - 1) + 25 * (g.n - 1) * (g.n - 2)
    group by g.n
  ),
  stamps as (
    select t.rink_id, k.name, t.first_visit, row_number() over (order by t.first_visit, t.rink_id) as nth,
      count(*) over (partition by t.first_visit) as same_day
    from public.rink_stamps t join public.rinks k on k.id = t.rink_id where t.user_id = p_uid
  ),
  everything as (
    select 'stamp:' || s.rink_id as key, 'stamp' as kind, 'New stamp: ' || s.name as title,
           -- Two new rinks on one day have no order kept, so neither gets a number (bug hunt GAME-7).
           case when s.same_day > 1 then 'A new rink on your passport'
                else 'Your ' || s.nth || (case when s.nth % 100 between 11 and 13 then 'th' when s.nth % 10 = 1 then 'st' when s.nth % 10 = 2 then 'nd' when s.nth % 10 = 3 then 'rd' else 'th' end) || ' rink' end as detail,
           s.first_visit as day
    from stamps s
    union all select 'level:' || l.level, 'level', 'Level ' || l.level,
      case when l.level <= (select max(r.level) from public.level_rewards r) then 'See what it unlocks on the level road' else 'More rewards are coming' end, l.day from levels l
    union all select 'badge:' || (b ->> 'id'), 'badge', 'Badge: ' || (b ->> 'name'), b ->> 'text', (b ->> 'earned')::date
      from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null
    union all select 'ring:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD'), 'ring', 'Goal ring closed', 'Week of ' || to_char(date_trunc('week', r.v::date), 'FMMonth FMDD'), r.v::date
      from jsonb_array_elements_text(st -> 'ring_days') as r(v)
    union all select 'challenge:' || i.ref, 'challenge', 'Challenge done: ' || (i.parts ->> 'title'), '25 XP', i.day
      from unnest(items) i where i.kind = 'challenge'
    -- A session you picked changed (0017): what, and where the change came from, never who.
    union all select 'ice:' || a.what || ':' || c.id, 'ice',
      case when a.what = 'undone' and c.action = 'add' then 'Removed: ' || public.kind_words(c.kind)
           when a.what = 'undone' then 'Back as it was: ' || public.kind_words(c.kind)
           when c.action = 'cancel' then 'Cancelled: ' || public.kind_words(c.kind)
           when c.action = 'move' then 'Your ' || public.kind_words(c.kind) || ' changed'
           else 'New: ' || public.kind_words(c.kind) end,
      k.name || ' · ' || case when a.what = 'undone' and c.before is not null
                                then public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time)
                              when a.what = 'undone' or c.action = 'cancel' then public.when_words(c.day, c.start_time, c.end_time)
                              else 'now ' || public.when_words(c.day, c.start_time, c.end_time)
                                   || coalesce(' (was ' || public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time) || ')', '') end
        || ' · ' || case when a.what = 'undone' then 'A change was undone'
                         when c.how = 'skaters' then 'Confirmed by 2 skaters'
                         when c.how = 'coach' then 'Confirmed by a coach'
                         else 'Changed by a coach' end,
      (a.at at time zone 'America/Los_Angeles')::date
      from public.schedule_alerts a join public.session_changes c on c.id = a.change_id join public.rinks k on k.id = c.rink_id
      where a.user_id = p_uid
    -- Your own change went live: how many it reached, and the token.
    union all select 'kept:' || c.id, 'kept', 'Your change went live',
      k.name || ' · ' || concat_ws(' ',
        case when c.reach >= 3 then 'It reached ' || c.reach || ' skaters who count themselves.' end,
        case when exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'You earned a Fresh Ice token.' end,
        case when c.reach < 3 and not exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'Thanks for keeping it right.' end),
      (c.live_at at time zone 'America/Los_Angeles')::date
      from public.session_changes c join public.rinks k on k.id = c.rink_id
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong'
    -- A code for a new password was made for you, or used (0057).
    union all select 'password:' || w.id, 'password',
      case when w.used then 'Your password was changed with a code' else 'A new-password code was made for you' end,
      case when w.used then 'If that wasn''t you, tell Skate Lodge.' when w.by_club then 'By your club''s president. If you didn''t ask, tell Skate Lodge.' else 'By Skate Lodge. If you didn''t ask, tell us.' end,
      (w.at at time zone 'America/Los_Angeles')::date
      from public.password_notices w where w.user_id = p_uid
    union all select 'club:' || c.id, 'club', c.name || ' is ready', 'Open its link again to ask to join.', (c.open_at at time zone 'America/Los_Angeles')::date
      from public.club_waits w join public.clubs c on c.id = w.club_id and c.status = 'approved' and c.open_at is not null
      where w.user_id = p_uid and public.club_open_young(c.id)
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

-- ---------- the owner ----------

-- As in 0055: a club the owner approves is checked, and someone under 18 may be its president.
create or replace function public.decide_club(p_id bigint, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c record;
begin
  perform public.owner_check();
  select * into c from public.clubs where id = p_id and status = 'pending' for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) and public.club_name_taken(c.name, p_id) then
    return jsonb_build_object('ok', false, 'why', 'taken');
  end if;
  if coalesce(p_yes, false) and c.asked_by is not null then
    update public.clubs set status = 'approved', checked_at = now(), grown = grown or not public.is_adult(c.asked_by) where id = p_id;
    insert into public.club_members (club_id, user_id, role) values (p_id, c.asked_by, 'admin');
    insert into public.club_history (club_id, actor, action) values (p_id, 'Skate Lodge', 'approved the club, with ' || public.name_of(c.asked_by) || ' as its president');
  else
    update public.clubs set status = 'declined' where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0055, with what the owner needs to check a new one, and paused ones too.
create or replace function public.owner_clubs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'open_small', c.open_small,
      'checked', c.checked_at is not null, 'paused', c.status = 'paused', 'page', c.page, 'at', c.asked_at, 'by', public.name_of(c.asked_by),
      'waiting', (select count(*) from public.club_waits w where w.club_id = c.id),
      'members', (select count(*) from public.club_members m where m.club_id = c.id),
      'president', (select public.name_of(m.user_id) from public.club_members m where m.club_id = c.id and m.role = 'admin')) order by lower(c.name), c.id)
    from public.clubs c where c.status in ('approved', 'paused')), '[]'::jsonb);
end;
$$;

-- As in 0055, and whoever waits is told when this opens the club.
create or replace function public.owner_small_club(p_club bigint, p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  if p_on is null or not exists (select 1 from public.clubs c where c.id = p_club and c.status = 'approved') then
    return jsonb_build_object('ok', false);
  end if;
  update public.clubs c set open_small = p_on where c.id = p_club and c.open_small <> p_on;
  if found then
    perform public.tend_club(p_club);
    insert into public.club_history (club_id, actor, action) values (p_club, 'Skate Lodge', case when p_on then 'opened the channels from the first member' else 'set the channels to need four members' end);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0055, and a paused club can be left too.
create or replace function public.leave_club(p_club bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  perform public.ready_or_stop();
  -- The club first, before asking who runs it, so a hand-over at the same moment can't be missed.
  perform 1 from public.clubs c where c.id = p_club for no key update;
  select m.role into v_role from public.club_members m join public.clubs c on c.id = m.club_id and c.status in ('approved', 'paused') where m.club_id = p_club and m.user_id = auth.uid();
  if v_role is null then
    return jsonb_build_object('ok', false);
  end if;
  -- (second look, 2026-12-05)
  if v_role = 'admin'
     -- Someone paused, or hidden by a block, can't be handed the club or seen on its page, so they never keep the president in.
     and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
                 where m.club_id = p_club and m.user_id <> auth.uid() and not public.is_blocked_between(auth.uid(), m.user_id))
     and not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
                     where m.club_id = p_club and m.user_id <> auth.uid() and m.role = 'admin') then
    return jsonb_build_object('ok', false, 'why', 'You''re this club''s president. Make another member the president first (tap ⋯ beside their name), or remove the other members, then leave.');
  end if;
  perform public.club_log(p_club, 'left the club');
  perform public.unlink_in_club(p_club, auth.uid());
  -- Unused invites go with their maker (bug hunt SOC-1).
  delete from public.club_invites i where i.club_id = p_club and i.made_by = auth.uid() and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Taking the mark away from a club with anyone under 18 in it pauses it too: an unchecked club that's open is for adults only.
create function public.owner_check_club(p_club bigint, p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  perform pg_advisory_xact_lock(580060); -- two clubs of one name, checked at the same moment
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if p_on and exists (select 1 from public.clubs c where c.id = p_club and public.club_name_taken(c.name, c.id)) then
    return jsonb_build_object('ok', false, 'why', 'taken');
  end if;
  update public.clubs c set checked_at = case when p_on then now() end, status = case when not p_on and public.club_has_young(p_club) then 'paused' else c.status end
    where c.id = p_club and c.status in ('approved', 'paused') and p_on is not null and (c.checked_at is null) = p_on;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  perform public.tend_club(p_club);
  if not p_on then
    delete from public.password_codes k where k.club_id = p_club;
  end if;
  insert into public.club_history (club_id, actor, action) values (p_club, 'Skate Lodge', case when p_on then 'checked the club' else 'took the checked mark away' end);
  return jsonb_build_object('ok', true);
end;
$$;

-- Hidden from everyone in it, and its link stops, until it's undone: every part of a club asks for status 'approved'.
create function public.owner_pause_club(p_club bigint, p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not p_on and not public.club_checked(p_club) and public.club_has_young(p_club) then
    return jsonb_build_object('ok', false, 'why', 'young');
  end if;
  if p_on then
    delete from public.password_codes k where k.club_id = p_club;
  end if;
  update public.clubs c set status = case when p_on then 'paused' else 'approved' end where c.id = p_club and c.status = case when p_on then 'approved' else 'paused' end and p_on is not null;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.club_history (club_id, actor, action) values (p_club, 'Skate Lodge', case when p_on then 'paused the club' else 'opened the club again' end);
  return jsonb_build_object('ok', true);
end;
$$;

-- The owner's alert, sent by our server (api/push.js): new clubs, and clubs someone under 18 waits for. The name of one, or a count,
-- once each, and at most every ten minutes.
create function public.push_due_clubs()
returns table (endpoint text, p256dh text, auth text, what text, n integer, club text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_new text[] := '{}';
  v_wait text[] := '{}';
begin
  if not public.push_on() or not exists (select 1 from public.owner_phones()) then
    return;
  end if;
  perform pg_advisory_xact_lock(580059);
  perform 1 from public.clubs c where (c.told_at is null or c.wait_told_at is null) and c.checked_at is null and c.status in ('pending', 'approved') order by c.id for no key update;
  if not exists (select 1 from public.clubs c where c.told_at > now() - interval '10 minutes') then
    with told as (update public.clubs c set told_at = now() where c.told_at is null and c.checked_at is null and c.status in ('pending', 'approved') returning c.name)
      select coalesce(array_agg(t.name), '{}') into v_new from told t;
  end if;
  if not exists (select 1 from public.clubs c where c.wait_told_at > now() - interval '10 minutes') then
    with told as (update public.clubs c set wait_told_at = now() where c.wait_told_at is null and c.checked_at is null and c.status = 'approved'
        and exists (select 1 from public.club_waits w where w.club_id = c.id) returning c.name)
      select coalesce(array_agg(t.name), '{}') into v_wait from told t;
  end if;
  return query select o.endpoint, o.p256dh, o.auth, x.what, cardinality(x.names), case when cardinality(x.names) = 1 then x.names[1] end from public.owner_phones() o
    cross join (values ('new_clubs', v_new), ('waiting_clubs', v_wait)) x(what, names) where cardinality(x.names) > 0;
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.is_adult(uuid), public.club_checked(bigint), public.club_open_young(bigint), public.club_has_young(bigint), public.club_name_taken(text, bigint), public.tend_club(bigint), public.on_member_age(),
  public.on_member_grown(), public.make_start_ticket(), public.push_due_clubs() from public, anon, authenticated;
grant execute on function public.make_start_ticket(), public.push_due_clubs() to service_role;
revoke execute on function public.start_club(text), public.set_club_page(bigint, text), public.wait_for_club(text), public.owner_check_club(bigint, boolean),
  public.owner_pause_club(bigint, boolean) from public, anon;
grant execute on function public.start_club(text), public.set_club_page(bigint, text), public.wait_for_club(text), public.owner_check_club(bigint, boolean),
  public.owner_pause_club(bigint, boolean) to authenticated;
