-- Tries to break club presidents (0055) in a real Postgres. Made-up emails and names.
\set ON_ERROR_STOP 1
-- What the club's history holds, newest first.
create function pg_temp.hist(p_club bigint) returns jsonb language sql security definer as $$ select coalesce(jsonb_agg(jsonb_build_object('actor', h.actor, 'action', h.action) order by h.at desc, h.id desc), '[]'::jsonb) from public.club_history h where h.club_id = p_club $$;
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
grant execute on function pg_temp.act_as(uuid), pg_temp.want(boolean, text), pg_temp.lk(text), pg_temp.c(text) to public;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000055' || x)::uuid, x || '.pres@example.com' from unnest(array['a1','b1','c1','d1','e1','f1']) x;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values ('00000000-0000-0000-0000-0000000055a1', 'pia_pres', '18+'), ('00000000-0000-0000-0000-0000000055b1', 'ben_pres', '18+'), ('00000000-0000-0000-0000-0000000055c1', 'tia_pres', '13-17'),
  ('00000000-0000-0000-0000-0000000055d1', 'cam_pres', '18+'), ('00000000-0000-0000-0000-0000000055e1', 'out_pres', '18+'), ('00000000-0000-0000-0000-0000000055f1', 'own_pres', '18+');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000055f1', 'owner') on conflict do nothing;

-- ---------- a club starts with one person, its president ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want((public.ask_for_club('President Test Club') ->> 'ok')::boolean, 'asked');
reset role;
insert into k select 'club', id from public.clubs where name = 'President Test Club';
select pg_temp.act_as('00000000-0000-0000-0000-0000000055f1');
select public.decide_club(pg_temp.c('club'), true);
reset role;
insert into k select 'news', id from public.chats where club_id = pg_temp.c('club');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(public.club_roster(pg_temp.c('club')) ->> 'role' = 'admin' and pg_temp.hist(pg_temp.c('club'))::text like '%as its president%', 'the asker is the president');
select pg_temp.want(not (public.make_club_invite(pg_temp.c('club'), 'admin') ->> 'ok')::boolean, 'nobody is invited as president');
-- Running a club gives nothing outside it.
do $$ declare q text; begin
  foreach q in array array['public.owner_clubs()', 'public.owner_name_president(1, ''pia_pres'')', 'public.owner_small_club(1, true)', 'public.review_reports()', 'public.club_requests()', 'public.decide_club(1, true)', 'public.open_reported_messages(''x'')'] loop
    begin execute 'select ' || q; raise exception 'TEST FAILED: a president used %', q; exception when insufficient_privilege then null; end;
  end loop;
end $$;
do $$ begin perform public.set_president(1, auth.uid()); raise exception 'TEST FAILED: the helper is open'; exception when insufficient_privilege then null; end $$;
select pg_temp.want(not (public.send_message(pg_temp.c('news'), gen_random_uuid(), pg_temp.lk('hi')) ->> 'ok')::boolean, 'one member: closed');

