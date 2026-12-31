-- Names inside a club, and counting visits (0064). Made-up people only.
\set ON_ERROR_STOP 1

-- What the club's history holds, newest first.
create function pg_temp.hist(p_club bigint) returns jsonb language sql security definer as $$ select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc, h.id desc), '[]'::jsonb) from public.club_history h where h.club_id = p_club $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000064' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', '00000000-0000-0000-0000-0000000064' || who, 'role', 'authenticated', 'aal', 'aal2')::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.no(r jsonb, w text) returns boolean language sql as $$ select not (r ->> 'ok')::boolean and r ->> 'why' = w $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs the club, Bea is on the board, Pam buys, Cam coaches, Ada skates, Yan skates and is 16; Tess and Uma (17) ask; Zed is in another club.
update public.kill_switches set enabled = true where name in ('club_life', 'messages', 'signups');
insert into auth.users (id, email) select pg_temp.id(x), 'cn.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','b1','b2','c1']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, a
  from (values ('a1','pia_cn','18+'),('a2','bea_cn','18+'),('a3','pam_cn','18+'),('a4','cam_cn','18+'),('a5','ada_cn','18+'),('a6','yan_cn','13-17'),('b1','tess_cn','18+'),('b2','uma_cn','13-17'),('c1','zed_cn','18+')) v(x, n, a);
update public.kill_switches set enabled = false where name = 'signups';
create temp table t (club bigint, other bigint, code text, open_code text);
grant all on t to public;
insert into public.clubs (name, status, asked_by, checked_at) values ('Name Club', 'approved', pg_temp.id('a1'), now()), ('Other Name Club', 'approved', pg_temp.id('c1'), now());
insert into t (club, other) select (select id from public.clubs where name = 'Name Club'), (select id from public.clubs where name = 'Other Name Club');
insert into public.club_members (club_id, user_id, role, board, purchaser) select t.club, pg_temp.id(x), r, b, p from t, (values ('a1','admin',false,false),('a2','skater',true,false),('a3','skater',false,true),('a4','coach',false,false),('a5','skater',false,false),('a6','skater',false,false)) v(x, r, b, p);
insert into public.club_members (club_id, user_id, role) select t.other, pg_temp.id('c1'), 'admin' from t;

-- ---------- what a name may be ----------
do $$
declare s text;
begin
  foreach s in array array['Maya Ramos', '  Maya   Ramos ', 'Zoë', 'O''Neil-Smith', 'O’Neil', 'Dr. J', 'Akshita Rao', 'Nazir', 'Nazia Khan', 'Siriporn', 'Irina Slutskaya', 'Babitch', 'Dick Button', '李 明', 'Амина', 'محمد', 'María José', 'Ann (Annie) Lee', repeat('a', 40),
    '佐々木 明子', '野々村 花', '葛' || chr(917760) || '城 花', 'Shiting Zhang', 'Slutter', 'Nazier', 'Ann-Marie O''Neil', 'J.R. Smith', 'St.John', 'กนกพร ศิริ', 'น้ำผึ้ง', 'नेहा शर्मा', 'علي' || chr(8204) || 'رضا', 'Nguyễn Thị Ánh', 'שָׁלוֹם', 'Kōichi', 'Юлия Ким', 'Ελένη'] loop
    if public.clean_name(s) is null then raise exception 'TEST FAILED: a real name is refused: %', s; end if;
  end loop;
  foreach s in array array['', '   ', null, repeat('a', 41), 'visit example.com/x', 'a@b.co', 'Sam 2', '<b>Sam</b>', 'Sam ✓', 'Sam 😀', 'Sam' || chr(8238) || 'x', 'Skate Lodge', 'SkateLodge Team', 'S.k.a.t.e Lodge', 'Fuck Off', 'Shitty Sam', 'Nazi', 'a Bitch', 'motherfucker', '...', '-', chr(8203), 'Z' || repeat(chr(769), 5),
    chr(917760) || chr(917761), 'Skate' || chr(917760) || 'Lodge', 'Sk' || chr(1072) || 'te Lodge', 'Skäte Lodge', 'Fu' || chr(8205) || 'ck Off', 'Skate' || chr(8204) || 'Lodge', 'ก' || repeat(chr(3657), 30), 'Z' || repeat(chr(7620), 30), 'क' || repeat(chr(2375), 9),
    'example.com', 'Sam Example.Co', 'Kowalski, Yan', 'Yan，Kowalski', 'Sam Official', chr(917505) || 'Sam', 'Shits', 'Nazis'] loop
    if public.clean_name(s) is not null then raise exception 'TEST FAILED: kept as a name: %', s; end if;
  end loop;
