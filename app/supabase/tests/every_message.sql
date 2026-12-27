-- An alert for every message, and one that arrives (0096). net.http_post is a stand-in that writes down what would be sent. Made-up names only.
\set ON_ERROR_STOP 1
reset role;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.id(x text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000096' || x)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000096' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.lk(x text) returns text language sql as $$ select '1.1.' || rpad(x, 60, 'x') $$;
create temp table ch (k text primary key, id bigint);
create temp table got (k text primary key, j jsonb);
create function pg_temp.c(x text) returns bigint language sql as $$ select id from ch where k = x $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select ('96000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
grant all on ch, got to public;
grant execute on function pg_temp.want(boolean, text), pg_temp.lk(text), pg_temp.mid(integer), pg_temp.c(text), pg_temp.id(text) to public;
-- Who has an alert waiting to ring, by letter.
create function pg_temp.due() returns text language sql as $$ select coalesce(string_agg(right(user_id::text, 2), ' ' order by user_id), '') from public.message_alerts where pushed_at is null and ring_at <= now() $$;

update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(x), 'em.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1','f1','a9']) x;
update public.kill_switches set enabled = false where name = 'signups';
update public.kill_switches set enabled = true where name in ('messages', 'push');
insert into public.profiles (id, username, age_band) select pg_temp.id(v.i), v.n, '18+' from (values ('a1','pia_em'),('b1','bo_em'),('c1','sam_em'),('d1','tess_em'),('e1','kit_em'),('f1','out_em'),('a9','una_em')) v(i, n);
with c as (insert into public.clubs (name, status, asked_by) values ('Every Message Club', 'approved', pg_temp.id('a1')) returning id) insert into ch select 'club', id from c;
insert into public.club_members (club_id, user_id, role) select pg_temp.c('club'), pg_temp.id(v.i), v.r from (values ('a1','admin'),('b1','skater'),('c1','skater'),('d1','skater'),('e1','skater')) v(i, r);
insert into ch select 'gen', id from public.chats where club_id = pg_temp.c('club') and main;
insert into public.push_phones (user_id, endpoint, p256dh, auth) select pg_temp.id(x), 'https://web.push.apple.com/em' || x, 'B' || repeat('A', 86), repeat('A', 22) from unnest(array['a1','b1','c1','d1']) x;

-- ---------- an ordinary message alerts everyone in the club but its writer ----------
drop schema if exists net cascade;
truncate public.message_alerts, public.push_tries, public.push_tickets;
select pg_temp.act_as('b1');
select pg_temp.want((public.send_message(pg_temp.c('gen'), pg_temp.mid(1), pg_temp.lk('one')) ->> 'ok')::boolean, 'a message goes through with no pg_net at all');
reset role;
select pg_temp.want(pg_temp.due() = 'a1 c1 d1 e1', 'everyone but the writer, and nobody outside the club');
select pg_temp.want(not exists (select 1 from public.push_tickets), 'and nothing was asked for');

-- ---------- sent from the database, with a ticket and nothing else ----------
create schema net;
create table net.asked (url text, body jsonb, headers jsonb, ms integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 2000) returns bigint language sql as $$
  insert into net.asked values (url, body, headers, timeout_milliseconds) returning 1::bigint $$;
truncate public.message_alerts;
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(2), pg_temp.lk('two'));
reset role;
select pg_temp.want((select count(*) = 1 and bool_and(url = 'https://skate-lodge.vercel.app/api/push' and body = '{}' and headers ->> 'authorization' ~ '^Ticket [0-9a-f]{64}$') from net.asked), 'the message itself asks the site to send');
select pg_temp.want((select public.take_push_ticket(substr(headers ->> 'authorization', 8)) from net.asked), 'with a ticket that works');
select pg_temp.want((select not public.take_push_ticket(substr(headers ->> 'authorization', 8)) from net.asked), 'once');

