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
  -- When the friendship ended. The chat is closed to both at once, and deleted 60 days later.
  ended_at timestamptz,
  made_at timestamptz not null default now(),
  check ((a is not null and b is not null and a < b and club_id is null and name is null and not admins_only)
      or (a is null and b is null and club_id is not null and name is not null)),
  unique (a, b),
  unique (club_id, name)
);
create index chats_b on public.chats (b);

create table public.messages (
  id uuid primary key,
  seq bigint generated always as identity unique,
  chat_id bigint not null references public.chats on delete cascade,
  -- Null once the account is gone; the words go with it (on_message_writer_gone).
  sender uuid references auth.users on delete set null,
  at timestamptz not null default clock_timestamp(),
  -- Locked: "1.<which key>.<letters>". Null once deleted.
  body text check (body ~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' and char_length(body) between 40 and 12000),
  -- The message this replies to, in the same chat. Threads are one deep.
  parent uuid references public.messages on delete cascade,
  -- A channel message shown again here. Its words are never copied: when it is deleted, they go here too.
  fwd uuid references public.messages on delete set null,
  forwarded boolean not null default false,
  gone_at timestamptz
);
create index messages_chat on public.messages (chat_id, seq desc);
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
  primary key (chat_id, user_id)
);
create index chat_reads_user on public.chat_reads (user_id);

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
alter table public.message_alerts enable row level security;
alter table public.message_reports enable row level security;
revoke all on public.chats, public.messages, public.message_reactions, public.chat_reads, public.message_alerts, public.message_reports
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

-- Every approved club has Announcements, where only its admins write.
create function public.on_club_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    insert into public.chats (club_id, name, admins_only) values (new.id, 'announcements', true) on conflict (club_id, name) do nothing;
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
      where m.club_id = c.club_id and m.user_id = p_uid)));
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
    else not c.admins_only or exists (select 1 from public.club_members m where m.club_id = c.club_id and m.user_id = p_uid and m.role = 'admin')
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
create function public.message_seen(p_uid uuid, m public.messages)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'seq', m.seq, 'at', m.at, 'mine', m.sender is not distinct from p_uid, 'parent', m.parent)
    || case when m.gone_at is not null then '{"gone": "deleted"}'::jsonb
            when not public.shown_to(p_uid, m.sender) then '{"gone": "hidden"}'::jsonb
            else jsonb_build_object('from', (select p.username from public.profiles p where p.id = m.sender), 'body', m.body,
              'reactions', coalesce((select jsonb_agg(jsonb_build_object('e', r.emoji, 'n', r.n, 'mine', r.mine) order by r.n desc, r.emoji)
                from (select x.emoji, count(*) n, bool_or(x.user_id = p_uid) mine from public.message_reactions x
                      where x.message_id = m.id and public.shown_to(p_uid, x.user_id) group by x.emoji) r), '[]'::jsonb),
              'forwarded', case when m.forwarded then coalesce((
                select case when o.gone_at is not null or not public.shown_to(p_uid, o.sender) then '{"gone": true}'::jsonb
                  else jsonb_build_object('id', o.id, 'body', o.body)
                    -- Who wrote it and where, only for someone who can read that channel.
                    || case when public.can_read_chat(p_uid, o.chat_id) then jsonb_build_object('at', o.at,
                         'from', (select p.username from public.profiles p where p.id = o.sender),
                         'channel', (select c.name from public.chats c where c.id = o.chat_id)) else '{}'::jsonb end end
                from public.messages o where o.id = m.fwd), '{"gone": true}'::jsonb) end)
       end
    || case when m.parent is null then jsonb_build_object('replies', (
         select case when count(*) = 0 then null else jsonb_build_object('n', count(*), 'last', max(q.at),
           'who', (select jsonb_agg(w.username) from (select p.username from public.messages z join public.profiles p on p.id = z.sender
              where z.parent = m.id and z.gone_at is null and public.shown_to(p_uid, z.sender) group by p.username order by min(z.seq) limit 3) w)) end
         from public.messages q where q.parent = m.id and q.gone_at is null and public.shown_to(p_uid, q.sender))) else '{}'::jsonb end;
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
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"on": false}'::jsonb;
  end if;
  select p.age_band = '18+' into grown from public.profiles p where p.id = me;
  return jsonb_build_object('on', true,
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'admin', m.role = 'admin',
        'channels', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'admins_only', c.admins_only,
            'can_write', not c.admins_only or m.role = 'admin', 'new', n.new) order by c.admins_only desc, c.name)
          from public.chats c, lateral (select count(*) as new from (select 1 from public.messages x where x.chat_id = c.id and x.gone_at is null
              and x.sender <> me and x.seq > coalesce((select r.seq from public.chat_reads r where r.chat_id = c.id and r.user_id = me), 0)
              and x.at >= m.since and public.shown_to(me, x.sender) limit 100) y) n
          where c.club_id = k.id), '[]'::jsonb)) order by k.name)
      from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved' where m.user_id = me), '[]'::jsonb),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'on', public.online_step(p.id), 'chat', c.id, 'can_write', (p.age_band = '18+') = grown, 'last', l.at, 'new', coalesce(n.new, 0))
        order by l.at desc nulls last, p.username)
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end and p.closed_at is null
      left join public.chats c on c.a = f.a and c.b = f.b
      left join lateral (select x.at from public.messages x where x.chat_id = c.id and x.gone_at is null order by x.seq desc limit 1) l on true
      left join lateral (select count(*) as new from (select 1 from public.messages x where x.chat_id = c.id and x.gone_at is null and x.sender <> me
          and x.seq > coalesce((select r.seq from public.chat_reads r where r.chat_id = c.id and r.user_id = me), 0) limit 100) y) n on true
      where (f.a = me or f.b = me) and not public.is_blocked_between(f.a, f.b)), '[]'::jsonb));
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
  if not public.messages_on() or other is null or other = me or not public.are_friends(me, other) or public.is_blocked_between(me, other)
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
  c record;
  ids uuid[];
