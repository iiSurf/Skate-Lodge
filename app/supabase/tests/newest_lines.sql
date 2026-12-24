-- Tries to see a chat's newest line without being in it (0069) in a real Postgres. Made-up emails and names.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.lk(x text) returns text language sql as $$ select '1.1.' || rpad(x, 60, 'x') $$;
create temp table k (n text primary key, id bigint);
grant all on k to public;
create function pg_temp.c(x text) returns bigint language sql as $$ select id from k where n = x $$;
-- What the list would show for one chat: "who|the words' first letters", or null.
create function pg_temp.line(x text) returns text language sql as $$
  select coalesce(l ->> 'from', '') || '|' || coalesce(rtrim(substr(l ->> 'body', 5), 'x'), '') from jsonb_array_elements(public.newest_lines() -> 'lines') l where (l ->> 'chat')::bigint = pg_temp.c(x) $$;
grant execute on function pg_temp.act_as(uuid), pg_temp.want(boolean, text), pg_temp.lk(text), pg_temp.c(text), pg_temp.line(text) to public;

reset role;
update public.kill_switches set enabled = true where name in ('signups', 'messages');
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000069' || x)::uuid, x || '.line@example.com' from unnest(array['a1','b1','c1','d1','e1']) x;
insert into public.profiles (id, username, age_band) select ('00000000-0000-0000-0000-0000000069' || x)::uuid, y || '_line', '18+' from unnest(array['a1','b1','c1','d1','e1'], array['ada','bea','cal','dot','out']) t(x, y);
insert into public.clubs (name, status, checked_at) values ('Newest Line Club', 'approved', now());
insert into k select 'club', id from public.clubs where name = 'Newest Line Club';
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('club'), '00000000-0000-0000-0000-0000000069a1', 'admin');
insert into public.club_members (club_id, user_id, role) select pg_temp.c('club'), ('00000000-0000-0000-0000-0000000069' || x)::uuid, 'skater' from unnest(array['b1','c1','d1']) x;
insert into k select 'main', id from public.chats where club_id = pg_temp.c('club') and main;
select public.make_friends('00000000-0000-0000-0000-0000000069a1', '00000000-0000-0000-0000-0000000069b1');

select pg_temp.act_as('00000000-0000-0000-0000-0000000069a1');
select pg_temp.want(public.newest_lines() = '{"ok": true, "lines": []}'::jsonb, 'nothing written yet: no lines');
insert into k select 'locked', (public.make_channel(pg_temp.c('club'), 'board', true, array['bea_line']) ->> 'chat')::bigint;
insert into k select 'dm', (public.chat_with('bea_line') ->> 'chat')::bigint;
-- A locked channel takes messages from four people on, and this one has two: written as the database's own hand.
reset role;
insert into public.messages (id, chat_id, sender, body) values
  ('00000000-0000-4000-8000-000000006901', pg_temp.c('main'), '00000000-0000-0000-0000-0000000069c1', pg_temp.lk('one')),
  ('00000000-0000-4000-8000-000000006902', pg_temp.c('main'), '00000000-0000-0000-0000-0000000069b1', pg_temp.lk('two')),
  ('00000000-0000-4000-8000-000000006903', pg_temp.c('locked'), '00000000-0000-0000-0000-0000000069b1', pg_temp.lk('secret')),
  ('00000000-0000-4000-8000-000000006904', pg_temp.c('dm'), '00000000-0000-0000-0000-0000000069b1', pg_temp.lk('private'));
insert into public.messages (id, chat_id, sender, body, parent) values ('00000000-0000-4000-8000-000000006905', pg_temp.c('main'), '00000000-0000-0000-0000-0000000069c1', pg_temp.lk('reply'), '00000000-0000-4000-8000-000000006901');

select pg_temp.act_as('00000000-0000-0000-0000-0000000069a1');
select pg_temp.want(pg_temp.line('main') = 'bea_line|two' and pg_temp.line('locked') = 'bea_line|secret' and pg_temp.line('dm') = 'bea_line|private', 'each chat''s newest, never a reply inside a thread');
select pg_temp.want(jsonb_array_length(public.newest_lines() -> 'lines') = 3, 'one line for each chat');
reset role;
select pg_temp.want(not exists (select 1 from public.chat_reads where user_id = '00000000-0000-0000-0000-0000000069a1'), 'looking at the list marks nothing as read');
select pg_temp.act_as('00000000-0000-0000-0000-0000000069b1');
select pg_temp.want((select (l ->> 'mine')::boolean from jsonb_array_elements(public.newest_lines() -> 'lines') l where (l ->> 'chat')::bigint = pg_temp.c('dm')), 'your own is marked as yours');

-- ---------- people who aren't in it ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000069c1');
select pg_temp.want(pg_temp.line('main') = 'bea_line|two' and pg_temp.line('locked') is null and pg_temp.line('dm') is null, 'a clubmate gets nothing of a locked channel or a friends'' chat');
select pg_temp.want(public.newest_lines()::text not like '%secret%' and public.newest_lines()::text not like '%private%', 'not anywhere in the answer');
select pg_temp.act_as('00000000-0000-0000-0000-0000000069e1');
select pg_temp.want(public.newest_lines() = '{"ok": true, "lines": []}'::jsonb, 'someone outside the club gets nothing');
reset role;
set role anon;
do $$ begin perform public.newest_lines(); raise exception 'TEST FAILED: signed out'; exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- blocked, paused, deleted ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000069d1');
select public.block_user('bea_line');
select pg_temp.want(pg_temp.line('main') = 'cal_line|one', 'someone you blocked: the newest you can still read');
select pg_temp.act_as('00000000-0000-0000-0000-0000000069b1');
select pg_temp.want((select public.delete_message('00000000-0000-4000-8000-000000006902') ->> 'ok')::boolean, 'deleted');
select pg_temp.act_as('00000000-0000-0000-0000-0000000069a1');
select pg_temp.want(pg_temp.line('main') = 'cal_line|one', 'a deleted message is no line');
reset role;
insert into public.messages (id, chat_id, sender, body, official) values ('00000000-0000-4000-8000-000000006906', pg_temp.c('main'), '00000000-0000-0000-0000-0000000069a1', pg_temp.lk('club'), true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000069a1');
select pg_temp.want(pg_temp.line('main') = 'Newest Line Club|club' and not (select (l ->> 'mine')::boolean from jsonb_array_elements(public.newest_lines() -> 'lines') l where (l ->> 'chat')::bigint = pg_temp.c('main')), 'a post from the club says the club, not who pressed Send');
select public.block_user('bea_line');
select pg_temp.want(pg_temp.line('dm') is null, 'a friendship that ended: its chat has no line');
reset role;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000069c1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000069c1');
do $$ begin perform public.newest_lines(); raise exception 'TEST FAILED: a paused account'; exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end $$;

-- ---------- left the club, removed from a channel, switched off ----------
reset role;
delete from public.club_members where user_id = '00000000-0000-0000-0000-0000000069b1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000069b1');
select pg_temp.want(public.newest_lines() = '{"ok": true, "lines": []}'::jsonb, 'left the club: nothing');
reset role;
update public.kill_switches set enabled = false where name = 'messages';
select pg_temp.act_as('00000000-0000-0000-0000-0000000069a1');
select pg_temp.want(public.newest_lines() = '{"ok": false, "why": "off"}'::jsonb, 'switched off');
reset role;
update public.kill_switches set enabled = true where name = 'messages';
