-- 0097: two people at the same moment, and sessions with nothing in them. Run after every_message.sql, on the same database. Made-up people only.
-- One connection can't race itself, so what each side holds is read off the rows as it reaches for the next one.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000097' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Moment Club' $$;
create function pg_temp.chat(n text) returns bigint language sql security definer as $$ select id from public.chats where club_id = pg_temp.club() and (name = n or (n = 'main' and main)) $$;
create function pg_temp.sale() returns bigint language sql security definer as $$ select id from public.club_fundraisers where club_id = pg_temp.club() $$;

reset role;
update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'mo.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'mo_' || x, '18+', now() - interval '90 days' from unnest(array['a1','a2','a3','a4','a5']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Moment Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role, board, since) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, x = 'a1', now() - interval '80 days' from unnest(array['a1','a2','a3','a4']) x;

-- What this transaction holds, looked at from triggers that sit between the steps.
create table public.held_test (n serial, what text, held boolean);
create function public.look_test() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  mine xid := pg_current_xact_id()::xid;
  v_club bigint := (select id from public.clubs where name = 'Moment Club');
  pair bigint;
begin
  if tg_name = 'on_member_d_look' then -- after on_member_chats, before on_member_gone_life
    insert into public.held_test (what, held) select 'leaving: chat', c.xmax = mine or c.xmin = mine from public.chats c where c.club_id = v_club;
  elsif tg_table_name = 'fundraiser_places' then
    insert into public.held_test (what, held) select 'free_time: member', m.xmax = mine from public.club_members m where m.club_id = v_club and m.user_id = old.user_id;
  elsif tg_table_name = 'chat_people' then
    insert into public.held_test (what, held) select 'leave_channel: member', m.xmax = mine from public.club_members m where m.club_id = v_club and m.user_id = old.user_id;
  elsif tg_table_name = 'messages' then
    insert into public.held_test (what, held) select 'post: fundraiser', f.xmax = mine from public.club_fundraisers f where f.club_id = v_club;
  elsif tg_table_name = 'friend_asks' then
    pair := hashtextextended('pair:' || least(new.from_id, (select id from public.profiles where username = new.username))::text || greatest(new.from_id, (select id from public.profiles where username = new.username))::text, 0);
    insert into public.held_test (what, held) select 'ask: pair', exists (select 1 from pg_catalog.pg_locks l where l.locktype = 'advisory' and coalesce(l.pid, 0) = pg_backend_pid() and l.granted
      and l.classid::bigint = ((pair >> 32) & 4294967295) and l.objid::bigint = (pair & 4294967295));
  end if;
  return null;
end;
$$;
create trigger on_member_d_look after delete on public.club_members for each row execute function public.look_test();
create trigger look_test after delete on public.fundraiser_places for each row execute function public.look_test();
create trigger look_test after delete on public.chat_people for each row execute function public.look_test();
create trigger look_test after insert on public.messages for each row execute function public.look_test();
create trigger look_test after insert or update on public.friend_asks for each row execute function public.look_test();

select pg_temp.act_as('a1');
select pg_temp.want((public.make_channel(pg_temp.club(), 'side', false) ->> 'ok')::boolean and (public.make_channel(pg_temp.club(), 'secret', true, array['mo_a2', 'mo_a3']) ->> 'ok')::boolean, 'the channels');
reset role;
insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people, made_by) values (pg_temp.club(), 'Wash', 'Lot', public.la_today() + 3, '10:00', '12:00', 60, 2, pg_temp.id('a1'));
select pg_temp.act_as('a1');
select pg_temp.want((public.post_fundraiser(pg_temp.sale(), pg_temp.chat('main'), '60000000-0000-4000-8000-000000009701', '1.1.' || repeat('A', 60)) ->> 'ok')::boolean, 'posted');
select pg_temp.act_as('a2');
select pg_temp.want((public.take_time(pg_temp.sale(), 0, 'Ari') ->> 'ok')::boolean, 'a time taken');
select pg_temp.act_as('a4');
select pg_temp.want((public.take_time(pg_temp.sale(), 1, 'Bo') ->> 'ok')::boolean, 'another taken');
-- Taken off a time, by the board and by yourself.
select pg_temp.act_as('a1');
select pg_temp.want((public.free_time(pg_temp.sale(), 0, 'mo_a2') ->> 'ok')::boolean, 'taken off');
select pg_temp.want(not (public.free_time(pg_temp.sale(), 0, 'mo_a2') ->> 'ok')::boolean and not (public.free_time(pg_temp.sale(), 0, 'nobody_here') ->> 'ok')::boolean, 'nothing to take off');
-- Out of a locked channel: by the president, and on your own.
select pg_temp.want((public.leave_channel(pg_temp.chat('secret'), 'mo_a2') ->> 'ok')::boolean, 'taken out');
select pg_temp.act_as('a3');
select pg_temp.want((public.leave_channel(pg_temp.chat('secret')) ->> 'ok')::boolean, 'left it');
select pg_temp.act_as('a4');
select pg_temp.want(not (public.leave_channel(pg_temp.chat('secret')) ->> 'ok')::boolean, 'not in it');
-- Leaving with a time still to come and alerts waiting.
select pg_temp.want((public.leave_club(pg_temp.club()) ->> 'ok')::boolean, 'left the club');
reset role;
select pg_temp.want(not exists (select 1 from public.fundraiser_places where user_id = pg_temp.id('a4')) and not exists (select 1 from public.message_alerts where user_id = pg_temp.id('a4')), 'their time and alerts went');
-- Asked, asked again while it waits, and every name answered the same.
select pg_temp.act_as('a2');
select pg_temp.want((public.ask_friend('mo_a3') ->> 'ok')::boolean and (public.ask_friend('mo_a3') ->> 'ok')::boolean, 'asked twice');
select pg_temp.want(public.ask_friend(null) = '{"ok": true}' and public.ask_friend('') = '{"ok": true}' and public.ask_friend('mo_a2') = '{"ok": true}', 'nobody, and yourself');
select pg_temp.act_as('a3');
select pg_temp.want((public.ask_friend('mo_a2') ->> 'ok')::boolean, 'asked back');
reset role;
select pg_temp.want(public.are_friends(pg_temp.id('a2'), pg_temp.id('a3')) and not exists (select 1 from public.friend_asks where username in ('mo_a2', 'mo_a3')), 'friends, and nothing left waiting');
select pg_temp.want(bool_and(held), what || ' held first') from public.held_test group by what;
select pg_temp.want((select count(distinct what) from public.held_test) = 5 and (select count(*) from public.held_test where what = 'leaving: chat') = 3, 'every step was looked at');
drop trigger on_member_d_look on public.club_members;
drop trigger look_test on public.fundraiser_places;
drop trigger look_test on public.chat_people;
drop trigger look_test on public.messages;
drop trigger look_test on public.friend_asks;
drop function public.look_test();
drop table public.held_test;

