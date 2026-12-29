-- The club's calendar: colors, when an event ends, and events that come back every week (0101). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000101' || who)::uuid $$;
create function pg_temp.act_as(who text, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', '00000000-0000-0000-0000-0000000101' || who, 'role', 'authenticated', 'aal', aal)::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.no(r jsonb, w text) returns boolean language sql as $$ select not (r ->> 'ok')::boolean and r ->> 'why' = w $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs the club, Bea is on its board, Ada is a member, Zed runs another club.
update public.kill_switches set enabled = true where name in ('push', 'messages', 'signups');
insert into auth.users (id, email) select pg_temp.id(x), 'cc.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','c1']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, '18+' from (values ('a1','pia_cc'),('a2','bea_cc'),('a3','ada_cc'),('a4','ari_cc'),('c1','zed_cc')) v(x, n);
create temp table t (club bigint, other bigint, d bigint, s bigint, mid bigint, one bigint, day date);
grant all on t to public;
insert into public.clubs (name, status, asked_by) values ('Calendar Club', 'approved', pg_temp.id('a1')), ('Zed Calendar Club', 'approved', pg_temp.id('c1'));
insert into t (club, other, day) select (select id from public.clubs where name = 'Calendar Club'), (select id from public.clubs where name = 'Zed Calendar Club'), pg_temp.today() + 10;
insert into public.club_members (club_id, user_id, role, board) select t.club, pg_temp.id(x), r, b from t, (values ('a1','admin',false),('a2','skater',true),('a3','skater',false),('a4','skater',false)) v(x, r, b);
insert into public.club_members (club_id, user_id, role) select t.other, pg_temp.id('c1'), 'admin' from t;

-- ---------- only the president ----------
select pg_temp.act_as(null);
do $$ begin perform public.save_club_event((select club from t), null, 'other', 'X', pg_temp.today(), null, null, null, null, null, null); raise exception 'TEST FAILED: a stranger adds'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.remove_club_event(1, true); raise exception 'TEST FAILED: a stranger removes'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a1', 'aal1');
do $$ begin perform public.save_club_event((select club from t), null, 'other', 'X', pg_temp.today(), null, null, null, null, null, null); raise exception 'TEST FAILED: without two-step sign-in'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.club_days((select club from t), pg_temp.today(), pg_temp.today()); raise exception 'TEST FAILED: the inside one is open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform count(*) from public.club_dates; raise exception 'TEST FAILED: the table is readable'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as(x) from (values ('a3')) v(x);
select pg_temp.want(not pg_temp.ok(public.save_club_event(club, null, 'other', 'Mine', day, null, null, null, null, null, 'red')), 'a member can''t add') from t;
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.save_club_event(club, null, 'other', 'Mine', day, null, null, null, null, null, 'red', day + 21)), 'nor can the board') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.save_club_event(club, null, 'other', 'Mine', day, null, null, null, null, null, null)), 'nor another club''s president') from t;

-- ---------- what is checked ----------
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, null, null, null, null, '#ff0000'), 'colour') and pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, null, null, null, null, 'red; }'), 'colour'), 'a color is one of the twelve') from t;
select pg_temp.want(pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, '10:00', '09:00', null, null, null), 'until') and pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, '10:00', '10:00', null, null, null), 'until'), 'it ends after it starts') from t;
select pg_temp.want(pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, null, null, null, null, null, day), 'weekly') and pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, null, null, null, null, null, day + 6), 'weekly')
  and pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, null, null, null, null, null, null, day + 372), 'weekly') and pg_temp.no(public.save_club_event(club, null, 'other', 'X', day, day + 7, null, null, null, null, null, day + 30), 'weekly'), 'a week at least, a year at most, never on top of itself') from t;
select pg_temp.want(pg_temp.no(public.save_club_event(club, null, 'party', 'X', day, null, null, null, null, null, null), 'kind') and pg_temp.no(public.save_club_event(club, null, 'other', ' ', day, null, null, null, null, null, null), 'words'), 'and all that was checked before') from t;
select pg_temp.want(jsonb_array_length(public.club_calendar(club, day, day + 60) -> 'days') = 0, 'a no leaves nothing') from t;

