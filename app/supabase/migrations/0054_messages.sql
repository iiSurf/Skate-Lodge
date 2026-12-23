-- Messages (the owner, 2026-12-22; the plan and "What could a stranger do with this?" are in MESSAGES.md; drawn in
-- design/messages.jpg, approved the same day): chats between two friends, and channels in a club. Run after 0053.
--
-- The words arrive here already locked by our server (api/messages.js) with a key that is never in the database. These
-- functions decide who may read, write, react, forward and report; the page and the server only ask. Every one runs as the
-- skater who is asking, so a changed number in a request gets nothing.

insert into public.kill_switches (name, enabled) values ('messages', true) on conflict (name) do nothing;

-- ---------- tables ----------

create table public.chats (
  id bigint generated always as identity primary key,
  -- Between two friends: a and b, the smaller id first. A channel: its club and name.
  a uuid references auth.users on delete cascade,
  b uuid references auth.users on delete cascade,
  club_id bigint references public.clubs on delete cascade,
  name text check (name ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(name) between 2 and 24),
  admins_only boolean not null default false,
  -- Goes up with every change (a message, a reaction, a deletion), so an open page can ask "anything new?" cheaply.
  stamp bigint not null default 0,
  -- When the friendship ended, or an admin deleted the channel. It is closed to everyone at once, and gone from the
  -- database 60 days later (a channel: 14), so what was written in it can still be reported.
  ended_at timestamptz,
  made_at timestamptz not null default now(),
  check ((a is not null and b is not null and a < b and club_id is null and name is null and not admins_only)
      or (a is null and b is null and club_id is not null and name is not null)),
  unique (a, b)
);
create unique index chats_channel on public.chats (club_id, name) where ended_at is null;
create index chats_b on public.chats (b);

create table public.messages (
  id uuid primary key,
  seq bigint generated always as identity unique,
  chat_id bigint not null references public.chats on delete cascade,
  -- Null once the account is gone; the words go with it (on_message_writer_gone).
  sender uuid references auth.users on delete set null,
  at timestamptz not null default clock_timestamp(),
  -- Locked: "1.<which key>.<letters>". A deleted message shows to nobody, and its words are wiped 14 days later: until then
  -- the person it was sent to can still report it.
  body text check (body ~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' and char_length(body) between 40 and 12000),
  -- The message this replies to, in the same chat. Threads are one deep.
  parent uuid references public.messages on delete cascade,
  -- A channel message shown again here. Its words are never copied: when it is deleted, they go here too.
  fwd uuid references public.messages on delete set null,
  forwarded boolean not null default false,
  gone_at timestamptz
);
create index messages_chat on public.messages (chat_id, seq desc);
create index messages_top on public.messages (chat_id, seq desc) where parent is null;
create index messages_gone on public.messages (gone_at) where gone_at is not null and (body is not null or fwd is not null);
create index messages_parent on public.messages (parent, seq) where parent is not null;
create index messages_fwd on public.messages (fwd) where fwd is not null;
create index messages_sender on public.messages (sender, at desc);

create table public.message_reactions (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (emoji in ('up', 'heart', 'laugh', 'party', 'skate', 'fire')),
  primary key (message_id, user_id, emoji)
);
create index message_reactions_user on public.message_reactions (user_id);

-- How far each person has read. Only theirs to see: nobody is told that a message was read.
create table public.chat_reads (
  chat_id bigint not null references public.chats on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  seq bigint not null default 0,
  -- When they left the club or were removed: what they had seen by then can be reported for 14 days, nothing after it.
  left_at timestamptz,
  primary key (chat_id, user_id)
);
create index chat_reads_user on public.chat_reads (user_id);
create table public.thread_reads (
  root uuid not null references public.messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  seq bigint not null default 0,
  primary key (root, user_id)
);
create index thread_reads_user on public.thread_reads (user_id);

-- One alert waiting for each chat until it's read, so a busy chat buzzes a phone once.
create table public.message_alerts (
  user_id uuid not null references auth.users on delete cascade,
  chat_id bigint not null references public.chats on delete cascade,
  at timestamptz not null default now(),
  pushed_at timestamptz,
  primary key (user_id, chat_id)
);
create index message_alerts_due on public.message_alerts (at) where pushed_at is null;
alter table public.push_sends add column messages integer not null default 0 check (messages between 0 and 1000);

-- What a report holds: the messages as they were (still locked), so deleting one afterwards doesn't hide it. Goes with the
-- account report it belongs to: dismissed together, deleted together.
create table public.message_reports (
  reporter uuid not null,
  reported uuid not null,
  at timestamptz not null default now(),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 60),
  primary key (reporter, reported),
  foreign key (reporter, reported) references public.account_reports (reporter, reported) on delete cascade
);
create index message_reports_reported on public.message_reports (reported);

alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.chat_reads enable row level security;
alter table public.thread_reads enable row level security;
alter table public.message_alerts enable row level security;
alter table public.message_reports enable row level security;
revoke all on public.chats, public.messages, public.message_reactions, public.chat_reads, public.thread_reads, public.message_alerts, public.message_reports
  from public, anon, authenticated;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel'));