end $$;
select pg_temp.want(public.clean_name('  Maya   Ramos ') = 'Maya Ramos' and public.clean_name('Maya' || chr(160) || 'Ramos') = 'Maya Ramos' and public.clean_name(E'Maya\nRamos') = 'Maya Ramos', 'spaces are one space');
-- Under 18, only this much of it (js/club/names.js has the same rule, and tests/club-names.test.js the same names).
select pg_temp.want(public.first_word(n) = f, 'the first word of ' || n) from (values ('Yan Li Park', 'Yan'), ('Yan-Kowalski', 'Yan'), ('Ina.Kowalski', 'Ina'), ('Yan–Li', 'Yan'), ('(Annie) Lee', 'Annie'), ('Ann(Annie)', 'Ann'), ('D''Arcy Lee', 'D''Arcy'), ('李 明', '李'), ('李明', '李明'), ('Yan', 'Yan')) v(n, f);
-- Nobody goes by the club's own name.
select pg_temp.want(public.clean_name(n, t.club) is null and public.clean_name(n) is not null, 'the club''s own name: ' || n) from t, (values ('Name Club'), ('Name Club Board'), ('The Náme-Club')) v(n);
select pg_temp.want(public.clean_name('Clubby Name', t.club) is not null, 'not only its words') from t;

