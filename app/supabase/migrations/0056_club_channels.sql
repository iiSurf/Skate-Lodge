-- Channels like Slack, titles, and inviting a whole club (the owner, 2026-12-22; drawn in design/club-channels.jpg, approved the
-- same day; the plan and "What could a stranger do with this?" are in MESSAGES.md). Run after 0055.
--
-- Anyone in a club makes open channels. The president, and the members they tick, also make locked ones, which only the people
-- in them can see or find out about. The president gives titles, only to someone who has joined, and can post as the club.
-- Photos are built but switched off: update public.kill_switches set enabled = true where name = 'photos';

insert into public.kill_switches (name, enabled) values ('photos', false) on conflict (name) do nothing;

-- ---------- tables ----------

alter table public.club_members add column title text check (title ~ '^[A-Za-z0-9][A-Za-z0-9 &/.''-]*$' and char_length(title) between 2 and 24),
  add column can_lock boolean not null default false;
-- The logo is locked like a message (server/messages.js), so only a picture our server made itself is ever shown.
alter table public.clubs add column short_name text check (short_name ~ '^[A-Za-z0-9][A-Za-z0-9 ''&.-]*$' and char_length(short_name) between 2 and 12),
  add column logo text check (logo ~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' and char_length(logo) between 200 and 120000),
  add column logo_at timestamptz;

-- Set to the same time as "at" when a report came only from a post made as the club, so the reporter is never shown a name.
alter table public.account_reports add column club_at timestamptz;

-- One link for a whole club. Used by many, until its last day, its last place, or the president turns it off.
create table public.club_links (
  club_id bigint primary key references public.clubs on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  made_at timestamptz not null default now(),
  expires_at timestamptz not null,
  most integer not null check (most between 1 and 200),
  used integer not null default 0,
  ask boolean not null default true
);
-- Who asked to join. A no is kept 30 days and never told, so the same link can't ask again and again. Someone removed stays
-- out until the president sends them an invite of their own.
create table public.club_asks (
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  no_at timestamptz,
  -- Removed by the president, rather than having asked.
  removed boolean not null default false,
  primary key (club_id, user_id)
);
create index club_asks_user on public.club_asks (user_id);

-- Announcements becomes # general, where everyone writes. A club that already made one keeps both.
alter table public.chats rename column admins_only to main;
alter table public.chats add column locked boolean not null default false, add column made_by uuid references auth.users on delete set null,
  add constraint chats_locked_check check (not locked or (club_id is not null and not main));
create index chats_made_by on public.chats (made_by) where made_by is not null;
drop index public.chats_channel;
update public.chats c set main = false where c.main and exists (select 1 from public.chats g where g.club_id = c.club_id and g.name = 'general' and g.ended_at is null);
update public.chats g set main = true where g.name = 'general' and g.ended_at is null and g.club_id is not null;
update public.chats c set name = 'general' where c.main and c.name = 'announcements';
-- A locked channel's name is never "taken" for anyone else: that would tell them it exists.
create unique index chats_channel on public.chats (club_id, name) where ended_at is null and not locked;
create unique index chats_main on public.chats (club_id) where main and ended_at is null;

create table public.chat_people (
  chat_id bigint not null references public.chats on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  since timestamptz not null default clock_timestamp(),
  primary key (chat_id, user_id)
);
create index chat_people_user on public.chat_people (user_id);

alter table public.messages add column official boolean not null default false, add column photo boolean not null default false;
create table public.message_mentions (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (message_id, user_id)
);
create index message_mentions_user on public.message_mentions (user_id);

-- Locked by our server like the words. Not tied to its message, so a photo in a report outlives the channel; it always goes
-- with its sender's account.
create table public.message_photos (
  id uuid primary key,
  chat_id bigint not null,
  sender uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  size integer not null,
  body text not null check (body ~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' and char_length(body) between 200 and 900000)
);
alter table public.message_photos alter column body set storage external;
create index message_photos_sender on public.message_photos (sender);
-- A copy the owner keeps when the law asks for it (18 U.S.C. 2258A(h): one year after a report to the CyberTipline).
create table public.kept_photos (
  id uuid primary key,
  kept_at timestamptz not null default now(),
  item jsonb not null,
  body text not null
);

alter table public.club_links enable row level security;
alter table public.club_asks enable row level security;
alter table public.chat_people enable row level security;
alter table public.message_mentions enable row level security;
alter table public.message_photos enable row level security;
alter table public.kept_photos enable row level security;
revoke all on public.club_links, public.club_asks, public.chat_people, public.message_mentions, public.message_photos, public.kept_photos from public, anon, authenticated;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people'));
alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of', 'opened the reported messages of', 'opened a reported photo of', 'kept a reported photo of'));

-- ---------- who may do what (for the functions below only) ----------

create function public.photos_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'photos'), false);
$$;

create or replace function public.can_read_chat(p_uid uuid, p_chat bigint)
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
      where m.club_id = c.club_id and m.user_id = p_uid and c.ended_at is null
        and (not c.locked or exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = p_uid)))));
$$;