-- An account deleted: its words go, and its place in a thread stays empty so other people's replies still make sense.
create function public.on_message_writer_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.body := null;
  new.fwd := null;
  new.gone_at := coalesce(old.gone_at, now());
  return new;
end;
$$;
create trigger on_message_writer_gone before update of sender on public.messages for each row
  when (old.sender is not null and new.sender is null) execute function public.on_message_writer_gone();

-- And from reports about other people, where it was one of the messages before.
create function public.on_profile_gone_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.message_reports r where jsonb_path_exists(r.items, '$[*].**.uid ? (@ == $u)', jsonb_build_object('u', old.id))
    and not exists (select 1 from jsonb_array_elements(r.items) i where i ->> 'uid' is distinct from old.id::text);
  update public.message_reports r set items = (select jsonb_agg(case when i -> 'forwarded' ->> 'uid' = old.id::text then i || '{"forwarded": null}' else i end order by n)
      from jsonb_array_elements(r.items) with ordinality e(i, n) where i ->> 'uid' is distinct from old.id::text)
    where jsonb_path_exists(r.items, '$[*].**.uid ? (@ == $u)', jsonb_build_object('u', old.id));
  return null;
end;
$$;
create trigger on_profile_gone_reports after delete on public.profiles for each row execute function public.on_profile_gone_reports();

-- A friendship's end closes the chat; being friends again opens it.
create function public.on_friends_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.chats c set ended_at = now() where c.a = old.a and c.b = old.b and c.ended_at is null;
    delete from public.message_alerts m using public.chats c where c.a = old.a and c.b = old.b and m.chat_id = c.id;
    return old;
  end if;
  update public.chats c set ended_at = null where c.a = new.a and c.b = new.b;
  return new;
end;
$$;
create trigger on_friends_chat after insert or delete on public.friends for each row execute function public.on_friends_chat();

create function public.on_member_chats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.chat_reads h set left_at = now() from public.chats c where c.club_id = old.club_id and h.chat_id = c.id and h.user_id = old.user_id;
  else
    update public.chat_reads h set left_at = null from public.chats c where c.club_id = new.club_id and h.chat_id = c.id and h.user_id = new.user_id;
  end if;
  return null;
end;
$$;
create trigger on_member_chats after insert or delete on public.club_members for each row execute function public.on_member_chats();

-- Every approved club has Announcements, where only its admins write.
create function public.on_club_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    insert into public.chats (club_id, name, admins_only) values (new.id, 'announcements', true) on conflict (club_id, name) where ended_at is null do nothing;
  end if;
  return new;
end;
$$;
create trigger on_club_approved after insert or update of status on public.clubs for each row execute function public.on_club_approved();
insert into public.chats (club_id, name, admins_only) select c.id, 'announcements', true from public.clubs c where c.status = 'approved';

-- ---------- who may do what (for the functions below only) ----------

create function public.messages_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'messages'), false);
$$;

create function public.can_read_chat(p_uid uuid, p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.chats c where c.id = p_chat and (
    (p_uid in (c.a, c.b) and public.are_friends(c.a, c.b) and not public.is_blocked_between(c.a, c.b)
      and not exists (select 1 from public.profiles p where p.id in (c.a, c.b) and p.closed_at is not null))
    or exists (select 1 from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved'
      where m.club_id = c.club_id and m.user_id = p_uid and c.ended_at is null)));
$$;

