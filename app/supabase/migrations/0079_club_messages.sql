-- Messaging someone in your club (the owner, 2026-12-24: "Adults in my club"). Run after 0078.
--
-- 1. Two clubmates who are both 18 or over can message each other without being friends first. Everyone else is as before:
--    friends, both 18 or over or both under. Under 18 is never reached this way, and never by an adult.
-- 2. A switch, "Clubmates can message me", on to start with. Off, nobody who isn't a friend can write to you, or you to them.
-- 3. club_people: the list behind Club members on Messages. It never marks who can't be written to: that would point out who
--    is under 18. Trying is answered, one sentence for every reason, and counted (review, 2026-12-24).
-- 4. my_chats lists a clubmate once there are words between you, and how many people are in each club.
--
-- A chat between clubmates ends as one between friends does: a block, leaving the club, or removing a friend. Pressing Direct
-- message opens it again if it's still allowed, but not for someone who was removed or blocked: only the other can (closed_to).
-- Nothing about channels changes. Safe to run twice.

alter table public.profiles add column if not exists club_messages boolean not null default true;

-- Who can't open an ended chat again: the one who was removed or blocked. Chats that had ended before this file stay closed to
-- both, since who ended them wasn't kept. Becoming friends opens it for both, as it did.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chats' and column_name = 'closed_to') then
    alter table public.chats add column closed_to uuid[];
    update public.chats c set closed_to = array[c.a, c.b] where c.club_id is null and c.ended_at is not null and not public.are_friends(c.a, c.b);
  end if;
end;
$$;

alter table public.safety_tries drop constraint if exists safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode', 'clipstart', 'life', 'fundraiser', 'date', 'order', 'orderpic', 'hours', 'approve', 'show', 'showstart', 'showwatch', 'showopen', 'dm'));

-- ---------- who may write to whom ----------