-- Four people, in the club or in a locked channel, unless the owner switched the club to work from the first (the owner,
-- 2026-12-22: "Follow each club's switch").
create function public.channel_big_enough(p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.chats c join public.clubs k on k.id = c.club_id where c.id = p_chat and (k.open_small
    or case when c.locked then (select count(*) >= 4 from public.chat_people q join public.profiles p on p.id = q.user_id and p.closed_at is null where q.chat_id = c.id)
      else public.club_big_enough(c.club_id) end));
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
      (select count(*) = 2 and count(distinct p.age_band = '18+') = 1 from public.profiles p where p.id in (c.a, c.b))
    else public.channel_big_enough(p_chat) end);
$$;

-- Who looks after a channel: the president, in an open one. In a locked one, whoever is in it and is the president, is ticked,
-- or made it. A president who isn't in a locked channel has no say in it, and isn't told of it.
create function public.runs_channel(p_uid uuid, p_chat bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_read_chat(p_uid, p_chat) and exists (select 1 from public.chats c join public.club_members m on m.club_id = c.club_id and m.user_id = p_uid
    where c.id = p_chat and (m.role = 'admin' or (c.locked and (m.can_lock or c.made_by = p_uid))));
$$;

-- After someone leaves a locked channel: the last one out closes it, and there is always someone who can look after it.
create function public.tend_channel(p_chat bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.chats c where c.id = p_chat and c.locked and c.ended_at is null for no key update;
  if not found then
    return;
  end if;
  if not exists (select 1 from public.chat_people q where q.chat_id = p_chat) then
    update public.chats c set ended_at = now(), stamp = c.stamp + 1 where c.id = p_chat;
  -- Someone paused can't look after it.
  elsif not exists (select 1 from public.chat_people q join public.profiles p on p.id = q.user_id and p.closed_at is null where q.chat_id = p_chat and public.runs_channel(q.user_id, p_chat)) then
    update public.chats c set stamp = c.stamp + 1, made_by = (select q.user_id from public.chat_people q join public.profiles p on p.id = q.user_id
      where q.chat_id = p_chat order by p.closed_at is not null, q.since, q.user_id limit 1) where c.id = p_chat;
  else
    update public.chats c set stamp = c.stamp + 1 where c.id = p_chat;
  end if;
end;
$$;

create function public.on_chat_people()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.chat_reads h set left_at = coalesce(h.left_at, clock_timestamp()) where h.chat_id = old.chat_id and h.user_id = old.user_id;
    -- The chat first, then the alert, as when a message is sent.
    perform public.tend_channel(old.chat_id);
    delete from public.message_alerts l where l.chat_id = old.chat_id and l.user_id = old.user_id;
  else
    update public.chat_reads h set left_at = null where h.chat_id = new.chat_id and h.user_id = new.user_id;
  end if;
  return null;
end;
$$;
create trigger on_chat_people after insert or delete on public.chat_people for each row execute function public.on_chat_people();

-- Leaving a club leaves its locked channels. Coming back opens only the open ones again. Joining any way ends an ask.
create or replace function public.on_member_chats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform 1 from public.chats c where c.club_id = old.club_id and exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = old.user_id)
      order by c.id for no key update;
    delete from public.chat_people q using public.chats c where c.club_id = old.club_id and q.chat_id = c.id and q.user_id = old.user_id;
    update public.chat_reads h set left_at = coalesce(h.left_at, now()) from public.chats c where c.club_id = old.club_id and h.chat_id = c.id and h.user_id = old.user_id;
    delete from public.message_alerts l using public.chats c where c.club_id = old.club_id and l.chat_id = c.id and l.user_id = old.user_id;
  else
    update public.chat_reads h set left_at = null from public.chats c where c.club_id = new.club_id and not c.locked and h.chat_id = c.id and h.user_id = new.user_id;
    delete from public.club_asks a where a.club_id = new.club_id and a.user_id = new.user_id;
  end if;
  return null;
end;
$$;

create or replace function public.on_club_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    insert into public.chats (club_id, name, main) values (new.id, 'general', true) on conflict (club_id, name) where ended_at is null and not locked do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.on_message_writer_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.body := null;
  new.fwd := null;
  new.photo := false;
  new.gone_at := coalesce(old.gone_at, now());
  return new;
end;
$$;

-- What the club calls itself on its posts.
create function public.club_sign(p_club bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(c.short_name, c.name) from public.clubs c where c.id = p_club;
$$;

-- As 0054, with posts from the club: shown to everyone in it, whoever they've blocked, and never saying who sent them.
create or replace function public.message_seen(p_uid uuid, m public.messages, p_hidden uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'seq', m.seq, 'at', m.at, 'mine', m.sender is not distinct from p_uid, 'parent', m.parent)
    || case when m.official then '{"official": true}'::jsonb else '{}'::jsonb end
    -- A block never hides the club's own posts, but pausing whoever wrote one does.
    || case when m.gone_at is null and case when m.official then exists (select 1 from public.profiles p where p.id = m.sender and p.closed_at is not null) else m.sender = any (p_hidden) end then '{"gone": "hidden"}'::jsonb
            when m.gone_at is not null then case when m.sender <> p_uid and (m.body is not null or m.fwd is not null or m.photo)
                then jsonb_build_object('gone', 'deleted', 'can_report', true, 'from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end) else '{"gone": "deleted"}'::jsonb end
            else jsonb_build_object('from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end, 'body', m.body, 'photo', m.photo,
              'at_names', coalesce((select jsonb_agg(p.username order by p.username) from public.message_mentions t join public.profiles p on p.id = t.user_id where t.message_id = m.id and p.id <> all (p_hidden)), '[]'::jsonb),
              'at_me', exists (select 1 from public.message_mentions t where t.message_id = m.id and t.user_id = p_uid),
              'reactions', coalesce((select jsonb_agg(jsonb_build_object('e', r.emoji, 'n', r.n, 'mine', r.mine) order by r.n desc, r.emoji)
                from (select x.emoji, count(*) n, bool_or(x.user_id = p_uid) mine from public.message_reactions x
                      where x.message_id = m.id and x.user_id <> all (p_hidden) group by x.emoji) r), '[]'::jsonb),
              'forwarded', case when m.forwarded then coalesce((
                select case when o.gone_at is not null or o.sender is null or case when o.official then exists (select 1 from public.profiles p where p.id = o.sender and p.closed_at is not null) else o.sender = any (p_hidden) end then '{"gone": true}'::jsonb
                  else jsonb_build_object('id', o.id, 'chat', o.chat_id, 'body', o.body, 'photo', o.photo)
                    -- Who wrote it and where, only for someone who can read that channel.
                    || case when public.can_read_chat(p_uid, o.chat_id) then jsonb_build_object('at', o.at,
                         'from', case when o.official then public.club_sign((select c.club_id from public.chats c where c.id = o.chat_id)) else (select p.username from public.profiles p where p.id = o.sender) end,
                         'channel', (select c.name from public.chats c where c.id = o.chat_id)) else '{}'::jsonb end end
                from public.messages o where o.id = m.fwd), '{"gone": true}'::jsonb) end)
       end
    -- A thread holds at most 500 replies (send_message), so this stays quick.
    || case when m.parent is null then jsonb_build_object('replies', (
         with q as materialized (select z.sender, z.at, z.seq, z.official from public.messages z where z.parent = m.id and z.gone_at is null and (z.official or z.sender <> all (p_hidden)))
         select case when count(*) = 0 then null else jsonb_build_object('n', count(*), 'last', max(q.at),
           'who', coalesce((select jsonb_agg(p.username order by w.s) from (select sender, min(seq) s from q where not official group by sender order by 2 limit 3) w join public.profiles p on p.id = w.sender), '[]'::jsonb)) end
         from q)) else '{}'::jsonb end;
$$;

create or replace function public.could_see(p_uid uuid, m public.messages)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select m.sender is not null and m.sender <> p_uid and (m.body is not null or m.fwd is not null or m.photo)
    and (m.official or not exists (select 1 from public.blocks b where b.at <= m.at and ((b.user_id = p_uid and b.blocked = m.sender) or (b.user_id = m.sender and b.blocked = p_uid))))
    and exists (select 1 from public.chats c where c.id = m.chat_id and (p_uid in (c.a, c.b)
      or exists (select 1 from public.club_members k where k.club_id = c.club_id and k.user_id = p_uid
        and (not c.locked or exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = p_uid)))
      or exists (select 1 from public.chat_reads h where h.chat_id = c.id and h.user_id = p_uid and m.at <= h.left_at)));
$$;

create or replace function public.new_in_threads(p_uid uuid, p_chat bigint, p_hidden uuid[])
returns table (root uuid, n bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select q.parent, count(*) from (select z.parent, z.sender, z.seq, z.gone_at, z.official from public.messages z
      where z.chat_id = p_chat and z.parent is not null order by z.seq desc limit 1000) q
    where q.gone_at is null and q.sender <> p_uid and (q.official or q.sender <> all (p_hidden))
      and q.seq > coalesce((select t.seq from public.thread_reads t where t.root = q.parent and t.user_id = p_uid), 0)
      and ((select c.club_id from public.chats c where c.id = p_chat) is null
        or exists (select 1 from public.messages w where (w.id = q.parent or w.parent = q.parent) and (w.sender = p_uid
          or exists (select 1 from public.message_mentions t where t.message_id = w.id and t.user_id = p_uid))))
      and not exists (select 1 from public.messages w where w.id = q.parent and not w.official and w.sender = any (p_hidden))
    group by q.parent;
$$;

create or replace function public.new_in_chat(p_uid uuid, p_chat bigint, p_since timestamptz, p_hidden uuid[])
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select least(100, (select count(*) from (select x.sender, x.gone_at, x.at, x.official from public.messages x where x.chat_id = p_chat and x.parent is null
        and x.seq > coalesce((select r.seq from public.chat_reads r where r.chat_id = p_chat and r.user_id = p_uid), 0) order by x.seq desc limit 300) y
      where y.gone_at is null and y.sender <> p_uid and (y.official or y.sender <> all (p_hidden)) and y.at >= p_since)
    + coalesce((select sum(t.n) from public.new_in_threads(p_uid, p_chat, p_hidden) t), 0));
$$;

-- ---------- reading ----------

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
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'admin', m.role = 'admin', 'can_lock', m.role = 'admin' or m.can_lock,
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
      'photos', c.club_id is not null and public.photos_on(),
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

-- Who can read a channel, with their titles: for @ and for the sheet of who's in it.
create function public.channel_people(p_chat bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
  hide uuid[];
begin
  perform public.ready_or_stop();
  select * into c from public.chats x where x.id = p_chat and x.club_id is not null;
  if not found or not public.messages_on() or not public.can_read_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  hide := public.hidden_from(me);
  return jsonb_build_object('ok', true, 'runs', c.locked and public.runs_channel(me, p_chat),
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'role', m.role, 'title', m.title, 'me', p.id = me, 'made', c.locked and c.made_by is not distinct from p.id) order by m.role <> 'admin', m.title is null, p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      where m.club_id = c.club_id and p.id <> all (hide) and (not c.locked or exists (select 1 from public.chat_people q where q.chat_id = p_chat and q.user_id = p.id))), '[]'::jsonb));
end;
$$;

-- ---------- writing ----------

drop function public.send_message(bigint, uuid, text, uuid, uuid);
create function public.send_message(p_chat bigint, p_id uuid, p_body text default null, p_thread uuid default null, p_forward uuid default null,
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
    if c.club_id is null or not public.photos_on() then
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

create or replace function public.react(p_id uuid, p_emoji text, p_on boolean)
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
  select x.id, x.chat_id, x.sender, x.official into m from public.messages x where x.id = p_id and x.gone_at is null;
  if not found or not public.messages_on() or p_emoji is null or p_emoji not in ('up', 'heart', 'laugh', 'party', 'skate', 'fire')
     or not public.can_read_chat(me, m.chat_id) or not (m.official or public.shown_to(me, m.sender))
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

-- Your own message anywhere, or any in a channel you look after. What happens in a locked channel is never written in the
-- club's history, which a president outside it reads.
create or replace function public.delete_message(p_id uuid)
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
  select x.id, x.sender, x.chat_id, k.club_id, k.name, k.locked into m from public.messages x join public.chats k on k.id = x.chat_id where x.id = p_id and x.gone_at is null;
  if not found or not (m.sender is not distinct from me or public.runs_channel(me, m.chat_id)) then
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
  if m.sender is distinct from me and not m.locked then
    perform public.club_log(m.club_id, 'deleted a message' || case when public.shown_to(me, m.sender) then ' by ' || public.name_of(m.sender) else '' end || ' in #' || m.name);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- A photo, still locked, for someone who can read the chat it was sent in.
create function public.read_photo(p_id uuid)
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
  return coalesce((select jsonb_build_object('ok', true, 'chat', f.chat_id, 'body', f.body)
    from public.messages m join public.message_photos f on f.id = m.id
    where m.id = p_id and m.photo and m.gone_at is null and public.messages_on() and public.photos_on()
      and public.can_read_chat(me, m.chat_id) and case when m.official then exists (select 1 from public.profiles p where p.id = m.sender and p.closed_at is null) else public.shown_to(me, m.sender) end), '{"ok": false}'::jsonb);
end;
$$;

-- ---------- channels ----------

drop function public.make_channel(bigint, text);
create function public.make_channel(p_club bigint, p_name text, p_locked boolean default false, p_people text[] default '{}')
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

-- Whoever made it, or looks after it. Never # general.
create or replace function public.delete_channel(p_chat bigint)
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
  select * into c from public.chats x where x.id = p_chat and x.club_id is not null and not x.main;
  if not found or not public.can_read_chat(me, p_chat) or not (c.made_by is not distinct from me or public.runs_channel(me, p_chat)) then
    return jsonb_build_object('ok', false);
  end if;
  -- The club first, as when one is made; then this chat and any it was forwarded to, in order, as when a message is deleted.
  perform 1 from public.clubs k where k.id = c.club_id for no key update;
  perform 1 from public.chats x where x.id = p_chat or x.id in (select f.chat_id from public.messages f join public.messages o on o.id = f.fwd where o.chat_id = p_chat)
    order by x.id for no key update;
  -- Asked again now nothing can change: the club may have been handed over while this waited.
  if not public.can_read_chat(me, p_chat) or not (c.made_by is not distinct from me or public.runs_channel(me, p_chat)) then
    return jsonb_build_object('ok', false);
  end if;
  update public.chats x set ended_at = now() where x.id = p_chat and x.ended_at is null;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  update public.chats x set stamp = x.stamp + 1 where x.id in (select f.chat_id from public.messages f join public.messages o on o.id = f.fwd where o.chat_id = p_chat);
  update public.messages m set gone_at = now() where m.chat_id = p_chat and m.gone_at is null;
  delete from public.message_alerts l where l.chat_id = p_chat;
  if not c.locked then
    perform public.club_log(c.club_id, 'deleted the channel #' || c.name || ' and everything in it');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.add_to_channel(p_chat bigint, p_people text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
  n integer;
begin
  perform public.ready_or_stop();
  select * into c from public.chats x where x.id = p_chat and x.locked;
  if not found or not public.messages_on() or coalesce(cardinality(p_people), 0) not between 1 and 200 or not public.runs_channel(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('people', 50) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Memberships first, then the chat, as when a message is sent: nobody leaving at the same moment is left inside.
  perform 1 from public.club_members m join public.profiles p on p.id = m.user_id where m.club_id = c.club_id and (m.user_id = me or p.username = any (p_people)) order by m.user_id for share of m;
  perform 1 from public.chats x where x.id = p_chat for no key update;
  if not public.runs_channel(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.chat_people (chat_id, user_id) select p_chat, m.user_id from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
    where m.club_id = c.club_id and p.username = any (p_people) and m.user_id <> me and not public.is_blocked_between(me, m.user_id) on conflict do nothing;
  get diagnostics n = row_count;
  update public.chats x set stamp = x.stamp + 1 where x.id = p_chat;
  return jsonb_build_object('ok', n > 0, 'n', n);
end;
$$;

-- Yourself, or (looking after the channel) someone else. Never the president by anyone else: they run the club.
create function public.leave_channel(p_chat bigint, p_username text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  who uuid := case when p_username is null then me else public.account_of(p_username) end;
begin
  perform public.ready_or_stop();
  if who is null or not exists (select 1 from public.chats x where x.id = p_chat and x.locked and x.ended_at is null) or not public.can_read_chat(me, p_chat)
     or (who <> me and (not public.runs_channel(me, p_chat) or public.is_blocked_between(me, who)
       or exists (select 1 from public.chats x join public.club_members m on m.club_id = x.club_id and m.user_id = who and m.role = 'admin' where x.id = p_chat))) then
    return jsonb_build_object('ok', false);
  end if;
  perform 1 from public.chats x where x.id = p_chat for no key update;
  if who <> me and not public.runs_channel(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.chat_people q where q.chat_id = p_chat and q.user_id = who;
  return jsonb_build_object('ok', found);
end;
$$;

-- ---------- titles, and the club's own name and logo: the president only ----------

create function public.set_title(p_club bigint, p_username text, p_title text, p_can_lock boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
  v text := nullif(trim(regexp_replace(left(coalesce(p_title, ''), 60), '\s+', ' ', 'g')), '');
  key text := regexp_replace(lower(coalesce(v, '')), '[^a-z0-9]', '', 'g');
  was record;
  n bigint;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or other is null or other = auth.uid() or public.is_blocked_between(auth.uid(), other) then
    return jsonb_build_object('ok', false);
  end if;
  if v is not null and (v !~ '^[A-Za-z0-9][A-Za-z0-9 &/.''-]*$' or char_length(v) not between 2 and 24) then
    return jsonb_build_object('ok', false, 'why', 'title');
  end if;
  -- "President" is only ever the president, and nobody in a club speaks for Skate Lodge.
  if key in ('president', 'thepresident', 'clubpresident', 'official', 'you') or key like '%skatelodge%' then
    return jsonb_build_object('ok', false, 'why', 'kept');
  end if;
  if v is not null and public.clean_line(v, 24) is null then
    return jsonb_build_object('ok', false, 'why', 'word');
  end if;
  if not public.safety_try('title', 100) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select m.title, m.can_lock into was from public.club_members m where m.club_id = p_club and m.user_id = other for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  update public.club_members m set title = v, can_lock = coalesce(p_can_lock, false) where m.club_id = p_club and m.user_id = other;
  if was.title is distinct from v then
    perform public.club_log(p_club, case when v is null then 'took away the title of ' || public.name_of(other) else 'gave ' || public.name_of(other) || ' the title ' || v end);
  end if;
  if was.can_lock and not coalesce(p_can_lock, false) then
    for n in select q.chat_id from public.chat_people q join public.chats c on c.id = q.chat_id and c.club_id = p_club where q.user_id = other order by q.chat_id loop
      perform public.tend_channel(n);
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- p_logo: null keeps the one there; '' takes it away.
create function public.set_club_sign(p_club bigint, p_short text, p_logo text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text := nullif(trim(regexp_replace(left(coalesce(p_short, ''), 60), '\s+', ' ', 'g')), '');
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  if v is not null and (v !~ '^[A-Za-z0-9][A-Za-z0-9 ''&.-]*$' or char_length(v) not between 2 and 12) then
    return jsonb_build_object('ok', false, 'why', 'short');
  end if;
  if v is not null and (public.clean_line(v, 12) is null or regexp_replace(lower(v), '[^a-z0-9]', '', 'g') like '%skatelodge%') then
    return jsonb_build_object('ok', false, 'why', 'word');
  end if;
  if p_logo <> '' and (p_logo !~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' or char_length(p_logo) not between 200 and 120000) then
    return jsonb_build_object('ok', false, 'why', 'photo');
  end if;
  if not public.safety_try('sign', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  update public.clubs c set short_name = v, logo = case when p_logo is null then c.logo else nullif(p_logo, '') end,
    logo_at = case when p_logo is null then c.logo_at when p_logo = '' then null else clock_timestamp() end where c.id = p_club;
  perform public.club_log(p_club, 'changed how the club signs its posts');
  return jsonb_build_object('ok', true);
end;
$$;

-- As 0055: a new president has no other title, and one who stops isn't left ticked.
create or replace function public.set_president(p_club bigint, p_uid uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.clubs c where c.id = p_club and c.status = 'approved' for no key update;
  if not found then
    return false;
  end if;
  perform 1 from public.club_members m where m.club_id = p_club and (m.user_id = p_uid or m.role = 'admin') order by m.user_id for update;
  if not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
      where m.club_id = p_club and m.user_id = p_uid and m.role <> 'admin') then
    return false;
  end if;
  update public.club_members m set role = case when exists (select 1 from public.coach_links l where l.club_id = p_club and l.coach = m.user_id) then 'coach' else 'skater' end, title = null, can_lock = false
    where m.club_id = p_club and m.role = 'admin';
  update public.club_members m set role = 'admin', title = null, can_lock = false where m.club_id = p_club and m.user_id = p_uid;
  perform public.tend_channel(q.id) from (select c.id from public.chats c where c.club_id = p_club and c.locked and c.ended_at is null order by c.id) q;
  return true;
end;
$$;

-- ---------- one link for a whole club ----------

create function public.make_club_link(p_club bigint, p_days integer default 14, p_most integer default 60, p_ask boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or p_days is null or p_days not in (1, 7, 14, 30) or p_most is null or p_most not between 1 and 200 then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('link', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  for i in 0..9 loop
    -- Byte 6 holds the UUID's fixed version bits: skipped (second look, 2026-12-05).
    v_code := v_code || substr(alphabet, (get_byte(bytes, case when i < 6 then i else i + 1 end) % 32) + 1, 1);
  end loop;
  -- A new link ends the old one.
  delete from public.club_links l where l.club_id = p_club;
  insert into public.club_links (club_id, code, expires_at, most, ask) values (p_club, v_code, now() + make_interval(days => p_days), p_most, coalesce(p_ask, true));
  perform public.club_log(p_club, 'made a link to invite everyone');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.end_club_link(p_club bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.club_links l where l.club_id = p_club;
  if found then
    perform public.club_log(p_club, 'turned off the link to invite everyone');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The club a link opens, for someone signed in who holds it. Never how many are in it, or who.
create function public.see_club_link(p_code text)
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
    'ask', l.ask or exists (select 1 from public.club_asks a where a.club_id = l.club_id and a.user_id = auth.uid()), 'in', public.my_role(l.club_id) is not null);
end;
$$;

create function public.use_club_link(p_code text)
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
    where k.code = upper(trim(coalesce(p_code, ''))) and k.expires_at > now() and k.used < k.most;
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
  -- Asked already, or told no: the same answer, and nothing changes.
  if exists (select 1 from public.club_asks a where a.club_id = l.club_id and a.user_id = me) then
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  update public.club_links k set used = k.used + 1 where k.club_id = l.club_id;
  if l.ask then
    insert into public.club_asks (club_id, user_id) values (l.club_id, me);
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  insert into public.club_members (club_id, user_id, role) values (l.club_id, me, 'skater');
  perform public.club_log(l.club_id, 'joined with the link');
  return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
end;
$$;

create function public.decide_asks(p_club bigint, p_yes text[] default '{}', p_no text[] default '{}')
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
      where a.club_id = p_club and a.no_at is null and p.username = any (p_yes) and p.username <> all (coalesce(p_no, '{}')) and not public.is_blocked_between(me, a.user_id)),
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

-- As 0055. Someone removed can't come straight back through the link: a new invite made for them lets them in.
create or replace function public.remove_member(p_club bigint, p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
begin
  perform public.ready_or_stop();
  -- The club first, before asking who runs it, so a hand-over at the same moment can't be missed.
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or other is null or other = auth.uid()
     or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = other) then
    return jsonb_build_object('ok', false);
  end if;
  perform public.unlink_in_club(p_club, other);
  delete from public.club_invites i where i.club_id = p_club and i.made_by = other and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = other;
  insert into public.club_asks (club_id, user_id, no_at, removed) values (p_club, other, now(), true) on conflict (club_id, user_id) do update set no_at = now(), removed = true;
  perform public.club_log(p_club, 'removed ' || public.name_of(other));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- seeing the club ----------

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
    'short', (select c.short_name from public.clubs c where c.id = p_club), 'logo', (select c.logo_at from public.clubs c where c.id = p_club),
    'members', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'role', m.role, 'title', m.title,
        'me', m.user_id = auth.uid(), 'my_coach', exists (select 1 from public.coach_links l where l.coach = m.user_id and l.student = auth.uid()))
        || case when me = 'admin' then jsonb_build_object('can_lock', m.can_lock) else '{}'::jsonb end
        order by m.role <> 'admin', m.title is null, (m.role = 'skater'), p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      where m.club_id = p_club and p.closed_at is null and (m.user_id = auth.uid() or not public.is_blocked_between(auth.uid(), m.user_id))), '[]'::jsonb),
    'link', case when me = 'admin' then (select jsonb_build_object('code', l.code, 'until', l.expires_at, 'most', l.most, 'used', l.used, 'ask', l.ask)
      from public.club_links l where l.club_id = p_club and l.expires_at > now()) end,
    'asks', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'at', a.at) order by a.at, p.username)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and not public.is_blocked_between(auth.uid(), a.user_id)), '[]'::jsonb) end,
    'history', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc)
        from (select * from public.club_history h where h.club_id = p_club order by h.at desc limit 50) h), '[]'::jsonb) end);
end;
$$;

-- The logo, still locked: for its members, and for someone holding the club's link.
create function public.club_logo(p_club bigint, p_code text default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select c.logo from public.clubs c where c.id = p_club and c.status = 'approved' and (public.my_role(p_club) is not null
    or exists (select 1 from public.club_links l where l.club_id = c.id and l.code = p_code and l.expires_at > now())));
end;
$$;

-- ---------- reporting ----------

create or replace function public.report_item(x public.messages, p_picked boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', x.id, 'chat', x.chat_id, 'uid', x.sender, 'from', public.name_of(x.sender), 'at', x.at, 'body', x.body, 'picked', p_picked, 'deleted', x.gone_at is not null,
    'official', x.official, 'photo', x.photo,
    'forwarded', (select jsonb_build_object('id', o.id, 'chat', o.chat_id, 'uid', o.sender, 'body', o.body, 'from', public.name_of(o.sender), 'photo', o.photo) from public.messages o where o.id = x.fwd and (o.body is not null or o.photo)));
$$;

-- As 0054. A post from the club reports its president without blocking them, which would say who they are.
create or replace function public.report_message(p_id uuid, p_reason text, p_before boolean default false, p_block boolean default true)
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
        and y.seq < m.seq and y.gone_at is null and (y.official or public.shown_to(me, y.sender)) order by y.seq desc limit 5)) x;
  if not m.official then
    return public.keep_report(m.sender, p_reason, p_block, v_items);
  end if;
  -- A post from the club: the owner sees who wrote it, and nothing the reporter can read, now or later, says so. A report of
  -- the same person by name keeps its own reason and time.
  if p_reason is null or p_reason not in ('under-13', 'unkind', 'pretending', 'other') then
    return jsonb_build_object('ok', false, 'why', 'reason');
  end if;
  if not public.safety_try('report', 10) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.account_reports as t (reporter, reported, reason, at, club_at) values (me, m.sender, p_reason, now(), now())
    on conflict (reporter, reported) do update set reason = excluded.reason, at = excluded.at, club_at = excluded.club_at where t.club_at = t.at;
  v_items := (select jsonb_agg(case when (i ->> 'picked')::boolean then i || jsonb_build_object('reason', p_reason, 'reported_at', now()) else i end order by n) from jsonb_array_elements(v_items) with ordinality e(i, n));
  insert into public.message_reports as t (reporter, reported, items) values (me, m.sender, v_items)
    on conflict (reporter, reported) do update set at = now(), items = (select jsonb_agg(z.i order by z.n) from (
      select i, n from jsonb_array_elements(excluded.items || t.items) with ordinality e(i, n) order by n limit 60) z);
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0021, but a report of a club's post names the club, never who wrote it.
create or replace function public.my_reports()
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
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'reason', r.reason, 'note', r.note, 'at', r.at) order by r.at), '[]'::jsonb)
      from public.account_reports r join public.profiles p on p.id = r.reported where r.reporter = me and r.club_at is distinct from r.at),
    'club_posts', (select coalesce(jsonb_agg(jsonb_build_object('club', k.name, 'reason', i ->> 'reason', 'at', i ->> 'reported_at') order by i ->> 'reported_at'), '[]'::jsonb)
      from public.message_reports r cross join lateral jsonb_array_elements(r.items) i
        left join public.chats c on c.id = (i ->> 'chat')::bigint left join public.clubs k on k.id = c.club_id
      where r.reporter = me and i ? 'reported_at'),
    'schedule_changes', (select coalesce(jsonb_agg(jsonb_build_object('change', x.change_id, 'at', x.at) order by x.at), '[]'::jsonb)
      from public.change_reports x where x.user_id = me));