-- ---------- sessions with nothing in them ----------
create function pg_temp.pays(p text) returns boolean language sql security definer as $$ select i.eligible from public.xp_items(pg_temp.id('a5')) i where i.kind = 'session' and i.ref = p $$;
select pg_temp.act_as('a5');
insert into public.practice_sessions (id, date, minutes, saved_at, note) select 'mo-empty' || n, (now() at time zone 'America/Los_Angeles')::date, 0, now(), case n when 4 then '   ' else '' end from generate_series(1, 4) n;
select pg_temp.want(pg_temp.pays('mo-empty1') is false and pg_temp.pays('mo-empty4') is false, 'started and ended at once earns nothing');
select pg_temp.want((public.my_progress() ->> 'total')::integer = 0 and (public.my_progress() #>> '{week,sessions}')::integer = 0 and not coalesce((public.my_progress() #>> '{week,met}')::boolean, false), 'and never the weekly goal');
insert into public.practice_sessions (id, date, minutes, saved_at, note) values ('mo-minute', (now() at time zone 'America/Los_Angeles')::date, 1, now(), ''), ('mo-note', (now() at time zone 'America/Los_Angeles')::date, 0, now(), 'Good edges'), ('mo-skill', (now() at time zone 'America/Los_Angeles')::date, 0, now(), '');
insert into public.practice_entries (session_id, position, skill_id, stars) values ('mo-skill', 0, 'pre-free-skate.spin', 3);
select pg_temp.want(pg_temp.pays('mo-minute') and pg_temp.pays('mo-note') and pg_temp.pays('mo-skill'), 'a minute, a note or a skill counts');
select pg_temp.want((public.my_progress() #>> '{week,sessions}')::integer = 3, 'three toward the goal');
-- Filled in later that day, an empty one counts.
update public.practice_sessions set minutes = 45, saved_at = now() where id = 'mo-empty2';
select pg_temp.want(pg_temp.pays('mo-empty2'), 'minutes added afterwards count');

-- Weeks later: a first note pays nothing for that old day. Other words in a note, and a note on a session with minutes or a skill, change nothing.
reset role;
update public.profiles set created_at = now() - interval '60 days' where id = pg_temp.id('a5');
set session_replication_role = replica; -- as if kept that day: no trigger marks them late
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, note, first_synced_at) select pg_temp.id('a5'), v.id, (now() at time zone 'America/Los_Angeles')::date - 20, v.m, now() - interval '20 days', v.note, now() - interval '20 days'
  from (values ('mo-old-empty', 0, ''), ('mo-old-note', 0, 'Spins'), ('mo-old-minutes', 30, ''), ('mo-old-skill', 0, '')) v(id, m, note);
insert into public.practice_entries (user_id, session_id, position, skill_id, stars) values (pg_temp.id('a5'), 'mo-old-skill', 0, 'pre-free-skate.spin', 3);
set session_replication_role = default;
select pg_temp.want(not pg_temp.pays('mo-old-empty') and pg_temp.pays('mo-old-note') and pg_temp.pays('mo-old-minutes') and pg_temp.pays('mo-old-skill'), 'as they were');
select pg_temp.act_as('a5');
update public.practice_sessions set note = note || 'x', saved_at = now() where id like 'mo-old-%';
select pg_temp.want(not pg_temp.pays('mo-old-empty'), 'a note weeks later pays nothing');
select pg_temp.want(pg_temp.pays('mo-old-note') and pg_temp.pays('mo-old-minutes') and pg_temp.pays('mo-old-skill'), 'and takes nothing from the others');
-- The same day, a note on an empty one counts.
update public.practice_sessions set note = 'Edges', saved_at = now() where id = 'mo-empty3';
select pg_temp.want(pg_temp.pays('mo-empty3'), 'a note the same day counts');

-- Safe to run twice.
reset role;
\ir ../migrations/0097_same_moment.sql
select pg_temp.want((select count(*) from (values ('on_member_chats'), ('free_time'), ('leave_channel'), ('post_fundraiser'), ('ask_friend'), ('xp_items'), ('stamp_row_facts')) v(n)
  where (select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = v.n) = 1) = 7, 'one of each');
select pg_temp.want(not has_function_privilege('authenticated', 'public.xp_items(uuid)', 'execute'), 'xp_items stays out of reach');