-- An adult and someone under 18 can't be alone in a chat by way of a club: channels take new messages only while the club
-- has four or more members. Whatever their ages, so a closed channel never tells anyone's age (the separate reviews, 2026-12-22).
create function public.club_big_enough(p_club bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 4 from public.club_members m
    join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club;
$$;

-- Between two friends, both 18 or over, or both under. In Announcements, only the club's admins.
create function public.can_write_chat(p_uid uuid, p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_read_chat(p_uid, p_chat) and exists (select 1 from public.chats c where c.id = p_chat and case
    when c.club_id is null then
      (select count(*) = 2 and count(distinct p.age_band = '18+') = 1 from public.profiles p where p.id in (c.a, c.b))
    else public.club_big_enough(c.club_id)
      and (not c.admins_only or exists (select 1 from public.club_members m where m.club_id = c.club_id and m.user_id = p_uid and m.role = 'admin'))
  end);
$$;

-- Whether p_uid is shown what this writer wrote: not across a block, and not from a paused account.
create function public.shown_to(p_uid uuid, p_writer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_writer = p_uid or (p_writer is not null and not public.is_blocked_between(p_uid, p_writer)
    and exists (select 1 from public.profiles p where p.id = p_writer and p.closed_at is null));
$$;

-- One message as p_uid sees it, words still locked.
create function public.message_seen(p_uid uuid, m public.messages, p_hidden uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'seq', m.seq, 'at', m.at, 'mine', m.sender is not distinct from p_uid, 'parent', m.parent)
    -- Only a club's admins are given these (read_chat): no name and no words, but they can still delete it.
    || case when m.gone_at is null and m.sender = any (p_hidden) then '{"gone": "hidden"}'::jsonb
            when m.gone_at is not null then case when m.sender <> p_uid and (m.body is not null or m.fwd is not null)
                then jsonb_build_object('gone', 'deleted', 'can_report', true, 'from', (select p.username from public.profiles p where p.id = m.sender)) else '{"gone": "deleted"}'::jsonb end
            else jsonb_build_object('from', (select p.username from public.profiles p where p.id = m.sender), 'body', m.body,
              'reactions', coalesce((select jsonb_agg(jsonb_build_object('e', r.emoji, 'n', r.n, 'mine', r.mine) order by r.n desc, r.emoji)
                from (select x.emoji, count(*) n, bool_or(x.user_id = p_uid) mine from public.message_reactions x
                      where x.message_id = m.id and x.user_id <> all (p_hidden) group by x.emoji) r), '[]'::jsonb),
              'forwarded', case when m.forwarded then coalesce((
                select case when o.gone_at is not null or o.sender is null or o.sender = any (p_hidden) then '{"gone": true}'::jsonb
                  else jsonb_build_object('id', o.id, 'chat', o.chat_id, 'body', o.body)
                    -- Who wrote it and where, only for someone who can read that channel.
                    || case when public.can_read_chat(p_uid, o.chat_id) then jsonb_build_object('at', o.at,
                         'from', (select p.username from public.profiles p where p.id = o.sender),
                         'channel', (select c.name from public.chats c where c.id = o.chat_id)) else '{}'::jsonb end end
                from public.messages o where o.id = m.fwd), '{"gone": true}'::jsonb) end)
       end
    -- A thread holds at most 500 replies (send_message), so this stays quick.
    || case when m.parent is null then jsonb_build_object('replies', (
         with q as materialized (select z.sender, z.at, z.seq from public.messages z where z.parent = m.id and z.gone_at is null and z.sender <> all (p_hidden))
         select case when count(*) = 0 then null else jsonb_build_object('n', count(*), 'last', max(q.at),
           'who', (select jsonb_agg(p.username order by w.s) from (select sender, min(seq) s from q group by sender order by 2 limit 3) w join public.profiles p on p.id = w.sender)) end
         from q)) else '{}'::jsonb end;
$$;

-- Whether p_uid could have seen this message when it was written, so may report it now: in the chat then, and no block yet.
create function public.could_see(p_uid uuid, m public.messages)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select m.sender is not null and m.sender <> p_uid and (m.body is not null or m.fwd is not null)
    and not exists (select 1 from public.blocks b where b.at <= m.at and ((b.user_id = p_uid and b.blocked = m.sender) or (b.user_id = m.sender and b.blocked = p_uid)))
    and exists (select 1 from public.chats c where c.id = m.chat_id and (p_uid in (c.a, c.b)
      or exists (select 1 from public.club_members k where k.club_id = c.club_id and k.user_id = p_uid)
      or exists (select 1 from public.chat_reads h where h.chat_id = c.id and h.user_id = p_uid and m.at <= h.left_at)));
$$;

-- Whose words p_uid is never shown: a block either way, and paused accounts. Worked out once for each ask.
create function public.hidden_from(p_uid uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(x.id), '{}') from (
    select b.blocked as id from public.blocks b where b.user_id = p_uid union select b.user_id from public.blocks b where b.blocked = p_uid
    union select p.id from public.profiles p where p.closed_at is not null) x where x.id <> p_uid;
$$;

-- The threads in a chat that are p_uid's (they wrote in it, or it's a chat between friends) with replies they haven't seen.
create function public.new_in_threads(p_uid uuid, p_chat bigint, p_hidden uuid[])
returns table (root uuid, n bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select q.parent, count(*) from (select z.parent, z.sender, z.seq, z.gone_at from public.messages z
      where z.chat_id = p_chat and z.parent is not null order by z.seq desc limit 1000) q
    where q.gone_at is null and q.sender <> p_uid and q.sender <> all (p_hidden)
      and q.seq > coalesce((select t.seq from public.thread_reads t where t.root = q.parent and t.user_id = p_uid), 0)
      and ((select c.club_id from public.chats c where c.id = p_chat) is null
        or exists (select 1 from public.messages w where (w.id = q.parent or w.parent = q.parent) and w.sender = p_uid))
      and not exists (select 1 from public.messages w where w.id = q.parent and w.sender = any (p_hidden))
    group by q.parent;
$$;

-- How many messages in a chat p_uid hasn't seen, up to 100.
create function public.new_in_chat(p_uid uuid, p_chat bigint, p_since timestamptz, p_hidden uuid[])
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select least(100, (select count(*) from (select x.sender, x.gone_at, x.at from public.messages x where x.chat_id = p_chat and x.parent is null
        and x.seq > coalesce((select r.seq from public.chat_reads r where r.chat_id = p_chat and r.user_id = p_uid), 0) order by x.seq desc limit 300) y
      where y.gone_at is null and y.sender <> p_uid and y.sender <> all (p_hidden) and y.at >= p_since)
    + coalesce((select sum(t.n) from public.new_in_threads(p_uid, p_chat, p_hidden) t), 0));
$$;

-- ---------- reading ----------

-- Every chat of mine: my clubs' channels, and my friends, with how many messages I haven't seen in each.
create function public.my_chats()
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
  return jsonb_build_object('on', true,
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'admin', m.role = 'admin',
        'channels', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'admins_only', c.admins_only,
            'can_write', big.ok and (not c.admins_only or m.role = 'admin'), 'new', public.new_in_chat(me, c.id, m.since, hide)) order by c.admins_only desc, c.name)
          from public.chats c where c.club_id = k.id and c.ended_at is null), '[]'::jsonb)) order by k.name)
      from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved', lateral (select public.club_big_enough(k.id) ok) big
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
    -- The same for channels deleted, or of clubs left, in the last 14 days: who wrote what this skater could see there.
    'closed_channels', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'club', z.club, 'who', z.who) order by z.club, z.name) from (
      select c.id, c.name, k.name as club, (select jsonb_agg(w.username order by w.username) from (select distinct p.username from public.messages x
          join public.profiles p on p.id = x.sender where x.chat_id = c.id and public.could_see(me, x)) w) as who
        from public.chat_reads h join public.chats c on c.id = h.chat_id join public.clubs k on k.id = c.club_id
        where h.user_id = me and (c.ended_at is not null or h.left_at is not null) and least(c.ended_at, h.left_at) > now() - interval '14 days') z
      where z.who is not null), '[]'::jsonb));