-- ---------- claimed, retried until it's said to have gone ----------
insert into got values ('first', public.push_due_messages());
select pg_temp.want((select jsonb_array_length(j) = 3 and j::text not like '%xxx%' and not j::text like '%Every%' and (select bool_and(not (x ->> 'at')::boolean and (select count(*) from jsonb_object_keys(x)) = 6) from jsonb_array_elements(j) x) from got where k = 'first'), 'three phones, with no words and no names');
select pg_temp.want(public.push_due_messages() = '[]', 'claimed: nobody else sends the same ones');
truncate net.asked;
select pg_temp.want(not public.ring_messages(), 'nothing due, nothing asked');
-- One got through; the other two didn't, and nobody said so (the server may have stopped halfway).
select public.push_sent((select jsonb_build_array(j -> 0) from got where k = 'first'));
select pg_temp.want((select count(*) = 2 and bool_and(tries = 1 and next_at > now() + interval '50 seconds') from public.push_tries), 'the others wait a minute');
update public.push_tries set next_at = now() - interval '1 second';
select pg_temp.want(public.ring_messages(), 'then the timer asks again');
insert into got values ('again', public.push_due_messages());
select pg_temp.want((select jsonb_array_length(j) = 2 from got where k = 'again') and (select bool_and(tries = 2 and next_at > now() + interval '110 seconds') from public.push_tries), 'only those two, waiting longer');
-- A new message while one is on its way: the old answer doesn't cross out the new one.
update public.message_alerts set pushed_at = now() - interval '1 minute', rang_at = now() - interval '1 minute';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(3), pg_temp.lk('three'));
reset role;
insert into got values ('newer', public.push_due_messages());
select public.push_sent((select j from got where k = 'again'));
select pg_temp.want((select count(*) = 3 from public.push_tries), 'an answer about the last alert leaves the new one');
select public.push_sent((select j from got where k = 'newer'));
select pg_temp.want(not exists (select 1 from public.push_tries), 'all gone through');
select public.push_sent('null'), public.push_sent('{"a":1}'), public.push_sent(null);
-- Tried seven times, or read meanwhile: it stops.
insert into public.push_tries (phone_id, tries, next_at) select id, 7, now() - interval '1 second' from public.push_phones where user_id = pg_temp.id('a1');
insert into public.push_tries (phone_id, tries, next_at) select id, 1, now() - interval '1 second' from public.push_phones where user_id = pg_temp.id('c1');
delete from public.message_alerts where user_id = pg_temp.id('c1');
select pg_temp.want(public.push_due_messages() = '[]', 'neither rings again');
select pg_temp.want(not exists (select 1 from public.push_tries), 'and both are cleared');

-- ---------- every message rings again, 15 seconds apart ----------
update public.message_alerts set pushed_at = now() - interval '5 seconds', rang_at = now() - interval '5 seconds';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(4), pg_temp.lk('four'));
reset role;
select pg_temp.want((select bool_and(pushed_at is null and ring_at between now() + interval '9 seconds' and now() + interval '11 seconds') from public.message_alerts where user_id <> pg_temp.id('c1')), 'five seconds after the last one: in ten more');
update public.message_alerts set ring_at = now() - interval '1 second';
select pg_temp.want(jsonb_array_length(public.push_due_messages()) = 3, 'and then it does ring');
truncate public.push_tries;
-- Long after 20 in a day.
update public.push_sends set messages = 300;
update public.push_sends set messages = 900;
update public.message_alerts set pushed_at = null, ring_at = now(), rang_seq = 0;
select pg_temp.want(jsonb_array_length(public.push_due_messages()) = 3, 'a busy day never goes quiet');
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(40), pg_temp.lk('forty'));
reset role;
select pg_temp.want((select bool_and(pushed_at is null and ring_at > now() + interval '4 minutes') from public.message_alerts where user_id <> pg_temp.id('c1')), 'past 500 in a day one chat rings every five minutes, and nothing is dropped');
delete from public.push_sends;