-- ---------- one event ----------
update t set d = (public.save_club_event(t.club, null, 'bonding', 'Team dinner', t.day, null, '18:30', '20:30', 'The lake', 'Bring a coat.', 'pink') ->> 'id')::bigint;
select pg_temp.want(r ->> 'until' = '20:30:00' and r ->> 'colour' = 'pink' and not (r ->> 'weekly')::boolean, 'its end and color') from (select public.club_calendar(club, day, day) -> 'days' -> 0 r from t) x;
select pg_temp.want((public.save_club_event(club, null, 'bonding', 'Team dinner', day, null, '18:30', '20:30', 'The lake', 'Bring a coat.', 'pink') ->> 'id')::bigint = d, 'a double tap adds one') from t;
select pg_temp.want(r -> 'repeats' = 'null'::jsonb and not r ? 'series' and not r ? 'club_id', 'one that doesn''t come back') from (select public.club_date(d) r from t) x;
-- A party past midnight, and a time with no start.
select pg_temp.want(pg_temp.ok(public.save_club_event(club, null, 'other', 'Late night', day + 1, day + 2, '21:00', '01:00', null, null, null)), 'past midnight') from t;
select pg_temp.want(pg_temp.ok(public.save_club_event(club, null, 'other', 'All day', day + 3, null, null, '10:00', null, null, null)), 'a time with no start') from t;
select pg_temp.want(public.club_calendar(club, day + 3, day + 3) -> 'days' -> 0 -> 'until' = 'null'::jsonb, 'no start, no end') from t;
-- The pages from before: the color stays, and an end the event has moved past goes.
select pg_temp.want(pg_temp.ok(public.save_club_date(club, d, 'bonding', 'Team dinner', day, null, '19:00', 'The lake', null)), 'the old page saves') from t;
select pg_temp.want(public.club_date(d) ->> 'colour' = 'pink' and public.club_date(d) ->> 'until' = '20:30:00', 'the old page keeps them') from t;
select pg_temp.want(pg_temp.ok(public.save_club_date(club, d, 'bonding', 'Team dinner', day, null, '21:00', null, null)), 'and again') from t;
select pg_temp.want(public.club_date(d) -> 'until' = 'null'::jsonb, 'and a later start drops the end') from t;

-- ---------- every week ----------
update t set s = (public.save_club_event(t.club, null, 'collegiate', 'Collegiate', t.day, null, '11:30', '12:30', 'The rink', null, null, t.day + 30) ->> 'id')::bigint;
select pg_temp.want((select array_agg((x ->> 'day')::date order by x ->> 'day') from jsonb_array_elements(public.club_calendar(club, day, day + 60) -> 'days') x where x ->> 'title' = 'Collegiate') = array[day, day + 7, day + 14, day + 21, day + 28], 'the same weekday, until then') from t;
select pg_temp.want(public.club_date(s) -> 'repeats' = jsonb_build_object('last', day + 28, 'after', 4), 'and how many more') from t;
select pg_temp.want((public.save_club_event(club, null, 'collegiate', 'Collegiate', day, null, '11:30', '12:30', 'The rink', null, null, day + 30) ->> 'id')::bigint = s and jsonb_array_length(public.club_calendar(club, day + 7, day + 7) -> 'days') = 1, 'a double tap adds no second set') from t;
-- The same one until a later day goes on with the same weeks (the separate review, 2026-12-29: it said yes and added nothing).
select pg_temp.want(pg_temp.ok(public.save_club_event(club, null, 'practice', 'Longer', day + 1, null, '07:00', null, null, null, null, day + 15)) and pg_temp.ok(public.save_club_event(club, null, 'practice', 'Longer', day + 8, null, '07:00', null, null, null, null, day + 29)), 'until a later day') from t;
reset role;
select pg_temp.want((select array_agg(d.day order by d.day) = array[t.day + 1, t.day + 8, t.day + 15, t.day + 22, t.day + 29] and count(distinct d.series) = 1 from public.club_dates d where d.club_id = t.club and d.title = 'Longer'), 'the later weeks are added, none twice, all one set') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.remove_club_event((select (x ->> 'ref')::bigint from jsonb_array_elements(public.club_calendar(club, day + 1, day + 1) -> 'days') x where x ->> 'title' = 'Longer'), true)), 'and go together') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.club_dates d where d.club_id = t.club and d.title = 'Longer'), 'all of them') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.save_club_event(club, s, 'collegiate', 'Collegiate', day, null, '11:30', '12:30', null, null, null, day + 60), 'weekly'), 'it isn''t made to come back twice') from t;
update t set mid = (select (x ->> 'ref')::bigint from jsonb_array_elements(public.club_calendar(t.club, t.day + 14, t.day + 14) -> 'days') x);
-- Ada wants a reminder for the one in the middle.
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.ok(public.set_reminder('date', mid, 'day', true)), 'a reminder on one of them') from t;
select pg_temp.want(not pg_temp.ok(public.save_club_event(club, mid, 'collegiate', 'Mine', day + 14, null, null, null, null, null, null, null, true)) and not pg_temp.ok(public.remove_club_event(mid, true)) and not pg_temp.ok(public.remove_club_event(mid)), 'a member changes and removes none of them') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.save_club_event(other, mid, 'other', 'Mine', day, null, null, null, null, null, null, null, true)) and not pg_temp.ok(public.remove_club_event(mid, true)) and not pg_temp.ok(public.club_date(mid)), 'nor does another club''s president, through their own club') from t;
-- One day on its own.
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.save_club_event(club, s, 'collegiate', 'First class', day, null, '11:30', '12:30', null, null, 'gray')), 'one is changed') from t;
select pg_temp.want((select count(*) = 4 from jsonb_array_elements(public.club_calendar(club, day, day + 60) -> 'days') x where x ->> 'title' = 'Collegiate'), 'and the others stay') from t;
-- From the middle one on: a day later, at another time.
select pg_temp.want(pg_temp.ok(public.save_club_event(club, mid, 'collegiate', 'Collegiate', day + 15, null, '15:15', '16:15', 'The rink', null, 'purple', null, true)), 'this one and the ones after it') from t;
select pg_temp.want((select array_agg((x ->> 'day')::date || ' ' || (x ->> 'at') order by x ->> 'day') from jsonb_array_elements(public.club_calendar(club, day, day + 60) -> 'days') x where x ->> 'title' = 'Collegiate')
  = array[(day + 7) || ' 11:30:00', (day + 15) || ' 15:15:00', (day + 22) || ' 15:15:00', (day + 29) || ' 15:15:00'], 'they move together, and the ones before don''t') from t;