-- Two people, both 18 or over, in the same club now.
create or replace function public.club_pair(x uuid, y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_adult(x) and public.is_adult(y) and exists (select 1 from public.club_members m
    join public.club_members o on o.club_id = m.club_id and o.user_id = y
    join public.clubs k on k.id = m.club_id and k.status = 'approved' where m.user_id = x);
$$;

-- A club two people share: the page asks club_names() for what a clubmate is called there.
create or replace function public.shared_club(x uuid, y uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select min(m.club_id) from public.club_members m join public.club_members o on o.club_id = m.club_id and o.user_id = y
    join public.clubs k on k.id = m.club_id and k.status = 'approved' where m.user_id = x;
$$;

-- Friends: both 18 or over, or both under. Clubmates: both 18 or over, and neither has turned it off. Never across a block or
-- with a paused account.
create or replace function public.can_dm(x uuid, y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select x <> y and not public.is_blocked_between(x, y)
    and (select count(*) = 2 and count(distinct p.age_band = '18+') = 1 and bool_and(p.closed_at is null)
        and (public.are_friends(x, y) or (bool_and(p.club_messages) and public.club_pair(x, y)))
      from public.profiles p where p.id in (x, y));
$$;

create or replace function public.can_read_chat(p_uid uuid, p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.chats c where c.id = p_chat and (
    (p_uid in (c.a, c.b) and c.ended_at is null and (public.are_friends(c.a, c.b) or public.club_pair(c.a, c.b)) and not public.is_blocked_between(c.a, c.b)
      and not exists (select 1 from public.profiles p where p.id in (c.a, c.b) and p.closed_at is not null))
    or exists (select 1 from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved'
      where m.club_id = c.club_id and m.user_id = p_uid and c.ended_at is null
        and (not c.locked or exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = p_uid)))));
$$;

create or replace function public.can_write_chat(p_uid uuid, p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_read_chat(p_uid, p_chat) and exists (select 1 from public.chats c where c.id = p_chat and case
    when c.club_id is null then
      public.can_dm(c.a, c.b)
    else public.channel_big_enough(p_chat) end);
$$;

-- ---------- when it ends ----------

-- Reading now goes by whether a chat has ended, so no friends' chat may be marked ended by mistake.
update public.chats c set ended_at = null where c.ended_at is not null and c.club_id is null and public.are_friends(c.a, c.b);

-- As in 0054, and it keeps who was removed.
create or replace function public.on_friends_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.chats c set ended_at = now(), closed_to = case auth.uid() when c.a then array[c.b] when c.b then array[c.a] end
      where c.a = old.a and c.b = old.b and c.ended_at is null;
    delete from public.message_alerts m using public.chats c where c.a = old.a and c.b = old.b and m.chat_id = c.id;
    return old;
  end if;
  update public.chats c set ended_at = null, closed_to = null where c.a = new.a and c.b = new.b;
  return new;
end;
$$;

-- Someone you removed can't write to you as a clubmate until you write first, with a chat between you or not, and in a club you
-- share now or later. Kept as an ended chat, so it goes after 60 days like any other.
create or replace function public.remove_friend(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  delete from public.friends f where f.a = least(auth.uid(), other) and f.b = greatest(auth.uid(), other);
  if found and public.is_adult(auth.uid()) and public.is_adult(other) then
    insert into public.chats (a, b, ended_at, closed_to) values (least(auth.uid(), other), greatest(auth.uid(), other), now(), array[other]) on conflict (a, b) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- A block: closed, and once it's lifted, not opened by the one who was blocked, with a chat between you before or not.
create or replace function public.on_block_dm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chats c set ended_at = coalesce(c.ended_at, now()), closed_to = (select array_agg(distinct x) from unnest(coalesce(c.closed_to, '{}') || new.blocked) x)
    where c.a = least(new.user_id, new.blocked) and c.b = greatest(new.user_id, new.blocked);
  if not found and public.is_adult(new.user_id) and public.is_adult(new.blocked) then
    insert into public.chats (a, b, ended_at, closed_to) values (least(new.user_id, new.blocked), greatest(new.user_id, new.blocked), now(), array[new.blocked]) on conflict (a, b) do nothing;
  end if;
  delete from public.message_alerts l using public.chats c where c.a = least(new.user_id, new.blocked) and c.b = greatest(new.user_id, new.blocked) and l.chat_id = c.id;
  return null;
end;
$$;
drop trigger if exists on_block_dm on public.blocks;
create trigger on_block_dm after insert on public.blocks for each row execute function public.on_block_dm();

-- Leaving a club, or being removed from it. As in 0056, but the chats with clubmates are held in the same go as the locked
-- channels, in one order, so it never waits in a ring with a message being deleted from both kinds.
create or replace function public.on_member_chats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform 1 from public.chats c where (c.club_id = old.club_id and exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = old.user_id))
        or (c.club_id is null and c.ended_at is null and (c.a = old.user_id or c.b = old.user_id) and not public.are_friends(c.a, c.b))
      order by c.id for no key update;
    delete from public.chat_people q using public.chats c where c.club_id = old.club_id and q.chat_id = c.id and q.user_id = old.user_id;
    update public.chat_reads h set left_at = coalesce(h.left_at, now()) from public.chats c where c.club_id = old.club_id and h.chat_id = c.id and h.user_id = old.user_id;
    delete from public.message_alerts l using public.chats c where c.club_id = old.club_id and l.chat_id = c.id and l.user_id = old.user_id;
    -- Asked again now they're held: someone who became a friend meanwhile keeps the chat.
    with gone as (update public.chats c set ended_at = now() where c.club_id is null and c.ended_at is null and (c.a = old.user_id or c.b = old.user_id)
        and not public.are_friends(c.a, c.b) and not public.club_pair(c.a, c.b) returning c.id)
      delete from public.message_alerts l using gone where l.chat_id = gone.id;
  else
    update public.chat_reads h set left_at = null from public.chats c where c.club_id = new.club_id and not c.locked and h.chat_id = c.id and h.user_id = new.user_id;
    delete from public.club_asks a where a.club_id = new.club_id and a.user_id = new.user_id;
  end if;
  return null;
end;
$$;

-- Once a day, as in 0056. Two people no longer friends or clubmates, whose chat nothing ended (both left a club in the same
-- moment, or their club is paused), have it ended here, so it goes after 60 days too. If the club comes back, Direct message
-- opens it again. A chat between friends is never deleted.
create or replace function public.tidy_messages()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.chats c set ended_at = now() where c.club_id is null and c.ended_at is null and not public.are_friends(c.a, c.b) and not public.club_pair(c.a, c.b);
  delete from public.chats c where c.ended_at < now() - case when c.club_id is null then interval '60 days' else interval '14 days' end
    and (c.club_id is not null or not public.are_friends(c.a, c.b));
  delete from public.chat_reads h where h.left_at < now() - interval '14 days';
  update public.messages m set body = null, fwd = null, photo = false where m.gone_at < now() - interval '14 days' and (m.body is not null or m.fwd is not null or m.photo);
  -- A photo goes with its message, unless a report still holds it.
  delete from public.message_photos f where not exists (select 1 from public.messages m where m.id = f.id and m.photo)
    and not exists (select 1 from public.message_reports r where jsonb_path_exists(r.items, '$[*].**.id ? (@ == $i)', jsonb_build_object('i', f.id::text)));
  delete from public.kept_photos k where k.kept_at < now() - interval '13 months';
  delete from public.club_links l where l.expires_at < now();
  delete from public.club_asks a where coalesce(a.no_at, a.at) < now() - interval '30 days' and not a.removed;
$$;

-- ---------- opening one ----------

create or replace function public.chat_with(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid := public.account_of(p_username);
  v bigint;
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"ok": false, "why": "off"}'::jsonb;
  end if;
  -- One that's open already, even if one of you has switched clubmates off since: what was written can still be read.
  select c.id into v from public.chats c where c.a = least(me, other) and c.b = greatest(me, other) and other is not null and public.can_read_chat(me, c.id);
  if v is not null then
    return jsonb_build_object('ok', true, 'chat', v);
  end if;
  if public.are_friends(me, other) then
    -- An adult and someone under 18 never get a chat at all.
    if (select count(distinct p.age_band = '18+') from public.profiles p where p.id in (me, other)) <> 1 then
      return jsonb_build_object('ok', false, 'why', 'ages');
    end if;
    -- Still friends, and held so until the chat is made.
    perform 1 from public.friends f where f.a = least(me, other) and f.b = greatest(me, other) for key share;
    if not found or not public.can_dm(me, other) then
      return jsonb_build_object('ok', false);
    end if;
    insert into public.chats (a, b) values (least(me, other), greatest(me, other)) on conflict (a, b) do update set ended_at = null, closed_to = null returning id into v;
    return jsonb_build_object('ok', true, 'chat', v);
  end if;
  -- Anyone else: 20 tries a day, the refused ones too, so a club can't be gone through name by name. One answer for everyone who
  -- can't be written to: not a clubmate, under 18, switched off, blocked, paused, or they removed you.
  if not public.safety_try('dm', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if other is null or other = me or not public.can_dm(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  perform public.hold_pair(me, other);
  perform 1 from public.club_members m where m.user_id in (me, other) order by m.club_id, m.user_id for key share;
  if not found or not public.can_dm(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.chats as c (a, b) values (least(me, other), greatest(me, other))
    on conflict (a, b) do update set ended_at = null, closed_to = null where me <> all (coalesce(c.closed_to, '{}')) returning c.id into v;
  return case when v is null then jsonb_build_object('ok', false) else jsonb_build_object('ok', true, 'chat', v) end;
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
    if not found then
      perform 1 from public.club_members m where m.user_id in (c.a, c.b) order by m.club_id, m.user_id for key share;
    end if;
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

-- ---------- reading, the list, and someone's page ----------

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
      'with', (select p.username from public.profiles p where p.id = case when c.a = me then c.b else c.a end and c.club_id is null),
      -- Between clubmates who aren't friends: a club they share.
      'mate', case when c.club_id is null and not public.are_friends(c.a, c.b) then public.shared_club(c.a, c.b) end),
    'root', (select public.message_seen(me, m, hide) from public.messages m where m.id = p_thread),
    'last', top,
    'threads', case when p_thread is null and p_before is null then
      coalesce((select jsonb_agg(jsonb_build_object('id', t.root, 'n', t.n)) from (select * from public.new_in_threads(me, p_chat, hide) limit 5) t), '[]'::jsonb) else '[]'::jsonb end,
    'messages', coalesce((select jsonb_agg(public.message_seen(me, m, hide) order by m.seq) from public.messages m where m.id = any (ids[1:50])), '[]'::jsonb),
    -- The pictures of whoever is on the page, and of the person you're writing with, before anything is written too.
    'people', coalesce((select jsonb_object_agg(p.username, jsonb_build_object('colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing))
      from public.profiles p where p.id <> all (hide) and (p.id in (c.a, c.b) or p.id in (
        select m.sender from public.messages m where (m.id = any (ids[1:50]) or m.parent = any (ids[1:50]) or m.id = p_thread) and m.gone_at is null and not m.official))), '{}'::jsonb));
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
        'open_small', k.open_small, 'people', (select count(*) from public.club_members o join public.profiles p on p.id = o.user_id and p.closed_at is null where o.club_id = k.id and (o.user_id <> all (hide) or (m.role = 'admin' and (o.board or o.purchaser)))),
        'channels', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'main', c.main, 'locked', c.locked,
            'can_write', public.channel_big_enough(c.id), 'new', public.new_in_chat(me, c.id, coalesce(q.since, m.since), hide)) order by c.locked, c.main desc, c.name, c.id)
          from public.chats c left join public.chat_people q on q.chat_id = c.id and q.user_id = me
          where c.club_id = k.id and c.ended_at is null and (not c.locked or q.user_id is not null)), '[]'::jsonb)) order by k.name)
      from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved'
      where m.user_id = me), '[]'::jsonb),
    'friends', coalesce((select jsonb_agg(z.who order by z.at desc nulls last, z.name) from (
      select l.at, p.username as name, jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'on', public.online_step(p.id), 'chat', c.id, 'can_write', (p.age_band = '18+') = grown, 'last', l.at,
        'new', case when c.id is null then 0 else public.new_in_chat(me, c.id, '-infinity', hide) end) as who
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      left join public.chats c on c.a = f.a and c.b = f.b and c.ended_at is null
      left join lateral (select x.at from public.messages x where x.chat_id = c.id and x.gone_at is null order by x.seq desc limit 1) l on true
      where (f.a = me or f.b = me) and p.id <> all (hide)
      union all
      -- A clubmate who isn't a friend, once there are words between you. "club" is one you share; whether they're on is for friends.
      select l.at, p.username, jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'on', null, 'club', public.shared_club(me, p.id),
        'chat', c.id, 'can_write', public.can_dm(me, p.id), 'last', l.at, 'new', public.new_in_chat(me, c.id, '-infinity', hide))
      from public.chats c join public.profiles p on p.id = case when c.a = me then c.b else c.a end
      cross join lateral (select x.at from public.messages x where x.chat_id = c.id and x.gone_at is null order by x.seq desc limit 1) l
      where (c.a = me or c.b = me) and p.id <> all (hide) and not public.are_friends(c.a, c.b) and public.can_read_chat(me, c.id)) z), '[]'::jsonb),
    -- Chats that closed with words from the other person in them: nobody can read them, but they can still be reported.
    'closed', coalesce((select jsonb_agg(p.username order by p.username) from public.chats c
      join public.profiles p on p.id = case when c.a = me then c.b else c.a end
      where (c.a = me or c.b = me) and (p.id = any (hide) or not public.can_read_chat(me, c.id))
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
    -- For a clubmate it says only that you may try (club_people).
    'can_message', public.messages_on() and case when public.are_friends(me, other) then public.can_dm(me, other)
      else (select q.age_band = '18+' and q.club_messages from public.profiles q where q.id = me) end,
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

-- ---------- the list behind Club members ----------

-- Who is in the club, as its own page shows them. can_message: a friend you can write to, and for everyone else the same
-- answer, whether you may try at all (18 or over, with your own switch on). Who is under 18 or has switched it off isn't said.
create or replace function public.club_people(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mine text;
  may boolean;
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"ok": false, "why": "off"}'::jsonb;
  end if;
  mine := public.my_role(p_club);
  if mine is null then
    return jsonb_build_object('ok', false);
  end if;
  -- The caller's own switch. Under 18 there is none: only friends can write to them.
  select case when p.age_band = '18+' then p.club_messages end into may from public.profiles p where p.id = me;
  return jsonb_build_object('ok', true, 'name', (select k.name from public.clubs k where k.id = p_club), 'open', may,
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'role', m.role, 'title', m.title, 'me', m.user_id = me, 'friend', public.are_friends(me, m.user_id),
        'can_message', m.user_id <> me and case when public.are_friends(me, m.user_id) then public.can_dm(me, m.user_id) else coalesce(may, false) end)
        order by m.role <> 'admin', m.title is null, m.role = 'skater', p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      -- The president sees who is on the board across a block too, as on the club's page: leaving them out would say who blocked whom.
      where m.club_id = p_club and p.closed_at is null and (m.user_id = me or (mine = 'admin' and (m.board or m.purchaser)) or not public.is_blocked_between(me, m.user_id))), '[]'::jsonb));
end;
$$;

create or replace function public.set_club_messages(p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  update public.profiles p set club_messages = p_on where p.id = auth.uid() and p.age_band = '18+' and p_on is not null;
  return case when found then jsonb_build_object('ok', true, 'open', p_on) else jsonb_build_object('ok', false) end;
end;
$$;

revoke execute on function public.club_pair(uuid, uuid), public.shared_club(uuid, uuid), public.can_dm(uuid, uuid), public.on_block_dm() from public, anon, authenticated;
revoke execute on function public.club_people(bigint), public.set_club_messages(boolean) from public, anon;
grant execute on function public.club_people(bigint) to authenticated;
grant execute on function public.set_club_messages(boolean) to authenticated;
