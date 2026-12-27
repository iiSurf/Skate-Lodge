-- An alert for every message, and one that arrives (the owner, 2026-12-26: "I really want this app to be reliable and notify when a message is made").
-- Run after 0095, once the new pages are live: the site before this one can't say which alerts got through, so each would ring again. Safe to run twice.
--
-- Before this: an ordinary message in a channel alerted nobody; a second message stayed quiet until the first was read; after 20 in a day the rest were
-- dropped; the writer's own phone had to stay open to start them; and one hiccup at Apple's or Google's alert service lost them.
--
-- What could someone do with this? Make phones ring by writing a lot: 20 messages a minute and 500 a day each, as before, and one chat rings a phone at most
-- once every 15 seconds, or every 5 minutes after 500 rings in a day. A block stops it, and so does leaving. An alert still says only that there's a message, or that someone mentioned you.

alter table public.message_alerts add column if not exists ring_at timestamptz not null default now();
alter table public.message_alerts add column if not exists mention boolean not null default false;
-- seq: the newest message it's owed for. rang_at and rang_seq: when it last rang, and for which message.
alter table public.message_alerts add column if not exists seq bigint not null default 0;
alter table public.message_alerts add column if not exists rang_at timestamptz;
alter table public.message_alerts add column if not exists rang_seq bigint not null default 0;
-- owed_after: a try that is still waiting is owed for what came after this one.
alter table public.message_alerts add column if not exists owed_after bigint not null default 0;
update public.message_alerts l set rang_at = l.pushed_at, rang_seq = coalesce((select max(m.seq) from public.messages m where m.chat_id = l.chat_id and m.at <= l.pushed_at), 0)
  where l.rang_at is null and l.pushed_at is not null;
-- When someone last had this chat open and was using the page. Nobody is shown it.
alter table public.chat_reads add column if not exists looked_at timestamptz;

-- One line for each phone an alert is owed to. It goes once Apple's or Google's service has taken the alert, or the message has been read; until then it is
-- tried again, seven times over about four and a half hours.
create table if not exists public.push_tries (
  phone_id bigint primary key references public.push_phones (id) on delete cascade,
  turn integer not null default 1,
  tries integer not null default 0,
  next_at timestamptz not null default now(),
  mention boolean not null default false,
  made_at timestamptz not null default now(),
  since timestamptz not null default now() -- when it was first owed, kept while newer messages join it
);
create index if not exists push_tries_next on public.push_tries (next_at);
alter table public.push_tries enable row level security;
revoke all on public.push_tries from public, anon, authenticated;