-- ---------- someone looking at the chat ----------
truncate public.message_alerts, public.push_tries;
select pg_temp.act_as('c1');
select public.mark_chat_read(pg_temp.c('gen'), 9999), public.looking_at(pg_temp.c('gen'));
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(5), pg_temp.lk('five'));
reset role;
select pg_temp.want(pg_temp.due() = 'a1 d1 e1' and (select ring_at > now() + interval '15 seconds' from public.message_alerts where user_id = pg_temp.id('c1')), 'they get 20 seconds to read it first');
-- More messages don't push it further away: a page left open in a busy chat still rings.
update public.message_alerts set ring_at = now() + interval '5 seconds' where user_id = pg_temp.id('c1');
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(81), pg_temp.lk('busy'));
reset role;
select pg_temp.want((select ring_at < now() + interval '6 seconds' from public.message_alerts where user_id = pg_temp.id('c1')), 'counted from the first one waiting');
select pg_temp.act_as('c1');
select public.mark_chat_read(pg_temp.c('gen'), 9999);
reset role;
select pg_temp.want(not exists (select 1 from public.message_alerts where user_id = pg_temp.id('c1')), 'read: no alert');
update public.chat_reads set looked_at = now() - interval '1 minute';
select pg_temp.act_as('f1');
select public.looking_at(pg_temp.c('gen'));
reset role;
select pg_temp.want(not exists (select 1 from public.chat_reads where user_id = pg_temp.id('f1')), 'an outsider leaves no mark');

-- ---------- @, threads, a block, a locked channel ----------
truncate public.message_alerts, public.push_tries;
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(6), pg_temp.lk('six'), p_at => array['sam_em', 'out_em']);
reset role;
select pg_temp.want(pg_temp.due() = 'a1 c1 d1 e1' and (select array_agg(user_id) = array[pg_temp.id('c1')] from public.message_alerts where mention), 'everyone, and the one it names is told so');
select pg_temp.want((select count(*) filter (where (x ->> 'at')::boolean) = 1 and count(*) = 3 from jsonb_array_elements(public.push_due_messages()) x), 'on their phone only');
truncate public.message_alerts, public.push_tries;
select pg_temp.act_as('d1');
select pg_temp.want((public.send_message(pg_temp.c('gen'), pg_temp.mid(7), pg_temp.lk('reply'), p_thread => pg_temp.mid(6), p_at => array['pia_em']) ->> 'ok')::boolean, 'a reply');
reset role;
select pg_temp.want(pg_temp.due() = 'a1 b1 c1', 'a reply alerts the writer it answers, whoever it names, and whoever that thread named before');
truncate public.message_alerts;
insert into public.blocks (user_id, blocked) values (pg_temp.id('d1'), pg_temp.id('b1'));
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(8), pg_temp.lk('eight'));
reset role;
select pg_temp.want(pg_temp.due() = 'a1 c1 e1', 'a block stops the alert, without a word');
truncate public.message_alerts;
select pg_temp.act_as('a1');
insert into ch select 'lock', (public.make_channel(pg_temp.c('club'), 'board', true, array['bo_em', 'sam_em', 'kit_em']) ->> 'chat')::bigint;
select pg_temp.want((public.send_message(pg_temp.c('lock'), pg_temp.mid(9), pg_temp.lk('nine')) ->> 'ok')::boolean, 'a locked channel');
reset role;
select pg_temp.want(pg_temp.due() = 'b1 c1 e1', 'only those in it');

