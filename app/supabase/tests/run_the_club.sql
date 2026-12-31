-- "Run the club" (0103): which practice requests the board's list says add up. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001031' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2')::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pat runs the club, Bee is on its board, Una and Vic skate for it, Tia is 16, Mo is a member and nothing more.
update public.kill_switches set enabled = true where name in ('signups', 'messages', 'club_life', 'practice_hours');
insert into auth.users (id, email) select pg_temp.id(x), 'rc.' || x || '@example.com' from unnest(array['01','02','03','04','05','06']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, b from (values ('01','pat_rc','18+'),('02','bee_rc','18+'),('03','una_rc','18+'),('04','vic_rc','18+'),('05','tia_rc','13-17'),('06','mo_rc','18+')) v(x, n, b);
insert into public.clubs (name, status, asked_by, checked_at) values ('Run The Club', 'approved', pg_temp.id('01'), now());
create temp table t (club bigint, day date);
grant all on t to public;
insert into t select id, public.la_today() - 1 from public.clubs where name = 'Run The Club';
insert into public.club_members (club_id, user_id, role, board, on_team, practice, practice_since, practice_started, since) select t.club, pg_temp.id(x), r, b, x <> '06', x <> '06', now() - interval '30 days', now() - interval '30 days', now() - interval '40 days'
  from t, (values ('01','admin',false),('02','skater',true),('03','skater',false),('04','skater',false),('05','skater',false),('06','skater',false)) v(x, r, b);
-- Kraken has ice from 6 to 8 in the evening, yesterday.
delete from public.sessions; delete from public.source_checks; delete from public.ice_kept;
insert into public.source_checks (source_id, last_ok, ok) select s.id, now(), true from public.schedule_sources s where s.rink_id = 'kraken' and s.approved;
insert into public.sessions (source_id, rink_id, date, start_time, end_time, kind, title) select 'kraken-freestyle-week', 'kraken', day, '18:00', '20:00', 'freestyle', 'Freestyle' from t;

create temp table asks (what text, id bigint, adds boolean);
grant all on asks to public;
create function pg_temp.ask(what text, who text, a time, b time, seen time, adds boolean, ice text default 'yes', how text default 'asked') returns void language sql as $$
  with x as (insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, asked, minutes, ice, seen_in, tracked, state)
    select club, pg_temp.id(who), day, how, 'kraken', public.la_at(day, a), public.la_at(day, b), extract(epoch from b - a) / 60, extract(epoch from b - a) / 60, ice, public.la_at(day, seen), false, 'waiting' from t returning id)
  insert into asks select what, id, adds from x;
$$;
select pg_temp.ask('checked in, with ice for all of it', '03', '18:15', '19:15', '18:05', true);
select pg_temp.ask('a check in that morning says nothing about the evening', '04', '18:15', '19:15', '08:00', false);
select pg_temp.ask('nor does one from after it', '04', '18:15', '19:15', '19:40', false);
select pg_temp.ask('no check in', '04', '18:15', '19:15', null, false);
select pg_temp.ask('a little ice inside a long claim', '04', '14:00', '19:00', '13:50', false);
select pg_temp.ask('no ice', '04', '12:00', '13:00', '11:50', false, 'none');
select pg_temp.ask('ice times nobody read', '04', '18:15', '19:15', '18:05', false, 'unknown');
select pg_temp.ask('a skate the app timed, that needs a look', '02', '18:15', '19:15', null, false, 'yes', 'here');
select pg_temp.ask('someone under 18, with everything right', '05', '18:15', '19:15', '18:05', false);
select pg_temp.ask('and with nothing right', '05', '12:00', '13:00', null, false, 'none');

-- ---------- who may look ----------
select pg_temp.act_as(null);
do $$ begin perform public.club_waiting((select club from t)); raise exception 'TEST FAILED: a stranger looks'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('06');
select pg_temp.want(public.club_waiting(club) = '{"ok": false}', 'a member who isn''t on the board is told nothing') from t;
do $$ begin perform public.practice_adds(null::public.practice_times); raise exception 'TEST FAILED: the inside one is open'; exception when insufficient_privilege then null; end $$;

