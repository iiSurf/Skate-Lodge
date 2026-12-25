-- Messaging someone in your club (0079). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
grant execute on function pg_temp.want(boolean, text) to public;
create function pg_temp.lk(x text) returns text language sql as $$ select '1.1.' || rpad(x, 60, 'x') $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select ('79000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on function pg_temp.lk(text), pg_temp.mid(integer) to public;
create function pg_temp.u(x text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000079' || x)::uuid $$;
grant execute on function pg_temp.u(text) to public;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.u(x), 'cm.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1','f1','a2']) x;
update public.kill_switches set enabled = false where name = 'signups';
-- Ada, Bo and Cy: grown, in the club. Tia: under 18, in the club, Bo's friend. Tim: under 18, in the club. Dee: grown, in no club. Eli: grown, in another club.
insert into public.profiles (id, username, age_band) select pg_temp.u(v.i), v.n, v.g from (values ('a1','ada_cm','18+'),('b1','bo_cm','18+'),('c1','cy_cm','18+'),('d1','dee_cm','18+'),('e1','eli_cm','18+'),('f1','tia_cm','13-17'),('a2','tim_cm','13-17')) v(i, n, g);
select public.make_friends(pg_temp.u('b1'), pg_temp.u('f1'));
with c as (insert into public.clubs (name, status, asked_by) values ('Clubmates Test Club', 'approved', pg_temp.u('a1')) returning id)
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.u(v.i), v.r from c, (values ('a1', 'admin'), ('b1', 'skater'), ('c1', 'skater'), ('f1', 'skater'), ('a2', 'skater')) v(i, r);
with c as (insert into public.clubs (name, status, asked_by) values ('Elsewhere Club', 'approved', pg_temp.u('e1')) returning id)
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.u('e1'), 'admin' from c;
create temp table ch (k text primary key, id bigint);
grant all on ch to public;
insert into ch select 'club', id from public.clubs where name = 'Clubmates Test Club';
insert into ch select 'other', id from public.clubs where name = 'Elsewhere Club';
create function pg_temp.c(x text) returns bigint language sql as $$ select id from ch where k = x $$;
create function pg_temp.may(who text) returns boolean language sql as $$ select (p ->> 'can_message')::boolean from jsonb_array_elements(public.club_people(pg_temp.c('club')) -> 'people') p where p ->> 'username' = who $$;
create function pg_temp.friend(who text) returns jsonb language sql as $$ select f from jsonb_array_elements(public.my_chats() -> 'friends') f where f ->> 'username' = who $$;
grant execute on function pg_temp.c(text), pg_temp.may(text), pg_temp.friend(text) to public;