-- ---------- what was read or taken back never rings ----------
truncate public.message_alerts, public.push_tries, public.chat_reads, public.thread_reads, public.blocks;
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(50), pg_temp.lk('asks'));
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(51), pg_temp.lk('answers'), p_thread => pg_temp.mid(50));
reset role;
select pg_temp.want((select count(*) = 1 from jsonb_array_elements(public.push_due_messages()) x join public.push_phones p on p.id = (x ->> 'id')::bigint and p.user_id = pg_temp.id('c1')), 'the reply rings once');
truncate public.push_tries;
-- That reply stays unread. Sam reads the channel as it comes.
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(52), pg_temp.lk('now'));
select pg_temp.act_as('c1');
select public.mark_chat_read(pg_temp.c('gen'), 999999);
reset role;
select pg_temp.want((select pushed_at = rang_at from public.message_alerts where user_id = pg_temp.id('c1') and chat_id = pg_temp.c('gen')), 'a message that was read doesn''t ring for the old reply');
-- The other way round: a new reply waiting, and a channel message after it that is read.
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(53), pg_temp.lk('another'), p_thread => pg_temp.mid(50)), public.send_message(pg_temp.c('gen'), pg_temp.mid(54), pg_temp.lk('more'));
select pg_temp.act_as('c1');
select public.mark_chat_read(pg_temp.c('gen'), 999999);
reset role;
select pg_temp.want((select pushed_at is null from public.message_alerts where user_id = pg_temp.id('c1') and chat_id = pg_temp.c('gen')), 'the reply nobody has read still rings');
select pg_temp.act_as('c1');
select public.mark_chat_read(pg_temp.c('gen'), 999999, pg_temp.mid(50));
select public.mark_chat_read(pg_temp.c('gen'), 999999, pg_temp.mid(6)); -- named in that one, further up
reset role;
select pg_temp.want(not exists (select 1 from public.message_alerts where user_id = pg_temp.id('c1')), 'all read');
-- Sent, rung, sent again, both taken back, and sent once more: not before the 15 seconds are up.
select public.make_friends(pg_temp.id('b1'), pg_temp.id('d1'));
select pg_temp.act_as('b1');
insert into ch select 'bd', (public.chat_with('tess_em') ->> 'chat')::bigint;
select public.send_message(pg_temp.c('bd'), pg_temp.mid(60), pg_temp.lk('a'));
reset role;
select public.push_due_messages();
truncate public.push_tries;
update public.message_alerts set pushed_at = now() - interval '2 seconds', rang_at = now() - interval '2 seconds' where chat_id = pg_temp.c('bd');
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('bd'), pg_temp.mid(61), pg_temp.lk('b')), public.delete_message(pg_temp.mid(60));
select public.delete_message(pg_temp.mid(61));
reset role;
select pg_temp.want((select pushed_at = rang_at from public.message_alerts where chat_id = pg_temp.c('bd')), 'taken back: quiet, and it remembers');
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('bd'), pg_temp.mid(62), pg_temp.lk('c'));
reset role;
select pg_temp.want((select ring_at between now() + interval '12 seconds' and now() + interval '14 seconds' from public.message_alerts where chat_id = pg_temp.c('bd')), 'so it can''t ring any faster');
-- And one more while that one waits: it waits with it (found 2026-12-27: the third of three quick messages rang at once).
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('bd'), pg_temp.mid(65), pg_temp.lk('quick'));
reset role;
select pg_temp.want((select pushed_at is null and ring_at between now() + interval '12 seconds' and now() + interval '14 seconds' from public.message_alerts where chat_id = pg_temp.c('bd')), 'three quick messages ring once now and once when the 15 seconds are up');
-- A try that failed: not again once it's read, taken back, or the account is paused, whatever else is unread.
create function pg_temp.again() returns bigint language sql as $$ update public.push_tries set next_at = now() - interval '1 second'; select jsonb_array_length(public.push_due_messages())::bigint $$;
truncate public.message_alerts, public.push_tries;
insert into public.message_alerts (user_id, chat_id, pushed_at, rang_at) values (pg_temp.id('d1'), pg_temp.c('gen'), now() - interval '2 days', now() - interval '2 days');
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('bd'), pg_temp.mid(63), pg_temp.lk('d'));
reset role;
select pg_temp.want(jsonb_array_length(public.push_due_messages()) = 1 and pg_temp.again() = 1, 'unread: tried again');
update public.profiles set closed_at = now() where id = pg_temp.id('d1');
select pg_temp.want(pg_temp.again() = 0, 'never to a paused account');
update public.profiles set closed_at = null where id = pg_temp.id('d1');
insert into public.push_tries (phone_id, since) select id, now() - interval '1 minute' from public.push_phones where user_id = pg_temp.id('d1');
select pg_temp.want(pg_temp.again() = 1, 'still unread');
select pg_temp.act_as('d1');
select public.mark_chat_read(pg_temp.c('bd'), 999999);
reset role;
select pg_temp.want(pg_temp.again() = 0, 'read somewhere else: no more tries, though another chat is unread');
update public.messages set at = at - interval '2 minutes'; -- 20 a minute each, and this file writes more
-- The same with an old reply left unread in the very same chat: read is read (second look, 2026-12-27).
truncate public.message_alerts, public.push_tries, public.chat_reads, public.thread_reads;
create function pg_temp.of(who text) returns bigint language sql as $$ select count(*) from public.push_tries t join public.push_phones p on p.id = t.phone_id where p.user_id = pg_temp.id(who) $$;
select pg_temp.act_as('d1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(70), pg_temp.lk('root'));
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(71), pg_temp.lk('old'), p_thread => pg_temp.mid(70));
reset role;
select public.push_due_messages();
truncate public.push_tries;
update public.message_alerts set pushed_at = now() - interval '1 day', rang_at = now() - interval '1 day';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(72), pg_temp.lk('new'));
reset role;
select public.push_due_messages();
select pg_temp.want(pg_temp.of('d1') = 1, 'the new one is owed');
select pg_temp.act_as('d1');
select public.mark_chat_read(pg_temp.c('gen'), 999999);
reset role;
select pg_temp.again();
select pg_temp.want(pg_temp.of('d1') = 0, 'read before the second try: that phone stays quiet');
-- Two in a row that never got through, and only the second is read: the first is still owed.
truncate public.push_tries;
update public.message_alerts set pushed_at = now() - interval '1 day', rang_at = now() - interval '1 day';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(73), pg_temp.lk('first'));
reset role;
select public.push_due_messages();
update public.message_alerts set pushed_at = now() - interval '1 minute', rang_at = now() - interval '1 minute';
update public.push_tries set since = now() - interval '2 minutes', tries = 6, next_at = now() + interval '3 hours';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(74), pg_temp.lk('second'), p_thread => pg_temp.mid(70));
reset role;
select public.push_due_messages();
select pg_temp.want((select t.tries = 1 from public.push_tries t join public.push_phones p on p.id = t.phone_id where p.user_id = pg_temp.id('d1')), 'a new message starts the tries over');
select pg_temp.act_as('d1');
select public.mark_chat_read(pg_temp.c('gen'), 999999, pg_temp.mid(70));
reset role;
select pg_temp.again();
select pg_temp.want(pg_temp.of('d1') = 1, 'the first of the two is unread, so it is still tried');