-- ---------- which add up ----------
select pg_temp.act_as('02');
select pg_temp.want((w ->> 'adds')::boolean = a.adds, a.what) from t, asks a left join lateral (select x w from t, jsonb_array_elements(public.club_waiting(t.club) -> 'times') x where (x ->> 'id')::bigint = a.id) y on true;
select pg_temp.want((select count(*) from jsonb_array_elements(public.club_waiting(club) -> 'times')) = (select count(*) from asks), 'every one is there') from t;
select pg_temp.want(bool_and((x ->> 'asked')::integer = (x ->> 'minutes')::integer and jsonb_typeof(x -> 'seen') = 'boolean' and not x ?| array['rink', 'rink_id', 'came', 'went', 'seen_in', 'slots', 'tracked', 'mates']), 'the length and yes or no: never a rink or a time, for anyone') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x;

-- ---------- once the ice times are gone, only what was kept with the request says so ----------
reset role;
delete from public.sessions; delete from public.ice_kept;
select pg_temp.act_as('02');
select pg_temp.want(not (x ->> 'adds')::boolean, 'nothing kept: the board looks') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x where x ->> 'username' = 'una_rc';
reset role; update public.practice_times set slots = '[{"kind": "freestyle", "from": "18:00", "to": "18:30"}]' where user_id = pg_temp.id('03');
select pg_temp.act_as('02');
select pg_temp.want(not (x ->> 'adds')::boolean, 'ice for some of it isn''t enough') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x where x ->> 'username' = 'una_rc';
reset role; update public.practice_times set slots = '[{"kind": "freestyle", "from": "18:00", "to": "18:30"}, {"kind": "freestyle", "from": "18:30", "to": "19:00"}]' where user_id in (pg_temp.id('03'), pg_temp.id('05'));
select pg_temp.act_as('02');
select pg_temp.want((x ->> 'adds')::boolean = (x ->> 'username' = 'una_rc'), 'for all of it is, and still never for someone under 18') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x where x ->> 'username' in ('una_rc', 'tia_rc');

-- ---------- what is counted already ----------
reset role;
insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, asked, minutes, ice, state) select club, pg_temp.id('03'), day, 'here', 'kraken', public.la_at(day, '16:00'), public.la_at(day, '18:00'), 120, 120, 'yes', 'yes' from t;
select pg_temp.act_as('02');
select pg_temp.want((x ->> 'adds')::boolean, 'an earlier skate that day is no reason to look') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x where x ->> 'username' = 'una_rc';
reset role; update public.practice_times set went = went + interval '30 minutes' where user_id = pg_temp.id('03') and state = 'yes';
select pg_temp.act_as('02');
select pg_temp.want(not (x ->> 'adds')::boolean, 'one over the same time is') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x where x ->> 'username' = 'una_rc';
reset role; delete from public.practice_times where user_id = pg_temp.id('03') and state = 'yes';

-- ---------- and an answer is still the database's to take ----------
select pg_temp.act_as('02');
select pg_temp.want(pg_temp.ok(public.decide_practice(club, (x ->> 'id')::bigint, (x ->> 'asked')::integer)) and not pg_temp.ok(public.decide_practice(club, (x ->> 'id')::bigint, (x ->> 'asked')::integer)), 'counted, once') from t, jsonb_array_elements(public.club_waiting(club) -> 'times') x where x ->> 'username' = 'una_rc';
select pg_temp.want(jsonb_typeof(public.club_waiting(club) -> 'asks') = 'null', 'who asked to join is the president''s') from t;
select pg_temp.act_as('01');
select pg_temp.want(jsonb_typeof(public.club_waiting(club) -> 'asks') = 'array', 'and Pat sees it') from t;

reset role;
delete from auth.users where id = any (select pg_temp.id(x) from unnest(array['02','03','04','05','06','01']) x);
delete from public.clubs where name = 'Run The Club';
delete from public.sessions; delete from public.source_checks; delete from public.ice_kept;
select 'run the club ok';