-- ---------- my own name ----------
select pg_temp.act_as('a5');
select pg_temp.want((select c ->> 'my_name' is null and c ? 'my_name' from jsonb_array_elements(public.my_clubs() -> 'clubs') c), 'a member from before is asked for one');
select pg_temp.want(public.club_names(t.club) - 'photos' = '{"ok": true, "mine": null, "names": {}, "asks": null}', 'no names yet: usernames') from t;
select pg_temp.want(pg_temp.no(public.set_club_name(t.club, 'x1'), 'name') and pg_temp.no(public.set_club_name(t.club, null), 'name') and pg_temp.no(public.set_club_name(t.club, 'Name Club'), 'name') and not pg_temp.ok(public.set_club_name(t.other, 'Ada Obi')) and not pg_temp.ok(public.set_club_name(null, 'Ada Obi')), 'only a real name, only in my club') from t;
select pg_temp.want(public.set_club_name(t.club, ' Ada  Obi ') = '{"ok": true, "name": "Ada Obi"}' and pg_temp.ok(public.set_club_name(t.club, 'Ada Obi')), 'set') from t;
select pg_temp.act_as('a6');
select pg_temp.want(pg_temp.ok(public.set_club_name(t.club, 'Yan Li Park')), 'set') from t;
select pg_temp.want(public.club_names(t.club) ->> 'mine' = 'Yan Li Park' and public.club_names(t.club) #>> '{names,yan_cn}' = 'Yan Li Park' and public.club_names(t.club) #>> '{names,ada_cn}' = 'Ada Obi', 'my own is whole, at any age') from t;

-- ---------- who sees what ----------
select pg_temp.act_as('a5');
select pg_temp.want(public.club_names(t.club) -> 'names' = '{"ada_cn": "Ada Obi", "yan_cn": "Yan"}', 'a member sees a first name under 18') from t;
select pg_temp.act_as('a4');
select pg_temp.want(public.club_names(t.club) #>> '{names,yan_cn}' = 'Yan' and public.club_names(t.club) -> 'asks' = 'null'::jsonb, 'so does a coach') from t;
select pg_temp.act_as('a3');
select pg_temp.want(public.club_names(t.club) #>> '{names,yan_cn}' = 'Yan', 'and the purchaser') from t;
select pg_temp.act_as('a2');
select pg_temp.want(public.club_names(t.club) #>> '{names,yan_cn}' = 'Yan Li Park' and public.club_names(t.club) -> 'asks' = 'null'::jsonb, 'the board sees all of it, but nobody asking') from t;
select pg_temp.act_as('a1');
select pg_temp.want(public.club_names(t.club) #>> '{names,yan_cn}' = 'Yan Li Park' and public.club_names(t.club) -> 'asks' = '{}'::jsonb, 'and the president') from t;
select pg_temp.act_as('c1');
select pg_temp.want(public.club_names(t.club) = '{"ok": false}' and public.club_names(null) = '{"ok": false}', 'another club gets nothing') from t;
select pg_temp.act_as(null);
do $$ begin perform public.club_names((select club from t)); raise exception 'TEST FAILED: a stranger reads names'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.set_club_name((select club from t), 'Sam'); raise exception 'TEST FAILED: a stranger sets a name'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a5');
do $$ begin perform name from public.club_members; raise exception 'TEST FAILED: the table is readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.clean_name('Sam'); raise exception 'TEST FAILED: a helper can be called'; exception when insufficient_privilege then null; end $$;
-- No other answer a member can read holds a name.
select pg_temp.want((public.club_roster(t.club)::text || public.friend_profile('yan_cn')::text || public.my_friends()::text || public.my_chats()::text || public.my_inbox()::text) !~ 'Yan Li|Li Park|Obi', 'names come from one place only') from t;

-- Either side of a block: no name. The president still sees who holds a job.
reset role;
insert into public.blocks (user_id, blocked) values (pg_temp.id('a6'), pg_temp.id('a5')), (pg_temp.id('a2'), pg_temp.id('a1'));
update public.club_members set name = 'Bea Lund' where user_id = pg_temp.id('a2');
select pg_temp.act_as('a5');
select pg_temp.want(not (public.club_names(t.club) -> 'names') ? 'yan_cn', 'blocked by them') from t;
select pg_temp.act_as('a6');
select pg_temp.want(not (public.club_names(t.club) -> 'names') ? 'ada_cn', 'blocked by me') from t;
select pg_temp.act_as('a1');
select pg_temp.want(public.club_names(t.club) #>> '{names,bea_cn}' = 'Bea Lund', 'as on the roster') from t;
reset role;
delete from public.blocks where user_id in (pg_temp.id('a6'), pg_temp.id('a2'));
-- Paused by the owner: no name. A paused club: no names at all.
update public.profiles set closed_at = now() where id = pg_temp.id('a2');
select pg_temp.act_as('a1');
select pg_temp.want(not (public.club_names(t.club) -> 'names') ? 'bea_cn', 'a paused account') from t;
reset role;
update public.profiles set closed_at = null where id = pg_temp.id('a2');
update public.clubs set status = 'paused' where id = (select club from t);
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.club_names(t.club)) and not pg_temp.ok(public.set_club_name(t.club, 'Ada New')), 'a paused club') from t;
reset role;
update public.clubs set status = 'approved' where id = (select club from t);
-- Turning 18.
update public.profiles set age_band = '18+' where id = pg_temp.id('a6');
select pg_temp.act_as('a5');
select pg_temp.want(public.club_names(t.club) #>> '{names,yan_cn}' = 'Yan Li Park', 'whole from 18') from t;
reset role;
update public.profiles set age_band = '13-17' where id = pg_temp.id('a6');

-- ---------- changing it ----------
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.ok(public.set_club_name(t.club, 'Ada Obi-Lee')), 'changed') from t;
select pg_temp.act_as('a1');
select pg_temp.want((select count(*) = 1 from jsonb_array_elements(pg_temp.hist(t.club)) h where h ->> 'actor' = 'ada_cn' and h ->> 'action' = 'changed their name in this club')
  and public.club_roster(t.club)::text !~ 'Obi', 'the history says so once, without either name') from t;
select pg_temp.act_as('a5');
do $$
declare i integer; r jsonb;
begin
  for i in 1..22 loop r := public.set_club_name((select club from t), 'Ada ' || repeat('a', i)); end loop;
  if r ->> 'why' is distinct from 'limit' then raise exception 'TEST FAILED: names change without end'; end if;
end $$;

-- ---------- asking to join ----------
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.make_club_link(t.club, 7, 20, true)), 'a link') from t;
update t set code = public.club_roster(t.club) #>> '{link,code}';
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.no(public.use_club_link(t.code, 'Tess 99'), 'name') and pg_temp.no(public.use_club_link(t.code, '  '), 'name') and pg_temp.no(public.use_club_link(t.code, 'Name Club'), 'name') and public.my_clubs() -> 'waiting' = '[]'::jsonb, 'a name that can''t be kept asks nothing') from t;
select pg_temp.want(pg_temp.ok(public.use_club_link(t.code)) and pg_temp.ok(public.use_club_link(t.code, 'Tess Wu')) and pg_temp.ok(public.use_club_link(t.code, 'Tess Moreau')) and pg_temp.ok(public.use_club_link(t.code)), 'a page from before asks without one, and it can still be given') from t;
select pg_temp.act_as('b2');
select pg_temp.want(pg_temp.ok(public.use_club_link(t.code, 'Uma Bell')) and not pg_temp.ok(public.club_names(t.club)) and not pg_temp.ok(public.set_club_name(t.club, 'Uma X')), 'asking opens no names') from t;
reset role;
select pg_temp.want((select used = 2 from public.club_links where club_id = t.club), 'each counted once') from t;
select pg_temp.act_as('a1');
select pg_temp.want(public.club_names(t.club) -> 'asks' = '{"tess_cn": "Tess Moreau", "uma_cn": "Uma Bell"}', 'the president sees who is asking, whole') from t;
select pg_temp.want(public.decide_asks(t.club, array['tess_cn'], array['uma_cn']) ->> 'n' = '1', 'one in, one not') from t;
select pg_temp.want(public.club_names(t.club) #>> '{names,tess_cn}' = 'Tess Moreau' and public.club_names(t.club) -> 'asks' = '{}'::jsonb, 'the name comes along') from t;
select pg_temp.act_as('b2');
select pg_temp.want(pg_temp.ok(public.use_club_link(t.code, 'Uma Bell')), 'told no: the same answer') from t;
reset role;
select pg_temp.want((select name is null and no_at is not null from public.club_asks where user_id = pg_temp.id('b2')), 'and their name isn''t kept');
do $$ begin update public.club_asks set name = 'Uma' where user_id = pg_temp.id('b2'); raise exception 'TEST FAILED: a no keeps a name'; exception when check_violation then null; end $$;

-- Leaving, or being removed, deletes it. A link that asks nothing takes the name straight in.
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.ok(public.leave_club(t.club)), 'left') from t;
select pg_temp.act_as('a1');
select pg_temp.want(not (public.club_names(t.club) -> 'names') ? 'tess_cn' and pg_temp.ok(public.remove_member(t.club, 'ada_cn')) and pg_temp.ok(public.make_club_link(t.club, 7, 20, false)), 'gone') from t;
update t set open_code = public.club_roster(t.club) #>> '{link,code}';
select pg_temp.act_as('b1');
select pg_temp.want((public.use_club_link(t.open_code, 'Tess Moreau') ->> 'joined')::boolean, 'straight in') from t;
select pg_temp.want(public.club_names(t.club) ->> 'mine' = 'Tess Moreau', 'with it') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.club_members where user_id = pg_temp.id('a5')) and not exists (select 1 from public.club_asks where user_id = pg_temp.id('a5') and name is not null)
  and not exists (select 1 from public.club_history h, t where h.club_id = t.club and h.action ~ 'Obi|Ada a'), 'nothing of a removed member''s name is left');