-- ---------- the list ----------
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(jsonb_array_length(public.club_people(pg_temp.c('club')) -> 'people') = 5, 'everyone in the club, yourself too');
select pg_temp.want(pg_temp.may('bo_cm') and pg_temp.may('cy_cm') and not pg_temp.may('ada_cm'), 'clubmates, never yourself');
select pg_temp.want(pg_temp.may('tia_cm') and pg_temp.may('tim_cm') and (public.friend_profile('tim_cm') ->> 'can_message')::boolean, 'and the list never points out who is under 18');
select pg_temp.want((public.club_people(pg_temp.c('club')) ->> 'open')::boolean, 'on to start with');
select pg_temp.want(public.club_people(pg_temp.c('other')) = '{"ok": false}', 'not another club''s');
select pg_temp.want((public.my_chats() #>> '{clubs,0,people}')::int = 5, 'how many are in it');
select pg_temp.act_as(pg_temp.u('d1'));
select pg_temp.want(public.club_people(pg_temp.c('club')) = '{"ok": false}' and public.club_people(null) = '{"ok": false}', 'nor for someone in no club');
select pg_temp.want(public.chat_with('ada_cm') = '{"ok": false}', 'someone in no club can''t write to a member');
select pg_temp.act_as(pg_temp.u('e1'));
select pg_temp.want(public.chat_with('ada_cm') = '{"ok": false}', 'nor someone from another club');

-- ---------- under 18, both ways round ----------
select pg_temp.act_as(pg_temp.u('a2'));
select pg_temp.want(not pg_temp.may('ada_cm') and not pg_temp.may('tia_cm') and public.chat_with('ada_cm') = '{"ok": false}' and public.chat_with('tia_cm') = '{"ok": false}', 'under 18: friends only');
select pg_temp.want(public.club_people(pg_temp.c('club')) -> 'open' = 'null' and public.set_club_messages(true) = '{"ok": false}', 'and no switch to turn on');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(public.chat_with('tim_cm') = '{"ok": false}' and public.chat_with('tia_cm') = '{"ok": false}', 'an adult never reaches them');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.chat_with('tia_cm') = '{"ok": false, "why": "ages"}' and not pg_temp.may('tia_cm'), 'not even as a friend and a clubmate');
reset role;
select pg_temp.want((select n from public.safety_tries where user_id = pg_temp.u('a1') and kind = 'dm') = 2, 'refused tries count, so a club can''t be gone through name by name');

-- ---------- two clubmates ----------
select pg_temp.act_as(pg_temp.u('a1'));
insert into ch select 'ab', (public.chat_with('bo_cm') ->> 'chat')::bigint;
select pg_temp.want(pg_temp.c('ab') is not null, 'a chat with a clubmate');
select pg_temp.want(pg_temp.friend('bo_cm') is null, 'not listed until something is written');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) -> 'people' ? 'bo_cm', 'opened with their picture, before a word is written');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(pg_temp.friend('ada_cm') is null, 'nor told that someone opened one');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(public.send_message(pg_temp.c('ab'), pg_temp.mid(1), pg_temp.lk('hi')) = '{"ok": true}', 'sent');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(pg_temp.friend('ada_cm') @> jsonb_build_object('new', 1, 'can_write', true, 'club', pg_temp.c('club'), 'on', null), 'now it is, with the club you share and never whether they''re on');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) #>> '{chat,with}' = 'ada_cm' and public.send_message(pg_temp.c('ab'), pg_temp.mid(2), pg_temp.lk('yo')) = '{"ok": true}', 'read and answered');
select pg_temp.want((public.read_chat(pg_temp.c('ab')) #>> '{chat,mate}')::bigint = pg_temp.c('club'), 'and which club you share');
select pg_temp.want(jsonb_array_length(public.newest_lines() -> 'lines') >= 1, 'its newest line comes with the rest');
select pg_temp.want((public.friend_profile('ada_cm') ->> 'can_message')::boolean and public.friend_profile('ada_cm') -> 'since' = 'null', 'and their page says so');
select pg_temp.act_as(pg_temp.u('c1'));
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}' and not (public.send_message(pg_temp.c('ab'), pg_temp.mid(90), pg_temp.lk('me')) ->> 'ok')::boolean, 'nobody else, clubmate or not');

-- ---------- the switch ----------
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.set_club_messages(false) = '{"ok": true, "open": false}' and public.set_club_messages(null) = '{"ok": false}', 'turned off');
select pg_temp.want(not pg_temp.may('cy_cm') and public.chat_with('cy_cm') = '{"ok": false}', 'off is off both ways');
select pg_temp.want((public.read_chat(pg_temp.c('ab')) ->> 'ok')::boolean and not (public.read_chat(pg_temp.c('ab')) #>> '{chat,can_write}')::boolean, 'what was written can still be read, and nothing more written');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(not (public.send_message(pg_temp.c('ab'), pg_temp.mid(91), pg_temp.lk('no')) ->> 'ok')::boolean, 'by the other either');
select pg_temp.want((public.chat_with('bo_cm') ->> 'chat')::bigint = pg_temp.c('ab'), 'and Direct message still opens what was said');
select pg_temp.act_as(pg_temp.u('c1'));
select pg_temp.want(public.chat_with('bo_cm') = public.chat_with('tim_cm') and pg_temp.may('bo_cm') and pg_temp.may('tim_cm'), 'switched off and under 18 look the same');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.chat_with('tia_cm') = '{"ok": false, "why": "ages"}', 'friends are as they were');
select public.set_club_messages(true);
select pg_temp.want((public.read_chat(pg_temp.c('ab')) #>> '{chat,can_write}')::boolean, 'and on again');

-- ---------- friends, and not friends any more ----------
reset role;
select public.make_friends(pg_temp.u('a1'), pg_temp.u('b1'));
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want((select count(*) from jsonb_array_elements(public.my_chats() -> 'friends') f where f ->> 'username' = 'bo_cm') = 1 and not pg_temp.friend('bo_cm') ? 'club', 'listed once, as a friend');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) #> '{chat,mate}' = 'null', 'a friend is a friend');
select public.remove_friend('bo_cm');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}' and pg_temp.friend('bo_cm') is null and public.my_chats() -> 'closed' = '["bo_cm"]', 'removing a friend closes the chat, clubmates or not');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.chat_with('ada_cm') = '{"ok": false}', 'someone who was removed can''t open it again');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}', 'and it stays closed');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want((public.chat_with('bo_cm') ->> 'chat')::bigint = pg_temp.c('ab'), 'the one who removed them can');
select pg_temp.want((public.read_chat(pg_temp.c('ab')) ->> 'ok')::boolean, 'which opens it again');