reset role;
select pg_temp.want((select r.due_at = public.la_at(t.day + 14, time '07:00') from public.club_reminders r where r.ref = t.mid), 'Ada''s reminder moves with it') from t;
select pg_temp.want((select count(*) from public.club_history h where h.club_id = t.club and h.action = 'changed Collegiate on the calendar, and the ones after it') = 1, 'the history says so once') from t;
-- An event that didn't come back, and now does.
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.save_club_event(club, d, 'bonding', 'Team dinner', day, null, '18:00', '19:00', null, null, 'pink', day + 14)), 'an event is made weekly') from t;
select pg_temp.want(public.club_date(d) -> 'repeats' = jsonb_build_object('last', day + 14, 'after', 2), 'made weekly later') from t;
-- Taking off.
select pg_temp.want(pg_temp.ok(public.remove_club_event(s)), 'one goes') from t;
select pg_temp.want(public.club_date(mid) -> 'repeats' ->> 'after' = '2', 'one is taken off') from t;
select pg_temp.want(pg_temp.ok(public.remove_club_event(mid, true)), 'and one with those after it') from t;
select pg_temp.want((select count(*) = 1 from jsonb_array_elements(public.club_calendar(club, day, day + 60) -> 'days') x where x ->> 'title' = 'Collegiate'), 'the one before stays') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.club_reminders r, t where r.ref = t.mid and r.what = 'date'), 'its reminder goes too') from t;

-- ---------- who came holds a day ----------
insert into public.club_dates (club_id, kind, title, day, series) select t.club, 'practice', 'Practice', pg_temp.today() - 3 + 7 * w, pg_temp.id('ff') from t, generate_series(0, 2) w;
update t set one = (select min(id) from public.club_dates where title = 'Practice');
insert into public.club_visits (user_id, what, ref, club_id, kind, title, day, by_user) select pg_temp.id('a3'), 'date', t.one, t.club, 'practice', 'Practice', pg_temp.today() - 3, pg_temp.id('a1') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.save_club_event(club, one, 'practice', 'Practice', pg_temp.today() - 2, null, null, null, null, null, null, null, true), 'ticked') and pg_temp.no(public.save_club_event(club, one, 'other', 'Practice', pg_temp.today() - 3, null, null, null, null, null, null, null, true), 'ticked'), 'its day and kind stay') from t;
select pg_temp.want(jsonb_array_length(public.club_calendar(club, pg_temp.today() + 4, pg_temp.today() + 4) -> 'days') = 1, 'and none of the others moved') from t;
select pg_temp.want(pg_temp.ok(public.save_club_event(club, one, 'practice', 'Team practice', pg_temp.today() - 3, null, '20:00', '21:00', null, null, 'orange', null, true)), 'its name, time and color may change') from t;
reset role;
select pg_temp.want((select v.title = 'Team practice' from public.club_visits v where v.ref = t.one), 'and the tick follows the name') from t;

-- ---------- the limits, and the phone's link ----------
insert into public.club_dates (club_id, kind, title, day) select t.club, 'other', 'Filler', t.day from t, generate_series(1, 985 - (select count(*) from public.club_dates d, t where d.club_id = t.club)::integer);
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.save_club_event(club, null, 'other', 'Too many', day, null, null, null, null, null, null, day + 7 * 20), 'limit') and pg_temp.ok(public.save_club_event(club, null, 'other', 'Just fits', day, null, null, null, null, null, null, day + 7 * 14)), 'every week of it counts toward the club''s 1,000') from t;
select pg_temp.want(pg_temp.no(public.save_club_event(club, null, 'other', 'One more', day, null, null, null, null, null, null), 'limit'), 'and not one more') from t;
reset role;
delete from public.club_dates where title in ('Filler', 'Just fits');
select pg_temp.act_as('a3');
create temp table k as select public.calendar_link(club, false) ->> 'key' as key from t;
reset role;
select pg_temp.want((select x ->> 'until' = '21:00:00' and not x ? 'colour' and not x ? 'weekly' from jsonb_array_elements(public.club_feed((select key from k)) -> 'days') x where x ->> 'title' = 'Team practice' limit 1), 'a phone''s calendar is told when it ends, and nothing else new');

delete from public.clubs where name in ('Calendar Club', 'Zed Calendar Club');
select pg_temp.want(not exists (select 1 from public.club_dates where title in ('Team dinner', 'Collegiate', 'Team practice')), 'all of it goes with the club');
delete from auth.users where email like 'cc.%@example.com';