update public.messages set at = at - interval '2 minutes'; -- 20 a minute each, and this file writes more
-- ---------- each thread's people, the waits, a mention once, a block, rows from before ----------
truncate public.message_alerts, public.push_tries;
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(75), pg_temp.lk('oops'), p_thread => pg_temp.mid(70));
select public.delete_message(pg_temp.mid(75));
reset role;
truncate public.message_alerts;
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(76), pg_temp.lk('reply'), p_thread => pg_temp.mid(70));
reset role;
select pg_temp.want(pg_temp.due() = 'c1 d1', 'someone who took their reply back is still in the thread, as its unread count says');
update public.message_alerts set ring_at = now() + interval '10 seconds';
insert into got values ('early', public.push_due_messages());
select pg_temp.want((select j = '[]' from got where k = 'early') and (select bool_and(pushed_at is null) from public.message_alerts), 'nothing goes before its time, whoever else is rung');
update public.message_alerts set ring_at = now() - interval '2 days', at = now() - interval '2 days';
insert into got values ('stale', public.push_due_messages());
select pg_temp.want((select j = '[]' from got where k = 'stale'), 'two days old: too late to ring');
truncate public.message_alerts, public.push_tries;
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(77), pg_temp.lk('hey'), p_at => array['sam_em']), public.send_message(pg_temp.c('gen'), pg_temp.mid(78), pg_temp.lk('plain'));
reset role;
insert into got values ('named', public.push_due_messages());
select pg_temp.want((select count(*) = 1 from got, jsonb_array_elements(j) x where k = 'named' and (x ->> 'at')::boolean), 'named, then a plain one before it rang: still told so');
-- The mention never got through, and a plain message comes: the next try still says so.
update public.message_alerts set pushed_at = now() - interval '1 minute', rang_at = now() - interval '1 minute';
update public.push_tries set since = now() - interval '2 minutes';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(80), pg_temp.lk('plain'));
reset role;
insert into got values ('still', public.push_due_messages());
select pg_temp.want((select count(*) = 1 from got, jsonb_array_elements(j) x where k = 'still' and (x ->> 'at')::boolean), 'a mention that didn''t get through is still a mention');
-- It's read on a computer, and a plain reply is still owed: the next try, and the next message, are only messages.
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(82), pg_temp.lk('mine'));
select pg_temp.act_as('d1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(83), pg_temp.lk('plain'), p_thread => pg_temp.mid(82));
select pg_temp.act_as('c1');
select public.mark_chat_read(pg_temp.c('gen'), 999999);
reset role;
update public.message_alerts set ring_at = now() where pushed_at is null;
insert into got values ('read1', public.push_due_messages());
select pg_temp.want((select count(*) = 1 from got, jsonb_array_elements(j) x join public.push_phones p on p.id = (x ->> 'id')::bigint where k = 'read1' and p.user_id = pg_temp.id('c1') and not (x ->> 'at')::boolean), 'the @ was read: what''s left is only a message');
update public.push_tries set next_at = now() - interval '1 second';
insert into got values ('read2', public.push_due_messages());
select pg_temp.want((select count(*) = 1 from got, jsonb_array_elements(j) x join public.push_phones p on p.id = (x ->> 'id')::bigint where k = 'read2' and p.user_id = pg_temp.id('c1') and not (x ->> 'at')::boolean), 'and so is the next try');
-- Named again, and that one rings and gets through, still unread.
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(84), pg_temp.lk('named'), p_at => array['sam_em']);
reset role;
update public.message_alerts set ring_at = now() where pushed_at is null;
select public.push_due_messages();
truncate public.push_tries;
update public.message_alerts set pushed_at = now() - interval '1 minute', rang_at = now() - interval '1 minute';
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(79), pg_temp.lk('plain'));
reset role;
insert into got values ('after', public.push_due_messages());
select pg_temp.want((select count(*) = 3 and not bool_or((x ->> 'at')::boolean) from got, jsonb_array_elements(j) x where k = 'after'), 'a later one is only a message');
truncate public.push_tries;
select pg_temp.want((select public.still_to_ring(pg_temp.id('c1'), pg_temp.c('gen'), m.seq - 1) and not public.still_to_ring(pg_temp.id('c1'), pg_temp.c('gen'), m.seq) from public.messages m where m.id = pg_temp.mid(79)), 'unread, and after it nothing');
insert into public.blocks (user_id, blocked) values (pg_temp.id('c1'), pg_temp.id('b1'));
select pg_temp.want((select not public.still_to_ring(pg_temp.id('c1'), pg_temp.c('gen'), m.seq - 1) from public.messages m where m.id = pg_temp.mid(79)), 'words from someone blocked are never owed');
delete from public.blocks;
-- Holding the row can only be tried with two connections, so this only looks that it's there.
select pg_temp.want((select prosrc like '%and l.chat_id = p_chat for update;%' from pg_proc where oid = 'public.mark_chat_read(bigint,bigint,uuid)'::regprocedure), 'reading holds the alert row first');
truncate public.message_alerts, public.push_tries, public.chat_reads, public.thread_reads;
insert into public.message_alerts (user_id, chat_id, pushed_at, rang_at) values (pg_temp.id('d1'), pg_temp.c('gen'), now() - interval '2 days', now() - interval '2 days');