end;
$$;

-- As in 0054, but never answers about a post made as the club: asking name by name would have found its writer.
create or replace function public.report_closed_chat(p_username text, p_reason text, p_chat bigint default null)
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
    where y.sender = other and not y.official and public.could_see(me, y) and case when p_chat is null then c.a = least(me, other) and c.b = greatest(me, other)
      else c.id = p_chat and c.club_id is not null end order by y.seq desc limit 10) x;
  if v_items is null then
    return jsonb_build_object('ok', false);
  end if;
  return public.keep_report(other, p_reason, true, v_items);
end;
$$;

-- One reported photo, for the owner, written down each time. Kept ones open too.
create function public.owner_photo(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v jsonb;
  v_name text;
begin
  perform public.owner_check();
  select jsonb_build_object('ok', true, 'chat', f.chat_id, 'body', f.body), public.name_of(f.sender) into v, v_name from public.message_photos f where f.id = p_id
    and exists (select 1 from public.message_reports r where jsonb_path_exists(r.items, '$[*].**.id ? (@ == $i)', jsonb_build_object('i', p_id::text)));
  if v is null then
    select jsonb_build_object('ok', true, 'chat', (k.item ->> 'chat')::bigint, 'body', k.body), k.item ->> 'from' into v, v_name from public.kept_photos k where k.id = p_id;
  end if;
  if v is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.owner_actions (action, username) values ('opened a reported photo of', v_name);
  return v;
end;
$$;

-- Before a report to the CyberTipline: a copy that nothing else deletes for a year, with who sent it.
create function public.owner_keep_photo(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform public.owner_check();
  insert into public.kept_photos (id, item, body) select f.id, jsonb_build_object('chat', f.chat_id, 'uid', f.sender, 'from', public.name_of(f.sender), 'at', f.at,
      'email', (select u.email from auth.users u where u.id = f.sender), 'words', (select m.body from public.messages m where m.id = f.id),
      'club', (select k.name from public.chats c join public.clubs k on k.id = c.club_id where c.id = f.chat_id)), f.body
    from public.message_photos f where f.id = p_id
      and exists (select 1 from public.message_reports r where jsonb_path_exists(r.items, '$[*].**.id ? (@ == $i)', jsonb_build_object('i', p_id::text)))
    on conflict (id) do nothing;
  select k.item ->> 'from' into v_name from public.kept_photos k where k.id = p_id;
  if v_name is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.owner_actions (action, username) values ('kept a reported photo of', v_name);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- your own copy, deleting, and tidying ----------

create or replace function public.my_messages(p_after bigint default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'chat', x.chat_id, 'seq', x.seq, 'at', x.at, 'body', x.body, 'was_forwarded', x.forwarded, 'reply', x.parent is not null,
      'as_the_club', x.official, 'had_a_photo', x.photo,
      'in', case when c.club_id is null then 'a chat with ' || public.name_of(case when c.a = auth.uid() then c.b else c.a end)
        else '#' || c.name || ' in ' || (select k.name from public.clubs k where k.id = c.club_id) end) order by x.seq)
    from (select * from public.messages m where m.sender = auth.uid() and m.gone_at is null and m.seq > coalesce(p_after, 0) order by m.seq limit 500) x
    join public.chats c on c.id = x.chat_id), '[]'::jsonb);