begin
  perform public.ready_or_stop();
  if not public.messages_on() or p_chat is null or not public.can_read_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  select * into c from public.chats x where x.id = p_chat;
  if p_thread is not null and not exists (select 1 from public.messages m where m.id = p_thread and m.chat_id = p_chat and m.parent is null) then
    return jsonb_build_object('ok', false);
  end if;
  -- A deleted message stays only while it has replies under it.
  select array_agg(y.id) into ids from (select m.id from public.messages m
    where m.chat_id = p_chat and m.parent is not distinct from p_thread and (p_before is null or m.seq < p_before)
      and (m.gone_at is null or exists (select 1 from public.messages q where q.parent = m.id and q.gone_at is null))
    order by m.seq desc limit 51) y;
  return jsonb_build_object('ok', true, 'stamp', c.stamp, 'more', coalesce(cardinality(ids), 0) > 50,
    'chat', jsonb_build_object('id', c.id, 'name', c.name, 'admins_only', c.admins_only, 'can_write', public.can_write_chat(me, p_chat),
      'club', (select k.name from public.clubs k where k.id = c.club_id),
      'admin', c.club_id is not null and exists (select 1 from public.club_members m where m.club_id = c.club_id and m.user_id = me and m.role = 'admin'),
      'with', (select p.username from public.profiles p where p.id = case when c.a = me then c.b else c.a end and c.club_id is null)),
    'root', (select public.message_seen(me, m) from public.messages m where m.id = p_thread),
    'last', (select coalesce(max(m.seq), 0) from public.messages m where m.chat_id = p_chat),
    'messages', coalesce((select jsonb_agg(public.message_seen(me, m) order by m.seq) from public.messages m where m.id = any (ids[1:50])), '[]'::jsonb),
    -- The pictures of whoever is on the page.
    'people', coalesce((select jsonb_object_agg(p.username, jsonb_build_object('colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing))
      from public.profiles p where p.closed_at is null and p.id in (
        select m.sender from public.messages m where (m.id = any (ids[1:50]) or m.parent = any (ids[1:50]) or m.id = p_thread) and m.gone_at is null)
        and public.shown_to(me, p.id)), '{}'::jsonb));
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

create function public.mark_chat_read(p_chat bigint, p_seq bigint)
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
  if p_chat is null or p_seq is null or not public.can_read_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.chat_reads as r (chat_id, user_id, seq)
    values (p_chat, me, least(p_seq, (select coalesce(max(m.seq), 0) from public.messages m where m.chat_id = p_chat)))
    on conflict (chat_id, user_id) do update set seq = greatest(r.seq, excluded.seq);
  delete from public.message_alerts l where l.user_id = me and l.chat_id = p_chat
    and not exists (select 1 from public.messages m where m.chat_id = p_chat and m.seq > p_seq and m.gone_at is null and m.sender is distinct from me);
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
  if not public.messages_on() or p_chat is null or p_id is null then
    return jsonb_build_object('ok', false);
  end if;
  -- One at a time in each chat, so the order everyone sees is the order they were written in.
  select * into c from public.chats x where x.id = p_chat for update;
  if not found or not public.can_write_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  -- Held until the message is down: a friendship or membership ending at the same moment comes after it or stops it.
  if c.club_id is null then
    perform 1 from public.friends f where f.a = c.a and f.b = c.b for key share;
  else
    perform 1 from public.club_members m where m.club_id = c.club_id and m.user_id = me for share;
  end if;
  if not found then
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
  if (select count(*) from public.messages m where m.sender = me and m.at > now() - interval '1 minute') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'slow');
  end if;
  if not public.safety_try('message', 500) then
    return jsonb_build_object('ok', false, 'why', 'limit');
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

-- Your own message, or any in a channel of a club you're an admin of. The words are wiped, here and wherever it was forwarded.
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
  select x.id, x.sender, x.chat_id, k.club_id, k.name into m from public.messages x join public.chats k on k.id = x.chat_id
    where x.id = p_id and x.gone_at is null for update of x;
  if not found or not public.can_read_chat(me, m.chat_id) or not (m.sender = me or (m.club_id is not null and public.my_role(m.club_id) = 'admin')) then
    return jsonb_build_object('ok', false);
  end if;
  update public.messages x set body = null, fwd = null, gone_at = now() where x.id = p_id;
  delete from public.message_reactions r where r.message_id = p_id;
  update public.chats x set stamp = x.stamp + 1
    where x.id = m.chat_id or x.id in (select f.chat_id from public.messages f where f.fwd = p_id);
  if m.sender is distinct from me then
    perform public.club_log(m.club_id, 'deleted a message by ' || public.name_of(m.sender) || ' in #' || m.name);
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
  if (select count(*) from public.chats c where c.club_id = p_club) >= 30 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  if not public.safety_try('channel', 30) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.chats (club_id, name) values (p_club, v) on conflict (club_id, name) do nothing returning id into made;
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
  select * into c from public.chats x where x.id = p_chat and x.club_id is not null and not x.admins_only for update;
  if not found or public.my_role(c.club_id) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.chats x where x.id = p_chat;
  perform public.club_log(c.club_id, 'deleted the channel #' || c.name || ' and everything in it');
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- reporting ----------

-- Only the message picked, and the five before it if the skater ticked that. The person is reported as anywhere else
-- (report_account), with their block, limit and reasons.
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
  r jsonb;
begin
  perform public.ready_or_stop();
  select * into m from public.messages x where x.id = p_id and x.gone_at is null;
  if not found or m.sender is null or m.sender = me or not public.can_read_chat(me, m.chat_id) or not public.shown_to(me, m.sender) then
    return jsonb_build_object('ok', false);
  end if;
  select jsonb_agg(jsonb_build_object('id', x.id, 'from', public.name_of(x.sender), 'at', x.at, 'body', x.body, 'picked', x.id = p_id,
      'forwarded', (select jsonb_build_object('id', o.id, 'body', o.body, 'from', public.name_of(o.sender)) from public.messages o where o.id = x.fwd and o.gone_at is null)) order by x.seq)
    into v_items from (select * from public.messages y where y.id = p_id
      union all
      (select * from public.messages y where coalesce(p_before, false) and y.chat_id = m.chat_id and y.parent is not distinct from m.parent
        and y.seq < m.seq and y.gone_at is null and public.shown_to(me, y.sender) order by y.seq desc limit 5)) x;
  r := public.report_account((select p.username from public.profiles p where p.id = m.sender), p_reason, null, p_block);
  if not coalesce((r ->> 'ok')::boolean, false) then
    return r;
  end if;
  insert into public.message_reports as t (reporter, reported, items) values (me, m.sender, v_items)
    on conflict (reporter, reported) do update set at = now(), items = (select jsonb_agg(z.i order by z.n) from (
      select i, n from jsonb_array_elements(excluded.items || t.items) with ordinality e(i, n) order by n limit 60) z);
  return jsonb_build_object('ok', true);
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
  select jsonb_agg(r.items order by r.at desc) into v from public.message_reports r where r.reported = target;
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
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'seq', x.seq, 'at', x.at, 'body', x.body, 'forwarded', x.forwarded, 'reply', x.parent is not null,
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

-- Chats whose friendship ended 60 days ago, once a day.
create function public.forget_ended_chats()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.chats c where c.ended_at < now() - interval '60 days';
$$;

-- ---------- who may call what ----------

revoke execute on function public.on_message_writer_gone(), public.on_friends_chat(), public.on_club_approved(), public.messages_on(),
  public.can_read_chat(uuid, bigint), public.can_write_chat(uuid, bigint), public.shown_to(uuid, uuid), public.message_seen(uuid, public.messages),
  public.push_due_messages(), public.forget_ended_chats() from public, anon, authenticated;
grant execute on function public.push_due_messages() to service_role;
revoke execute on function public.my_chats(), public.chat_with(text), public.read_chat(bigint, uuid, bigint), public.chat_stamp(bigint),
  public.mark_chat_read(bigint, bigint), public.send_message(bigint, uuid, text, uuid, uuid), public.react(uuid, text, boolean),
  public.delete_message(uuid), public.make_channel(bigint, text), public.delete_channel(bigint), public.report_message(uuid, text, boolean, boolean),
  public.open_reported_messages(text), public.reported_message_counts(), public.my_messages(bigint) from public, anon;
grant execute on function public.my_chats() to authenticated;
grant execute on function public.chat_with(text) to authenticated;
grant execute on function public.read_chat(bigint, uuid, bigint) to authenticated;
grant execute on function public.chat_stamp(bigint) to authenticated;
grant execute on function public.mark_chat_read(bigint, bigint) to authenticated;
grant execute on function public.send_message(bigint, uuid, text, uuid, uuid) to authenticated;
grant execute on function public.react(uuid, text, boolean) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.make_channel(bigint, text) to authenticated;
grant execute on function public.delete_channel(bigint) to authenticated;
grant execute on function public.report_message(uuid, text, boolean, boolean) to authenticated;
grant execute on function public.open_reported_messages(text) to authenticated;
grant execute on function public.reported_message_counts() to authenticated;
grant execute on function public.my_messages(bigint) to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-ended-chats', '29 10 * * *', 'select public.forget_ended_chats()')$cron$;
    exception when others then
      raise warning 'Clearing ended chats after 60 days could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