-- ---------- the owner opens this one club from its first member ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000055f1');
select public.owner_small_club(pg_temp.c('club'), true);
select pg_temp.want(public.owner_clubs() @> jsonb_build_array(jsonb_build_object('id', pg_temp.c('club'), 'president', 'pia_pres', 'members', 1, 'open_small', true)), 'the owner sees it');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want((public.send_message(pg_temp.c('news'), gen_random_uuid(), pg_temp.lk('hi')) ->> 'ok')::boolean, 'open from the first member');
select pg_temp.want(not (public.read_chat(pg_temp.c('news')) #>> '{chat,small}')::boolean, 'and the page says so');
reset role;
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('club'), '00000000-0000-0000-0000-0000000055b1', 'skater'), (pg_temp.c('club'), '00000000-0000-0000-0000-0000000055c1', 'skater'), (pg_temp.c('club'), '00000000-0000-0000-0000-0000000055d1', 'coach');
do $$ begin insert into public.club_members (club_id, user_id, role) values (pg_temp.c('club'), '00000000-0000-0000-0000-0000000055e1', 'admin'); raise exception 'TEST FAILED: two presidents'; exception when unique_violation then null; end $$;
select public.make_friends('00000000-0000-0000-0000-0000000055a1', '00000000-0000-0000-0000-0000000055c1');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(public.chat_with('tia_pres') ->> 'why' = 'ages', 'direct messages between ages stay closed');

-- ---------- handing over ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000055b1');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'ben_pres') = '{"ok": false}' and public.hand_over_club(pg_temp.c('club'), 'tia_pres') = '{"ok": false}', 'a member can''t take it or give it');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055d1');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'cam_pres') = '{"ok": false}', 'nor a coach');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(public.leave_club(pg_temp.c('club')) ->> 'why' like '%president%', 'the president can''t just leave');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'out_pres') = '{"ok": false}' and public.hand_over_club(pg_temp.c('club'), 'pia_pres') = '{"ok": false}' and public.hand_over_club(pg_temp.c('club'), null) = '{"ok": false}' and public.hand_over_club(null, 'ben_pres') = '{"ok": false}', 'only to another member');
reset role;
update public.profiles set closed_at = now() where username = 'ben_pres';
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'ben_pres') = '{"ok": false}', 'not to a paused account');
reset role;
update public.profiles set closed_at = null where username = 'ben_pres';
insert into public.coach_links (coach, student, club_id) values ('00000000-0000-0000-0000-0000000055a1', '00000000-0000-0000-0000-0000000055c1', pg_temp.c('club'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'ben_pres') = '{"ok": true}', 'handed over');
select pg_temp.want(public.club_roster(pg_temp.c('club')) ->> 'role' = 'coach' and not public.club_roster(pg_temp.c('club')) ? 'x' and not public.club_roster(pg_temp.c('club')) ? 'history', 'a coach still coaches, and no longer runs it');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'pia_pres') = '{"ok": false}' and public.make_channel(pg_temp.c('club'), 'mine', true) = '{"ok": false}' and public.remove_member(pg_temp.c('club'), 'ben_pres') = '{"ok": false}', 'nothing left to take it back with');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055b1');
select pg_temp.want((public.make_channel(pg_temp.c('club'), 'rides') ->> 'ok')::boolean and pg_temp.hist(pg_temp.c('club'))::text like '%made ben_pres the president%', 'the new one runs it, and it is written down');
select pg_temp.want(public.hand_over_club(pg_temp.c('club'), 'cam_pres') = '{"ok": true}', 'and can hand it on');
reset role;
select pg_temp.want((select role from public.club_members where club_id = pg_temp.c('club') and user_id = '00000000-0000-0000-0000-0000000055b1') = 'skater' and (select count(*) from public.club_members where club_id = pg_temp.c('club') and role = 'admin') = 1, 'one president, always');

-- ---------- never stuck (the separate review, 2026-12-22) ----------
insert into public.clubs (name, status) values ('Stuck Test Club', 'approved');
insert into k select 'stuck', id from public.clubs where name = 'Stuck Test Club';
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('stuck'), '00000000-0000-0000-0000-0000000055a1', 'admin'), (pg_temp.c('stuck'), '00000000-0000-0000-0000-0000000055e1', 'skater');
insert into public.blocks (user_id, blocked) values ('00000000-0000-0000-0000-0000000055e1', '00000000-0000-0000-0000-0000000055a1');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(public.leave_club(pg_temp.c('stuck')) = '{"ok": true}', 'a hidden member doesn''t keep the president in');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055f1');
select pg_temp.want(public.owner_name_president(pg_temp.c('stuck'), 'ben_pres') = '{"ok": false}' and public.owner_name_president(pg_temp.c('stuck'), 'out_pres') = '{"ok": true}', 'the owner names who is left');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055e1');
select pg_temp.want(public.leave_club(pg_temp.c('stuck')) = '{"ok": true}', 'the last one leaves');
select pg_temp.act_as('00000000-0000-0000-0000-0000000055f1');
select pg_temp.want(public.owner_name_president(pg_temp.c('stuck'), 'nobody_x') = '{"ok": false}' and public.owner_name_president(pg_temp.c('stuck'), 'ben_pres') = '{"ok": true}', 'an empty club can start again');
select pg_temp.want(public.owner_small_club(-1, true) = '{"ok": false}', 'no such club');
reset role;

-- ---------- a club whose president has gone ----------
delete from auth.users where id = '00000000-0000-0000-0000-0000000055d1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000055f1');
select pg_temp.want(public.owner_clubs() @> jsonb_build_array(jsonb_build_object('id', pg_temp.c('club'), 'president', null)), 'the owner sees it has none');
select pg_temp.want(public.owner_name_president(pg_temp.c('club'), 'out_pres') = '{"ok": false}', 'only a member');
select pg_temp.want(public.owner_name_president(pg_temp.c('club'), 'pia_pres') = '{"ok": true}', 'the owner names one');
select pg_temp.want(public.owner_clubs()::text like '%"president": "pia_pres"%', 'and sees it');
select public.owner_small_club(pg_temp.c('club'), false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000055a1');
select pg_temp.want(not (public.send_message(pg_temp.c('news'), gen_random_uuid(), pg_temp.lk('hi')) ->> 'ok')::boolean, 'three members, switched off: closed again');
reset role;