end;
$$;

-- The chat with a friend, made the first time it's opened.
create function public.chat_with(p_username text)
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
  if other is null or other = me or not public.are_friends(me, other) or public.is_blocked_between(me, other)
     or exists (select 1 from public.profiles p where p.id = other and p.closed_at is not null) then
    return jsonb_build_object('ok', false);
  end if;
  select c.id into v from public.chats c where c.a = least(me, other) and c.b = greatest(me, other);
  if v is null then
    -- An adult and someone under 18 never get a chat at all.
    if (select count(distinct p.age_band = '18+') from public.profiles p where p.id in (me, other)) <> 1 then
      return jsonb_build_object('ok', false, 'why', 'ages');
    end if;
    -- Still friends, and held so until the chat is made.
    perform 1 from public.friends f where f.a = least(me, other) and f.b = greatest(me, other) for key share;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    insert into public.chats (a, b) values (least(me, other), greatest(me, other)) on conflict (a, b) do update set ended_at = null returning id into v;
  end if;
  return jsonb_build_object('ok', true, 'chat', v);
end;
$$;

-- 50 messages, oldest first: the newest, or those before p_before. With p_thread, that message and its replies.
create function public.read_chat(p_chat bigint, p_thread uuid default null, p_before bigint default null)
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
  boss := c.club_id is not null and exists (select 1 from public.club_members m where m.club_id = c.club_id and m.user_id = me and m.role = 'admin');
  if p_thread is not null and not exists (select 1 from public.messages m where m.id = p_thread and m.chat_id = p_chat and m.parent is null
      and (boss or m.sender is null or m.sender <> all (hide))) then
    return jsonb_build_object('ok', false);
  end if;
  -- Someone hidden is left out with nothing in their place, so a block doesn't show. A club's
  -- admins get an empty place instead, or blocking them would be a way to write what they can't delete. A deleted message keeps its place while
  -- it has replies, and for 14 days for everyone but its writer, who may want to report it.
  select array_agg(y.id) into ids from (select m.id from public.messages m
    where m.chat_id = p_chat and m.parent is not distinct from p_thread and (p_before is null or m.seq < p_before)
      and (m.sender is null or m.sender <> all (hide) or (boss and m.gone_at is null))
      and (m.gone_at is null or ((m.body is not null or m.fwd is not null) and m.sender <> me) or exists (select 1 from public.messages q where q.parent = m.id and q.gone_at is null and q.sender <> all (hide)))
    order by m.seq desc limit 51) y;
  return jsonb_build_object('ok', true, 'stamp', c.stamp, 'more', coalesce(cardinality(ids), 0) > 50,
    'chat', jsonb_build_object('id', c.id, 'name', c.name, 'admins_only', c.admins_only, 'can_write', public.can_write_chat(me, p_chat),
      'small', c.club_id is not null and not public.club_big_enough(c.club_id),
      'club', (select k.name from public.clubs k where k.id = c.club_id),
      'admin', boss,
      'with', (select p.username from public.profiles p where p.id = case when c.a = me then c.b else c.a end and c.club_id is null)),
    'root', (select public.message_seen(me, m, hide) from public.messages m where m.id = p_thread),
    'last', (select coalesce(max(m.seq), 0) from public.messages m where m.chat_id = p_chat and m.parent is not distinct from p_thread and (m.sender is null or m.sender <> all (hide))),
    'threads', case when p_thread is null and p_before is null then
      coalesce((select jsonb_agg(jsonb_build_object('id', t.root, 'n', t.n)) from (select * from public.new_in_threads(me, p_chat, hide) limit 5) t), '[]'::jsonb) else '[]'::jsonb end,
    'messages', coalesce((select jsonb_agg(public.message_seen(me, m, hide) order by m.seq) from public.messages m where m.id = any (ids[1:50])), '[]'::jsonb),
    -- The pictures of whoever is on the page.
    'people', coalesce((select jsonb_object_agg(p.username, jsonb_build_object('colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing))
      from public.profiles p where p.id <> all (hide) and p.id in (
        select m.sender from public.messages m where (m.id = any (ids[1:50]) or m.parent = any (ids[1:50]) or m.id = p_thread) and m.gone_at is null)), '{}'::jsonb));
end;
$$;

-- "Anything new?" for an open page: a number that changes with the chat, or null when it isn't yours to read.
create function public.chat_stamp(p_chat bigint)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select c.stamp from public.chats c where c.id = p_chat and public.messages_on() and public.can_read_chat(auth.uid(), p_chat));
end;
$$;

create function public.mark_chat_read(p_chat bigint, p_seq bigint, p_thread uuid default null)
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
  select least(p_seq, coalesce(max(m.seq), 0)) into top from public.messages m where m.chat_id = p_chat and m.parent is not distinct from p_thread;
  if p_thread is null then
    insert into public.chat_reads as r (chat_id, user_id, seq) values (p_chat, me, top)
      on conflict (chat_id, user_id) do update set seq = greatest(r.seq, excluded.seq);
  else
    insert into public.thread_reads as r (root, user_id, seq) values (p_thread, me, top)
      on conflict (root, user_id) do update set seq = greatest(r.seq, excluded.seq);
  end if;
  if public.new_in_chat(me, p_chat, '-infinity', public.hidden_from(me)) = 0 then
    delete from public.message_alerts l where l.user_id = me and l.chat_id = p_chat;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- writing ----------

create function public.send_message(p_chat bigint, p_id uuid, p_body text default null, p_thread uuid default null, p_forward uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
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
  -- One at a time in each chat, so the order everyone sees is the order they were written in; and asked again now it's held.
  perform 1 from public.chats x where x.id = p_chat for no key update;
  if not found or not public.can_write_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  -- The same message sent again after a lost answer is already here.
  if exists (select 1 from public.messages m where m.id = p_id) then
    return jsonb_build_object('ok', exists (select 1 from public.messages m where m.id = p_id and m.sender = me and m.chat_id = p_chat));
  end if;
  if (p_body is null and p_forward is null) or (p_body is not null and (p_body !~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' or char_length(p_body) not between 40 and 12000)) then
    return jsonb_build_object('ok', false);
  end if;
  if p_thread is not null and not exists (select 1 from public.messages m where m.id = p_thread and m.chat_id = p_chat and m.parent is null) then
    return jsonb_build_object('ok', false);
  end if;
  -- Only a channel's message can be forwarded, by someone who can read it, and never a forward of a forward.
  if p_forward is not null and not exists (select 1 from public.messages m join public.chats k on k.id = m.chat_id
      where m.id = p_forward and k.club_id is not null and m.gone_at is null and not m.forwarded
        and public.can_read_chat(me, m.chat_id) and public.shown_to(me, m.sender)) then
    return jsonb_build_object('ok', false, 'why', 'forward');
  end if;
  if p_thread is not null and (select count(*) from public.messages m where m.parent = p_thread) >= 500 then
    return jsonb_build_object('ok', false, 'why', 'full');
  end if;
  if not public.safety_try('message', 500) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Counted again: the line above lets one of a skater's messages through at a time, so many sent at once all count.
  if (select count(*) from public.messages m where m.sender = me and m.at > now() - interval '1 minute') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'slow');
  end if;
  insert into public.messages (id, chat_id, sender, body, parent, fwd, forwarded) values (p_id, p_chat, me, p_body, p_thread, p_forward, p_forward is not null);
  update public.chats x set stamp = x.stamp + 1 where x.id = p_chat;
  -- Alerts: the friend; everyone in the club for an announcement; in a thread, whoever is already in it. Other channel
  -- messages only count up quietly.
  insert into public.message_alerts (user_id, chat_id)
    select w.id, p_chat from (
      select case when c.a = me then c.b else c.a end as id where c.club_id is null
      union
      select m.user_id from public.club_members m where m.club_id = c.club_id and c.admins_only
      union
      select t.sender from public.messages t join public.club_members m on m.club_id = c.club_id and m.user_id = t.sender
        where p_thread is not null and (t.id = p_thread or t.parent = p_thread) and t.gone_at is null) w
    where w.id is not null and w.id <> me and public.shown_to(w.id, me)
    on conflict (user_id, chat_id) do update set at = now();
  return jsonb_build_object('ok', true);
end;
$$;

create function public.react(p_id uuid, p_emoji text, p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m record;
begin
  perform public.ready_or_stop();
  select x.id, x.chat_id, x.sender into m from public.messages x where x.id = p_id and x.gone_at is null;
  -- A channel's members can react to an announcement; between friends, only while they may still write to each other.
  if not found or not public.messages_on() or p_emoji is null or p_emoji not in ('up', 'heart', 'laugh', 'party', 'skate', 'fire')
     or not public.can_read_chat(me, m.chat_id) or not public.shown_to(me, m.sender)
     or ((select k.club_id from public.chats k where k.id = m.chat_id) is null and not public.can_write_chat(me, m.chat_id)) then
    return jsonb_build_object('ok', false);
  end if;
  -- The chat first, the same way round as sending and deleting; then asked again, now it's held.
  perform 1 from public.chats x where x.id = m.chat_id for no key update;
  if not exists (select 1 from public.messages x where x.id = p_id and x.gone_at is null) or not public.can_read_chat(me, m.chat_id) then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('react', 1000) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if coalesce(p_on, false) then
    insert into public.message_reactions (message_id, user_id, emoji) values (p_id, me, p_emoji) on conflict do nothing;
  else
    delete from public.message_reactions r where r.message_id = p_id and r.user_id = me and r.emoji = p_emoji;
  end if;
  update public.chats x set stamp = x.stamp + 1 where x.id = m.chat_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Your own message anywhere, or any in a channel of a club you're an admin of. It goes at once, here and wherever it was
-- forwarded, and its words are wiped after 14 days (tidy_messages), so deleting first never stops a report.
create function public.delete_message(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m record;
begin
  perform public.ready_or_stop();
  select x.id, x.sender, x.chat_id, k.club_id, k.name into m from public.messages x join public.chats k on k.id = x.chat_id where x.id = p_id and x.gone_at is null;
  if not found or not (m.sender = me or (m.club_id is not null and public.can_read_chat(me, m.chat_id) and public.my_role(m.club_id) = 'admin')) then
    return jsonb_build_object('ok', false);
  end if;
  -- The chats first, in order, then the message: the same way round as sending.
  perform 1 from public.chats x where x.id = m.chat_id or x.id in (select f.chat_id from public.messages f where f.fwd = p_id) order by x.id for no key update;
  update public.messages x set gone_at = now() where x.id = p_id and x.gone_at is null;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.message_reactions r where r.message_id = p_id;
  update public.chats x set stamp = x.stamp + 1
    where x.id = m.chat_id or x.id in (select f.chat_id from public.messages f where f.fwd = p_id);
  if m.sender is distinct from me then
    perform public.club_log(m.club_id, 'deleted a message' || case when public.shown_to(me, m.sender) then ' by ' || public.name_of(m.sender) else '' end || ' in #' || m.name);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- channels: made and deleted by the club's admins ----------

create function public.make_channel(p_club bigint, p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text := regexp_replace(regexp_replace(lower(trim(left(coalesce(p_name, ''), 60))), '^#+\s*', ''), '\s+', '-', 'g');
  made bigint;
begin
  perform public.ready_or_stop();
  if not public.messages_on() or public.my_role(p_club) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  if v !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v) not between 2 and 24 then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  perform 1 from public.clubs k where k.id = p_club for update;
  if (select count(*) from public.chats c where c.club_id = p_club and c.ended_at is null) >= 30 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  if not public.safety_try('channel', 30) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.chats (club_id, name) values (p_club, v) on conflict (club_id, name) where ended_at is null do nothing returning id into made;
  if made is null then
    return jsonb_build_object('ok', false, 'why', 'taken');
  end if;
  perform public.club_log(p_club, 'made the channel #' || v);
  return jsonb_build_object('ok', true, 'chat', made, 'name', v);
end;
$$;

create function public.delete_channel(p_chat bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c record;
begin
  perform public.ready_or_stop();
  select * into c from public.chats x where x.id = p_chat and x.club_id is not null and not x.admins_only;
  if not found or public.my_role(c.club_id) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  -- The club first, as when one is made; then this chat and any it was forwarded to, in order, as when a message is deleted.
  perform 1 from public.clubs k where k.id = c.club_id for update;
  perform 1 from public.chats x where x.id = p_chat or x.id in (select f.chat_id from public.messages f join public.messages o on o.id = f.fwd where o.chat_id = p_chat)
    order by x.id for no key update;
  update public.chats x set ended_at = now() where x.id = p_chat and x.ended_at is null;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  update public.chats x set stamp = x.stamp + 1 where x.id in (select f.chat_id from public.messages f join public.messages o on o.id = f.fwd where o.chat_id = p_chat);
  update public.messages m set gone_at = now() where m.chat_id = p_chat and m.gone_at is null;
  delete from public.message_alerts l where l.chat_id = p_chat;
  perform public.club_log(c.club_id, 'deleted the channel #' || c.name || ' and everything in it');
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- reporting ----------

-- One message as a report keeps it: still locked, with what's needed to open it.
create function public.report_item(x public.messages, p_picked boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', x.id, 'chat', x.chat_id, 'uid', x.sender, 'from', public.name_of(x.sender), 'at', x.at, 'body', x.body, 'picked', p_picked, 'deleted', x.gone_at is not null,
    'forwarded', (select jsonb_build_object('id', o.id, 'chat', o.chat_id, 'uid', o.sender, 'body', o.body, 'from', public.name_of(o.sender)) from public.messages o where o.id = x.fwd and o.body is not null));
$$;

-- The person is reported as anywhere else (report_account: their block, limit and reasons), and the messages are kept with
-- it. A new report never replaces "seems under 13" or loses an earlier note.
create function public.keep_report(p_reported uuid, p_reason text, p_block boolean, p_items jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  old_reason text;
  old_note text;
  r jsonb;
begin
  if p_reason is null or p_reason not in ('under-13', 'unkind', 'pretending', 'other') then
    return jsonb_build_object('ok', false, 'why', 'reason');
  end if;
  select a.reason, a.note into old_reason, old_note from public.account_reports a where a.reporter = me and a.reported = p_reported;
  r := public.report_account((select p.username from public.profiles p where p.id = p_reported), case when old_reason = 'under-13' then old_reason else p_reason end, old_note, p_block);
  if not coalesce((r ->> 'ok')::boolean, false) then
    return r;
  end if;
  insert into public.message_reports as t (reporter, reported, items) values (me, p_reported, p_items)
    on conflict (reporter, reported) do update set at = now(), items = (select jsonb_agg(z.i order by z.n) from (
      select i, n from jsonb_array_elements(excluded.items || t.items) with ordinality e(i, n) order by n limit 60) z);
  return jsonb_build_object('ok', true);
end;
$$;

-- Only the message picked, and the five before it if the skater ticked that. Being in the chat is enough, or having been:
-- a message can be reported after it was deleted, after the friendship ended, after a block, and after leaving the club.
create function public.report_message(p_id uuid, p_reason text, p_before boolean default false, p_block boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m public.messages;
  v_items jsonb;
begin
  perform public.ready_or_stop();
  select * into m from public.messages x where x.id = p_id;
  if not found or not public.could_see(me, m) then
    return jsonb_build_object('ok', false);
  end if;
  select jsonb_agg(public.report_item(x, x.id = p_id) order by x.seq) into v_items from (select * from public.messages y where y.id = p_id
      union all
      (select * from public.messages y where coalesce(p_before, false) and y.chat_id = m.chat_id and y.parent is not distinct from m.parent
        and y.seq < m.seq and y.gone_at is null and public.shown_to(me, y.sender) order by y.seq desc limit 5)) x;
  return public.keep_report(m.sender, p_reason, p_block, v_items);
end;
$$;

-- A chat that closed, or a channel deleted or left: the last ten messages that person wrote in it. The skater isn't shown them again.
create function public.report_closed_chat(p_username text, p_reason text, p_chat bigint default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid := public.account_of(p_username);
  v_items jsonb;
begin
  perform public.ready_or_stop();
  select jsonb_agg(public.report_item(x, true) order by x.seq) into v_items from (select y.* from public.messages y join public.chats c on c.id = y.chat_id
    where y.sender = other and public.could_see(me, y) and case when p_chat is null then c.a = least(me, other) and c.b = greatest(me, other)
      else c.id = p_chat and c.club_id is not null end order by y.seq desc limit 10) x;
  if v_items is null then
    return jsonb_build_object('ok', false);
  end if;
  return public.keep_report(other, p_reason, true, v_items);
end;
$$;

-- The owner opens what was reported about one account: written down each time, before anything is shown.
alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of', 'opened the reported messages of'));

create function public.open_reported_messages(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  v jsonb;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  -- Each report on its own, never who sent it.
  select jsonb_agg((select jsonb_agg(i - 'uid' #- '{forwarded,uid}' order by n) from jsonb_array_elements(r.items) with ordinality e(i, n)) order by r.at desc) into v from public.message_reports r where r.reported = target;
  if v is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.owner_actions (action, username) select 'opened the reported messages of', p.username from public.profiles p where p.id = target;
  return jsonb_build_object('ok', true, 'reports', v);
end;
$$;

-- How many reported messages wait for each account, for the Reports page (review_reports stays as it was).
create function public.reported_message_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_object_agg(p.username, x.n) from (select r.reported, count(*) n from public.message_reports r group by r.reported) x
    join public.profiles p on p.id = x.reported), '{}'::jsonb);
end;
$$;

-- ---------- your own copy ----------

-- What you wrote, still locked (the server unlocks it for your download), 500 at a time.
create function public.my_messages(p_after bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'chat', x.chat_id, 'seq', x.seq, 'at', x.at, 'body', x.body, 'was_forwarded', x.forwarded, 'reply', x.parent is not null,
      'in', case when c.club_id is null then 'a chat with ' || public.name_of(case when c.a = auth.uid() then c.b else c.a end)
        else '#' || c.name || ' in ' || (select k.name from public.clubs k where k.id = c.club_id) end) order by x.seq)
    from (select * from public.messages m where m.sender = auth.uid() and m.gone_at is null and m.seq > coalesce(p_after, 0) order by m.seq limit 500) x
    join public.chats c on c.id = x.chat_id), '[]'::jsonb);
end;
$$;

-- ---------- lock-screen alerts ----------

-- The phones to ring for messages: as push_due (0020, 0022), claimed once, one push per skater, only accounts not paused,
-- and at most 20 a day, counted apart from the ice alerts so a busy chat never holds one of those back.
create function public.push_due_messages()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  who uuid[];
  out jsonb;
begin
  with due as (
    select l.user_id, l.chat_id from public.message_alerts l where l.pushed_at is null order by l.at limit 200 for update skip locked
  ), marked as (
    update public.message_alerts l set pushed_at = now() from due where l.user_id = due.user_id and l.chat_id = due.chat_id returning l.user_id, l.at
  )
  select coalesce(array_agg(distinct k.user_id), '{}') into who from marked k where k.at > now() - interval '1 day';
  if not public.push_on() or not public.messages_on() or cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  delete from public.push_sends where day < today - 1;
  with counted as (
    insert into public.push_sends as s (user_id, day, messages) select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set messages = least(s.messages + 1, 1000)
    returning s.user_id, s.messages
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb) into out
  from counted c join public.push_phones p on p.user_id = c.user_id join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.messages <= 20;
  return out;
end;
$$;

-- ---------- deleting an account ----------

-- Friendships first, then chats in order: the same way round as sending, so an account being deleted and a message on its
-- way to it never wait for each other in a ring. The three functions below are as they were, with this one line added.
create function public.hold_chats(p_uid uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.friends f where f.a = p_uid or f.b = p_uid order by f.a, f.b for update;
  perform 1 from public.chats c where c.a = p_uid or c.b = p_uid or c.club_id in (select m.club_id from public.club_members m where m.user_id = p_uid)
    or c.id in (select m.chat_id from public.messages m where m.sender = p_uid) order by c.id for no key update;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.code_given_recently(300) then
    raise exception 'Type your code again first.' using errcode = '42501';
  end if;
  perform public.hold_chats(auth.uid());
  delete from auth.users where id = auth.uid();
end;
$$;

create or replace function public.delete_under_13(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  v_name text;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  if target is null or target = auth.uid()
     or not exists (select 1 from public.account_reports r where r.reported = target and r.reason = 'under-13') then
    return jsonb_build_object('ok', false);
  end if;
  select p.username into v_name from public.profiles p where p.id = target;
  perform public.hold_chats(target);
  delete from auth.users where id = target;
  insert into public.owner_actions (action, username) values ('deleted, under 13', v_name);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.forget_closed()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in select p.id, p.username from public.profiles p where p.closed_at < now() - interval '30 days' loop
    perform public.hold_chats(r.id);
    delete from auth.users where id = r.id;
    insert into public.owner_actions (action, username) values ('deleted after 30 days', r.username);
    n := n + 1;
  end loop;
  delete from public.owner_actions where at < now() - interval '2 years';
  return n;
end;
$$;

-- Once a day: chats whose friendship ended 60 days ago, channels deleted 14 days ago, and the words of messages deleted 14 days ago.
create function public.tidy_messages()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.chats c where c.ended_at < now() - case when c.club_id is null then interval '60 days' else interval '14 days' end;
  delete from public.chat_reads h where h.left_at < now() - interval '14 days';
  update public.messages m set body = null, fwd = null where m.gone_at < now() - interval '14 days' and (m.body is not null or m.fwd is not null);
$$;

-- ---------- who may call what ----------

revoke execute on function public.on_message_writer_gone(), public.on_friends_chat(), public.on_club_approved(), public.messages_on(),
  public.can_read_chat(uuid, bigint), public.can_write_chat(uuid, bigint), public.shown_to(uuid, uuid), public.message_seen(uuid, public.messages, uuid[]),
  public.on_profile_gone_reports(), public.on_member_chats(), public.could_see(uuid, public.messages), public.hold_chats(uuid), public.club_big_enough(bigint), public.hidden_from(uuid), public.new_in_threads(uuid, bigint, uuid[]),
  public.new_in_chat(uuid, bigint, timestamptz, uuid[]), public.report_item(public.messages, boolean), public.keep_report(uuid, text, boolean, jsonb),
  public.push_due_messages(), public.tidy_messages() from public, anon, authenticated;
grant execute on function public.push_due_messages() to service_role;
revoke execute on function public.my_chats(), public.chat_with(text), public.read_chat(bigint, uuid, bigint), public.chat_stamp(bigint),
  public.mark_chat_read(bigint, bigint, uuid), public.send_message(bigint, uuid, text, uuid, uuid), public.react(uuid, text, boolean),
  public.delete_message(uuid), public.make_channel(bigint, text), public.delete_channel(bigint), public.report_message(uuid, text, boolean, boolean),
  public.report_closed_chat(text, text, bigint), public.open_reported_messages(text), public.reported_message_counts(), public.my_messages(bigint) from public, anon;
grant execute on function public.my_chats() to authenticated;
grant execute on function public.chat_with(text) to authenticated;
grant execute on function public.read_chat(bigint, uuid, bigint) to authenticated;
grant execute on function public.chat_stamp(bigint) to authenticated;
grant execute on function public.mark_chat_read(bigint, bigint, uuid) to authenticated;
grant execute on function public.send_message(bigint, uuid, text, uuid, uuid) to authenticated;
grant execute on function public.react(uuid, text, boolean) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.make_channel(bigint, text) to authenticated;
grant execute on function public.delete_channel(bigint) to authenticated;
grant execute on function public.report_message(uuid, text, boolean, boolean) to authenticated;
grant execute on function public.report_closed_chat(text, text, bigint) to authenticated;
grant execute on function public.open_reported_messages(text) to authenticated;
grant execute on function public.reported_message_counts() to authenticated;
grant execute on function public.my_messages(bigint) to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('tidy-messages', '29 10 * * *', 'select public.tidy_messages()')$cron$;
    exception when others then
      raise warning 'Clearing ended chats after 60 days could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