-- ---------- a block ----------
select pg_temp.act_as(pg_temp.u('b1'));
select public.block_user('ada_cm');
reset role;
-- (One transaction in the tests, so now() stands still: the block came after the words.)
update public.blocks set at = clock_timestamp() where user_id = pg_temp.u('b1');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}' and public.chat_with('ada_cm') = '{"ok": false}' and pg_temp.may('ada_cm') is null, 'gone from the list, and no chat');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}' and public.chat_with('bo_cm') = '{"ok": false}' and pg_temp.may('bo_cm') is null and not (public.send_message(pg_temp.c('ab'), pg_temp.mid(92), pg_temp.lk('no')) ->> 'ok')::boolean, 'nor for the other');
select pg_temp.want(public.report_closed_chat('bo_cm', 'unkind') = '{"ok": true}', 'what was written can still be reported');
reset role;
select pg_temp.want((select ended_at is not null from public.chats where id = pg_temp.c('ab')), 'and it is deleted in time, like a friend''s');
-- (The report blocked them too.)
delete from public.blocks where user_id = pg_temp.u('a1');
select pg_temp.act_as(pg_temp.u('b1'));
select public.unblock_user('ada_cm');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(public.chat_with('bo_cm') = '{"ok": false}', 'unblocked, but the one who was blocked can''t open it again');

-- ---------- blocked with no chat between them ----------
select public.block_user('cy_cm');
select public.unblock_user('cy_cm');
select pg_temp.act_as(pg_temp.u('c1'));
select pg_temp.want(public.chat_with('ada_cm') = '{"ok": false}', 'blocked, then unblocked: they don''t write first');
select pg_temp.act_as(pg_temp.u('a1'));
select public.block_user('dee_cm');
select public.unblock_user('dee_cm');
select public.block_user('tim_cm');
select public.unblock_user('tim_cm');
reset role;
select pg_temp.want((select count(*) from public.chats c where pg_temp.u('d1') in (c.a, c.b) and c.closed_to = array[pg_temp.u('d1')]) = 1 and not exists (select 1 from public.chats c where pg_temp.u('a2') in (c.a, c.b)), 'in a club you share later too, and nothing kept about anyone under 18');

-- ---------- removed with no chat between them ----------
select public.make_friends(pg_temp.u('a1'), pg_temp.u('c1'));
select pg_temp.act_as(pg_temp.u('a1'));
select public.remove_friend('cy_cm');
select pg_temp.want(public.my_chats() -> 'closed' = '["bo_cm"]', 'nothing to report where nothing was written');
select pg_temp.act_as(pg_temp.u('c1'));
select pg_temp.want(public.chat_with('ada_cm') = '{"ok": false}', 'nor start one');
reset role;
select public.make_friends(pg_temp.u('a1'), pg_temp.u('c1'));
select pg_temp.want((select ended_at is null and closed_to is null from public.chats where a = least(pg_temp.u('a1'), pg_temp.u('c1')) and b = greatest(pg_temp.u('a1'), pg_temp.u('c1'))), 'friends again: open to both');
update public.chats set ended_at = now() - interval '61 days' where a = least(pg_temp.u('a1'), pg_temp.u('c1')) and b = greatest(pg_temp.u('a1'), pg_temp.u('c1'));
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(pg_temp.friend('cy_cm') -> 'chat' = 'null', 'a friend''s closed chat isn''t given out: pressing Message opens it');
reset role;
select public.tidy_messages();
select pg_temp.want(exists (select 1 from public.chats where a = least(pg_temp.u('a1'), pg_temp.u('c1')) and b = greatest(pg_temp.u('a1'), pg_temp.u('c1'))), 'and friends'' words are never deleted');
delete from public.friends where a = least(pg_temp.u('a1'), pg_temp.u('c1')) and b = greatest(pg_temp.u('a1'), pg_temp.u('c1'));
delete from public.chats where a = least(pg_temp.u('a1'), pg_temp.u('c1')) and b = greatest(pg_temp.u('a1'), pg_temp.u('c1'));