end;
$$;

create or replace function public.hold_chats(p_uid uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.clubs k where k.id in (select m.club_id from public.club_members m where m.user_id = p_uid) order by k.id for no key update;
  perform 1 from public.club_members m where m.user_id = p_uid order by m.club_id for update;
  perform 1 from public.friends f where f.a = p_uid or f.b = p_uid order by f.a, f.b for update;
  perform 1 from public.chats c where c.a = p_uid or c.b = p_uid or c.made_by = p_uid or c.club_id in (select m.club_id from public.club_members m where m.user_id = p_uid)
    or c.id in (select m.chat_id from public.messages m where m.sender = p_uid) order by c.id for no key update;
end;
$$;

create or replace function public.tidy_messages()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.chats c where c.ended_at < now() - case when c.club_id is null then interval '60 days' else interval '14 days' end;
  delete from public.chat_reads h where h.left_at < now() - interval '14 days';
  update public.messages m set body = null, fwd = null, photo = false where m.gone_at < now() - interval '14 days' and (m.body is not null or m.fwd is not null or m.photo);
  -- A photo goes with its message, unless a report still holds it.
  delete from public.message_photos f where not exists (select 1 from public.messages m where m.id = f.id and m.photo)
    and not exists (select 1 from public.message_reports r where jsonb_path_exists(r.items, '$[*].**.id ? (@ == $i)', jsonb_build_object('i', f.id::text)));
  delete from public.kept_photos k where k.kept_at < now() - interval '13 months';
  delete from public.club_links l where l.expires_at < now();
  delete from public.club_asks a where coalesce(a.no_at, a.at) < now() - interval '30 days' and not a.removed;
$$;

-- ---------- who may call what ----------

revoke execute on function public.photos_on(), public.channel_big_enough(bigint), public.runs_channel(uuid, bigint), public.tend_channel(bigint), public.on_chat_people(),
  public.club_sign(bigint) from public, anon, authenticated;
revoke execute on function public.channel_people(bigint), public.send_message(bigint, uuid, text, uuid, uuid, text[], boolean, text), public.read_photo(uuid),
  public.make_channel(bigint, text, boolean, text[]), public.add_to_channel(bigint, text[]), public.leave_channel(bigint, text), public.set_title(bigint, text, text, boolean),
  public.set_club_sign(bigint, text, text), public.make_club_link(bigint, integer, integer, boolean), public.end_club_link(bigint), public.see_club_link(text), public.use_club_link(text),
  public.decide_asks(bigint, text[], text[]), public.club_logo(bigint, text), public.owner_photo(uuid), public.owner_keep_photo(uuid) from public, anon;
grant execute on function public.channel_people(bigint) to authenticated;
grant execute on function public.send_message(bigint, uuid, text, uuid, uuid, text[], boolean, text) to authenticated;
grant execute on function public.read_photo(uuid) to authenticated;
grant execute on function public.make_channel(bigint, text, boolean, text[]) to authenticated;
grant execute on function public.add_to_channel(bigint, text[]) to authenticated;
grant execute on function public.leave_channel(bigint, text) to authenticated;
grant execute on function public.set_title(bigint, text, text, boolean) to authenticated;
grant execute on function public.set_club_sign(bigint, text, text) to authenticated;
grant execute on function public.make_club_link(bigint, integer, integer, boolean) to authenticated;
grant execute on function public.end_club_link(bigint) to authenticated;
grant execute on function public.see_club_link(text) to authenticated;
grant execute on function public.use_club_link(text) to authenticated;
grant execute on function public.decide_asks(bigint, text[], text[]) to authenticated;
grant execute on function public.club_logo(bigint, text) to authenticated;
grant execute on function public.owner_photo(uuid) to authenticated;
grant execute on function public.owner_keep_photo(uuid) to authenticated;