-- Is there anything unread here that this person hasn't been alerted to? p_after is the last message that rang.
create or replace function public.still_to_ring(p_uid uuid, p_chat bigint, p_after bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  with h as materialized (select public.hidden_from(p_uid) as hide)
  select exists (select 1 from public.messages x, h where x.chat_id = p_chat and x.parent is null and x.seq > p_after and x.gone_at is null and x.sender <> p_uid
      and (x.official or x.sender <> all (h.hide)) and x.seq > coalesce((select r.seq from public.chat_reads r where r.chat_id = p_chat and r.user_id = p_uid), 0))
    or exists (select 1 from h, lateral public.new_in_threads(p_uid, p_chat, h.hide) t join public.messages z on z.parent = t.root where z.seq > p_after and z.gone_at is null
      and z.sender <> p_uid and (z.official or z.sender <> all (h.hide)) and z.seq > coalesce((select r.seq from public.thread_reads r where r.root = t.root and r.user_id = p_uid), 0));
$$;
revoke all on function public.still_to_ring(uuid, bigint, bigint) from public, anon, authenticated;

-- "I have this chat open": from the page, every 10 seconds or so while someone is using it.
create or replace function public.looking_at(p_chat bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  update public.chat_reads r set looked_at = now() where r.chat_id = p_chat and r.user_id = auth.uid() and (r.looked_at is null or r.looked_at < now() - interval '5 seconds');
end;
$$;
revoke all on function public.looking_at(bigint) from public, anon;
grant execute on function public.looking_at(bigint) to authenticated;

-- Asks the site to send what's due, if anything is, with a ticket that works once (0062). Called by every message, and by the timer every 20
-- seconds. If the site hasn't answered for ten minutes it's asked every five instead.
create or replace function public.ring_messages()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  ticket text;
  slow boolean := extract(epoch from now())::bigint % 300 < 20;
begin
  if not public.push_on() or not public.messages_on() or to_regnamespace('net') is null or not (
    exists (select 1 from public.message_alerts l where l.pushed_at is null and l.ring_at <= now() and l.at > now() - interval '1 day' and (slow or l.ring_at > now() - interval '10 minutes')
      and exists (select 1 from public.push_phones p where p.user_id = l.user_id))
    or exists (select 1 from public.push_tries t where t.next_at <= now() and t.tries < 7 and t.made_at > now() - interval '1 day' and (slow or t.next_at > now() - interval '10 minutes'))) then
    return false;
  end if;
  delete from public.push_tickets where hash in (select x.hash from public.push_tickets x where x.made_at < now() - interval '2 minutes' for update skip locked);
  ticket := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.push_tickets (hash) values (sha256(convert_to(ticket, 'UTF8')));
  perform net.http_post(url := 'https://skate-lodge.vercel.app/api/push', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Ticket ' || ticket), timeout_milliseconds := 30000);
  return true;
end;
$$;
revoke all on function public.ring_messages() from public, anon, authenticated, service_role;

-- For the site's server only: every phone an alert is owed to now. Each is claimed for a minute or more, and comes back unless push_sent says it went.
create or replace function public.push_due_messages()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
  who uuid[];
  ats uuid[];
  out jsonb;
begin
  with due as (
    select l.user_id, l.chat_id from public.message_alerts l where l.pushed_at is null and l.ring_at <= now() order by l.ring_at, l.user_id, l.chat_id limit 1000 for update skip locked
  ), marked as (
    update public.message_alerts l set pushed_at = now(), rang_at = now(), rang_seq = l.seq,
        owed_after = case when exists (select 1 from public.push_tries t join public.push_phones p on p.id = t.phone_id where p.user_id = l.user_id and t.since <= l.rang_at) then l.owed_after else l.rang_seq end
      from due where l.user_id = due.user_id and l.chat_id = due.chat_id returning l.user_id, l.at, l.mention
  )
  select coalesce(array_agg(distinct k.user_id), '{}'), coalesce(array_agg(distinct k.user_id) filter (where k.mention), '{}') into who, ats from marked k where k.at > now() - interval '1 day';
  if not public.push_on() or not public.messages_on() then
    return '[]'::jsonb;
  end if;
  if cardinality(who) > 0 then
    delete from public.push_sends where day < today - 1;
    insert into public.push_sends as s (user_id, day, messages) select u, today, 1 from unnest(who) u order by u
      on conflict (user_id, day) do update set messages = least(s.messages + 1, 1000);
    insert into public.push_tries as t (phone_id, mention)
      select p.id, p.user_id = any (ats) from public.push_phones p join public.profiles f on f.id = p.user_id and f.closed_at is null
        where p.user_id = any (who) order by p.id
      on conflict (phone_id) do update set turn = t.turn + 1, tries = 0, next_at = now(), made_at = now(), mention = t.mention or excluded.mention;
  end if;
  -- Read or deleted by now, the account paused, or tried enough.
  delete from public.push_tries t where t.phone_id in (select x.phone_id from public.push_tries x join public.push_phones p on p.id = x.phone_id
    where x.next_at <= now() and (x.tries >= 7 or x.made_at < now() - interval '1 day' or not exists (
      select 1 from public.message_alerts l join public.profiles f on f.id = l.user_id and f.closed_at is null where l.user_id = p.user_id and l.rang_at >= x.since
        and public.still_to_ring(l.user_id, l.chat_id, l.owed_after)))
    for update of x skip locked);
  with next as (
    select t.phone_id from public.push_tries t where t.next_at <= now() order by t.next_at, t.phone_id limit 500 for update skip locked
  ), taken as (
    update public.push_tries t set tries = t.tries + 1, next_at = now() + (array[1, 2, 5, 15, 60, 180, 360])[t.tries + 1] * interval '1 minute'
      from next where t.phone_id = next.phone_id returning t.phone_id, t.turn, t.mention, t.since
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'id', k.phone_id, 'turn', k.turn,
      -- "Someone mentioned you" only while one that names them is still unread.
      'at', k.mention and exists (select 1 from public.message_mentions n join public.messages m on m.id = n.message_id and m.gone_at is null
        join public.message_alerts l on l.user_id = n.user_id and l.chat_id = m.chat_id and l.rang_at >= k.since
        where n.user_id = p.user_id and m.seq > coalesce(case when m.parent is null then (select r.seq from public.chat_reads r where r.chat_id = m.chat_id and r.user_id = n.user_id)
          else (select r.seq from public.thread_reads r where r.root = m.parent and r.user_id = n.user_id) end, 0)))), '[]'::jsonb) into out
    from taken k join public.push_phones p on p.id = k.phone_id;
  return out;
end;
$$;
revoke all on function public.push_due_messages() from public, anon, authenticated;
grant execute on function public.push_due_messages() to service_role;

-- For the site's server only: these got through. One that was asked for again meanwhile (another message) has a new turn, and stays.
create or replace function public.push_sent(p_done jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.push_tries t using jsonb_to_recordset(case when jsonb_typeof(p_done) = 'array' then p_done else '[]'::jsonb end) as x (id bigint, turn integer)
    where t.phone_id = x.id and t.turn = x.turn;
$$;
revoke all on function public.push_sent(jsonb) from public, anon, authenticated;
grant execute on function public.push_sent(jsonb) to service_role;

do $do$
declare
  part record;
  def text;
begin
  for part in select * from (values
    -- What has been read never rings, even while a reply in some thread is still unread. The row is held first and the check made in the same step as the
    -- delete, so a message saved at that very moment keeps its alert.
    ('public.mark_chat_read(bigint,bigint,uuid)', $w$  if public.new_in_chat(me, p_chat, '-infinity', public.hidden_from(me)) = 0 then
    delete from public.message_alerts l where l.user_id = me and l.chat_id = p_chat;
  end if;$w$, $w$  perform 1 from public.message_alerts l where l.user_id = me and l.chat_id = p_chat for update;
  delete from public.message_alerts l where l.user_id = me and l.chat_id = p_chat and public.new_in_chat(me, p_chat, '-infinity', public.hidden_from(me)) = 0;
  update public.message_alerts l set pushed_at = l.rang_at where l.user_id = me and l.chat_id = p_chat and l.pushed_at is null and l.rang_at is not null
    and not public.still_to_ring(me, p_chat, l.rang_seq);$w$),
    -- Taken back before it rang: quiet again, still knowing when it last rang, so sending and taking back can't ring any faster.
    ('public.delete_message(uuid)', $w$  delete from public.message_alerts l where l.chat_id = m.chat_id and (l.pushed_at is null$w$, $w$  update public.message_alerts l set pushed_at = l.rang_at where l.chat_id = m.chat_id and l.pushed_at is null and l.rang_at is not null
    and not public.still_to_ring(l.user_id, l.chat_id, l.rang_seq);
  delete from public.message_alerts l where l.chat_id = m.chat_id and (l.pushed_at is null$w$)) v(fn, old, new) loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if strpos(def, part.new) = 0 then
      if (length(def) - length(replace(def, part.old, ''))) / length(part.old) <> 1 then
        raise exception '0096: % is not as expected', part.fn;
      end if;
      execute replace(def, part.old, part.new);
    end if;
  end loop;
end $do$;

do $do$
declare
  def text := pg_get_functiondef('public.send_message(bigint,uuid,text,uuid,uuid,text[],boolean,text)'::regprocedure);
  old text := $w$  -- Alerts: the friend; everyone in the club for a post from the club; whoever was @'d; in a thread, whoever is already in it.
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
      pushed_at = case when l.pushed_at < now() - interval '10 minutes' and (v_official or l.user_id = any (told)
        or public.new_in_chat(l.user_id, l.chat_id, '-infinity', public.hidden_from(l.user_id)) <= 1) then null else l.pushed_at end;
$w$;
  new text := $w$  -- Alerts (the owner, 2026-12-26: "all users in the club should get a notification"): the friend; everyone who can read the channel; in a thread,
  -- whoever wrote or was @'d in it (the same people new_in_threads counts it for). Someone with this chat open in front of them gets it only if they haven't read it 20 seconds later.
  -- Every message rings again, at most once every 15 seconds for one chat (5 minutes after 500 in a day), so nothing waits for someone to look, and nothing is dropped.
  insert into public.message_alerts as l (user_id, chat_id, ring_at, mention, seq)
    select w.id, p_chat, case when exists (select 1 from public.chat_reads r where r.chat_id = p_chat and r.user_id = w.id and r.looked_at > now() - interval '20 seconds')
        then now() + interval '20 seconds' else now() end, w.id = any (told), (select x.seq from public.messages x where x.id = p_id) from (
      select case when c.a = me then c.b else c.a end as id where c.club_id is null
      union
      select m.user_id from public.club_members m where m.club_id = c.club_id and p_thread is null
      union
      select unnest(told)
      union
      select t.sender from public.messages t where c.club_id is not null and p_thread is not null and (t.id = p_thread or t.parent = p_thread)
      union
      select n.user_id from public.message_mentions n join public.messages t on t.id = n.message_id where c.club_id is not null and p_thread is not null and (t.id = p_thread or t.parent = p_thread)) w
    where w.id is not null and w.id <> me and (v_official or public.shown_to(w.id, me)) and (c.club_id is null or public.can_read_chat(w.id, p_chat))
    order by w.id
    on conflict (user_id, chat_id) do update set at = now(), pushed_at = null, seq = excluded.seq,
      mention = excluded.mention or (l.pushed_at is null and l.mention),
      ring_at = greatest(case when l.pushed_at is null then least(l.ring_at, excluded.ring_at) else excluded.ring_at end,
        l.rang_at + case when (select s.messages from public.push_sends s where s.user_id = l.user_id and s.day = public.la_today()) >= 500 then interval '5 minutes' else interval '15 seconds' end);
  -- Sent from here, not by the writer's phone, which may be locked by now. A message is never lost because its alert couldn't start.
  begin
    perform public.ring_messages();
  exception when others then
    raise warning 'ring_messages: %', sqlstate;
  end;
$w$;
begin
  if strpos(def, new) = 0 then
    if (length(def) - length(replace(def, old, ''))) / length(old) <> 1 then
      raise exception '0096: the alerts in send_message are not as expected';
    end if;
    execute replace(def, old, new);
  end if;
end $do$;

-- The timer, for what couldn't go at once: someone who had the chat open and left, two messages close together, and tries that failed.
do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    begin
      execute 'create extension if not exists pg_cron';
      execute 'create extension if not exists pg_net with schema extensions';
      begin
        execute $cron$select cron.schedule('ring-messages', '20 seconds', 'select public.ring_messages()')$cron$;
      exception when others then -- a scheduler too old to count in seconds
        execute $cron$select cron.schedule('ring-messages', '* * * * *', 'select public.ring_messages()')$cron$;
      end;
    exception when others then
      raise warning 'The message timer could not be scheduled (%). Switch on pg_cron and pg_net (Database, Extensions) and run this file again.', sqlerrm;
    end;
  end if;
end $do$;