-- ---------- leaving the club ----------
select pg_temp.act_as(pg_temp.u('a1'));
insert into ch select 'ac', (public.chat_with('cy_cm') ->> 'chat')::bigint;
select public.send_message(pg_temp.c('ac'), pg_temp.mid(3), pg_temp.lk('bye'));
select pg_temp.act_as(pg_temp.u('c1'));
select pg_temp.want(pg_temp.friend('ada_cm') is not null, 'there');
select public.leave_club(pg_temp.c('club'));
select pg_temp.want(pg_temp.friend('ada_cm') is null and public.my_chats() -> 'closed' = '["ada_cm"]' and public.chat_with('ada_cm') = '{"ok": false}', 'leaving closes it');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(not (public.send_message(pg_temp.c('ac'), pg_temp.mid(93), pg_temp.lk('wait')) ->> 'ok')::boolean and public.read_chat(pg_temp.c('ac')) = '{"ok": false}', 'both ways');
reset role;
select pg_temp.want((select ended_at is not null from public.chats where id = pg_temp.c('ac')) and not exists (select 1 from public.message_alerts where chat_id = pg_temp.c('ac')), 'ended, with no alert left waiting');

-- ---------- how many new chats in a day ----------
insert into public.safety_tries (user_id, day, kind, n) values (pg_temp.u('b1'), (now() at time zone 'America/Los_Angeles')::date, 'dm', 20) on conflict (user_id, day, kind) do update set n = 20;
delete from public.chats where id = pg_temp.c('ab');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.chat_with('ada_cm') = '{"ok": false, "why": "limit"}', 'twenty new ones a day');

-- ---------- paused club, paused account, no two-step ----------
reset role;
delete from public.safety_tries where kind = 'dm';
select pg_temp.act_as(pg_temp.u('b1'));
insert into ch select 'ab2', (public.chat_with('ada_cm') ->> 'chat')::bigint;
select public.send_message(pg_temp.c('ab2'), pg_temp.mid(4), pg_temp.lk('hm'));
reset role;
update public.clubs set status = 'paused' where id = pg_temp.c('club');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(public.read_chat(pg_temp.c('ab2')) = '{"ok": false}' and public.club_people(pg_temp.c('club')) = '{"ok": false}', 'a paused club gives nobody a way in');
reset role;
update public.clubs set status = 'approved' where id = pg_temp.c('club');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want((public.read_chat(pg_temp.c('ab2')) ->> 'ok')::boolean, 'and it is back with the club');
reset role;
update public.clubs set status = 'paused' where id = pg_temp.c('club');
select public.tidy_messages();
select pg_temp.want((select ended_at is not null from public.chats where id = pg_temp.c('ab2')), 'paused for longer: ended once a day, so it is deleted in time');
update public.clubs set status = 'approved' where id = pg_temp.c('club');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want((public.chat_with('ada_cm') ->> 'chat')::bigint = pg_temp.c('ab2'), 'and Direct message opens it when the club is back');

-- ---------- the president, across a block ----------
reset role;
update public.club_members set board = true where club_id = pg_temp.c('club') and user_id = pg_temp.u('b1');
select pg_temp.act_as(pg_temp.u('b1'));
select public.block_user('ada_cm');
select pg_temp.act_as(pg_temp.u('a1'));
select pg_temp.want(pg_temp.may('bo_cm') and public.chat_with('bo_cm') = '{"ok": false}', 'sees the board member as on the club''s page, and nothing says who blocked whom');
select pg_temp.want((public.my_chats() #>> '{clubs,0,people}')::int = jsonb_array_length(public.club_people(pg_temp.c('club')) -> 'people'), 'and the count is the list''s');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.want(pg_temp.may('ada_cm') is null, 'the one who blocked doesn''t see them');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('b1'), 'role', 'authenticated', 'aal', 'aal1')::text, false);
do $$ begin perform public.club_people(1); raise exception 'TEST FAILED: no two-step'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.set_club_messages(false); raise exception 'TEST FAILED: no two-step for the switch'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin raise notice 'ok: club messages'; end $$;