-- Two chats: one never got through, a second came later and was read. The first is still owed.
insert into public.push_tries (phone_id, since) select id, now() - interval '1 minute' from public.push_phones where user_id = pg_temp.id('d1');
update public.message_alerts set pushed_at = now() - interval '30 seconds', rang_at = now() - interval '30 seconds' where user_id = pg_temp.id('d1') and chat_id = pg_temp.c('gen');
select pg_temp.act_as('b1');
select public.send_message(pg_temp.c('bd'), pg_temp.mid(64), pg_temp.lk('e'));
reset role;
select public.push_due_messages();
select pg_temp.act_as('d1');
select public.mark_chat_read(pg_temp.c('bd'), 999999);
reset role;
select pg_temp.want(pg_temp.again() = 1, 'the one that is still unread is tried again');

-- ---------- a direct message, every time ----------
truncate public.message_alerts, public.push_tries;
select public.make_friends(pg_temp.id('a1'), pg_temp.id('c1'));
select pg_temp.act_as('a1');
insert into ch select 'dm', (public.chat_with('sam_em') ->> 'chat')::bigint;
select public.send_message(pg_temp.c('dm'), pg_temp.mid(10), pg_temp.lk('ten'));
reset role;
select pg_temp.want(pg_temp.due() = 'c1' and jsonb_array_length(public.push_due_messages()) = 1, 'the friend');
update public.message_alerts set pushed_at = now() - interval '16 seconds', rang_at = now() - interval '16 seconds';
select pg_temp.act_as('a1');
select public.send_message(pg_temp.c('dm'), pg_temp.mid(11), pg_temp.lk('eleven'));
reset role;
select pg_temp.want(pg_temp.due() = 'c1' and jsonb_array_length(public.push_due_messages()) = 1, 'and again with the first unread');