-- ---------- counting visits ----------
select pg_temp.want(not has_function_privilege('anon', 'public.count_visit(text[], boolean)', 'execute') and not has_function_privilege('authenticated', 'public.count_visit(text[], boolean)', 'execute')
  and has_function_privilege('service_role', 'public.count_visit(text[], boolean)', 'execute') and not has_table_privilege('anon', 'public.visit_counts', 'select') and not has_table_privilege('authenticated', 'public.visit_counts', 'select'), 'the server only');
delete from public.visit_counts;
update public.visit_pace set n = 0;
set role service_role;
select public.count_visit(array['first','week','day','page:home'], false);
select public.count_visit(array['day','day','page:home'], false);
select public.count_visit(array['day'], true);
select public.count_visit(array['Robert''); drop', 'page:home:x', null, ''], false), public.count_visit(null, false), public.count_visit('{}', false), public.count_visit(array['day'], null), public.count_visit(array['a','b','c','d','e','f','g'], false);
reset role;
select pg_temp.want((select jsonb_object_agg(what || case when account then '+' else '' end, n) from public.visit_counts) = '{"first": 1, "week": 1, "day": 2, "page:home": 2, "day+": 1}', 'counted, once each, and nothing else');
select pg_temp.want((select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'visit_counts'), 'a day, a thing, an account or not, and how many');
update public.visit_pace set n = 600, minute = date_trunc('minute', now());
select public.count_visit(array['day'], true);
select pg_temp.want((select n = 1 from public.visit_counts where what = 'day' and account), 'no more than 600 a minute');
update public.visit_pace set minute = now() - interval '2 minutes';
update public.visit_counts set n = 100000 where what = 'day' and account;
select public.count_visit(array['day', 'week'], true);
select pg_temp.want((select n = 100000 from public.visit_counts where what = 'day' and account) and (select n = 1 from public.visit_pace), 'nor 100,000 a day, and the next minute starts again');
update public.kill_switches set enabled = false where name = 'visits';
select public.count_visit(array['page:ice'], true);
select pg_temp.want(not exists (select 1 from public.visit_counts where what = 'page:ice'), 'nor when it is switched off');
update public.kill_switches set enabled = true where name = 'visits';
delete from public.visit_counts;

delete from public.clubs where id in (select club from t union select other from t);
delete from auth.users where id in (select pg_temp.id(x) from unnest(array['a1','a2','a3','a4','a5','a6','b1','b2','c1']) x);