-- ---------- nobody calls these but the server; the switches; a broken site ----------
select pg_temp.want(not has_function_privilege('authenticated', 'public.push_sent(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.ring_messages()', 'execute') and not has_function_privilege('authenticated', 'public.still_to_ring(uuid,bigint,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.push_due_messages()', 'execute') and not has_table_privilege('authenticated', 'public.push_tries', 'select')
  and not has_function_privilege('anon', 'public.looking_at(bigint)', 'execute'), 'locked');
update public.message_alerts set pushed_at = null, ring_at = now() - interval '1 second';
update public.kill_switches set enabled = false where name = 'push';
select pg_temp.want(not public.ring_messages() and public.push_due_messages() = '[]', 'switched off');
update public.kill_switches set enabled = true where name = 'push';
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 2000) returns bigint language plpgsql as $$ begin raise exception 'broken'; end $$;
select pg_temp.act_as('a1');
select pg_temp.want((public.send_message(pg_temp.c('dm'), pg_temp.mid(12), pg_temp.lk('twelve')) ->> 'ok')::boolean, 'the message is kept even if its alert can''t start');
reset role;
select pg_temp.want(exists (select 1 from public.messages where id = pg_temp.mid(12)) and exists (select 1 from public.message_alerts where user_id = pg_temp.id('c1') and pushed_at is null), 'and its alert waits for the timer');
-- A phone that's gone takes its line with it.
insert into public.push_tries (phone_id) select id from public.push_phones where user_id = pg_temp.id('c1') on conflict do nothing;
delete from public.push_phones where user_id = pg_temp.id('c1');
select pg_temp.want(not exists (select 1 from public.push_tries t join public.push_phones p on p.id = t.phone_id where p.user_id = pg_temp.id('c1')), 'gone together');
drop schema net cascade;
-- Alerts from before 0096 are given a last ring. Last in this file, because it runs the whole of 0096 again.
select pg_temp.want((select count(*) > 0 from public.message_alerts), 'some rows to try it on');
update public.message_alerts set pushed_at = now() where pushed_at is null;
update public.message_alerts set rang_at = null, rang_seq = 0;
\ir ../migrations/0096_every_message_rings.sql
select pg_temp.want((select bool_and(l.rang_at = l.pushed_at and l.rang_seq = (select max(m.seq) from public.messages m where m.chat_id = l.chat_id and m.at <= l.pushed_at)) from public.message_alerts l where l.pushed_at is not null), 'rows from before');
