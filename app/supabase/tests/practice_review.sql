-- What the separate review of practice hours found (2026-12-30), each kept from coming back (0102). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001021' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.no(r jsonb, w text) returns boolean language sql as $$ select not (r ->> 'ok')::boolean and r ->> 'why' = w $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pam runs the club, Bee is on its board, Una and Vic skate for it, Tia is 16.
update public.kill_switches set enabled = true where name in ('signups', 'messages', 'club_life', 'practice_hours');
insert into auth.users (id, email) select pg_temp.id(x), 'pr.' || x || '@example.com' from unnest(array['01','02','03','04','05']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, b from (values ('01','pam_pr','18+'),('02','bee_pr','18+'),('03','una_pr','18+'),('04','vic_pr','18+'),('05','tia_pr','13-17')) v(x, n, b);
insert into public.clubs (name, status, asked_by, checked_at) values ('Review Practice Club', 'approved', pg_temp.id('01'), now());
create temp table t (club bigint, day date, id bigint);
grant all on t to public;
insert into t (club, day) select id, public.la_today() from public.clubs where name = 'Review Practice Club';
insert into public.club_members (club_id, user_id, role, board, on_team, practice, practice_since, practice_started, since) select t.club, pg_temp.id(x), r, b, true, true, now() - interval '30 days', now() - interval '30 days', now() - interval '40 days'
  from t, (values ('01','admin',false),('02','skater',true),('03','skater',false),('04','skater',false),('05','skater',false)) v(x, r, b);
insert into public.club_quarters (club_id, year, term, starts, ends, needed, practice) select club, public.school_year(day), 'winter', greatest(day - 25, make_date(public.school_year(day), 7, 1)), greatest(day - 25, make_date(public.school_year(day), 7, 1)) + 69, 0, 1200 from t;
delete from public.sessions; delete from public.source_checks; delete from public.ice_kept;

-- ---------- 1. when someone under 18 skated can't be measured ----------
insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, asked, minutes, ice, state) select club, pg_temp.id(x), day - 1, 'here', 'kraken', public.la_at(day - 1, '16:10'), public.la_at(day - 1, '17:25'), 75, 75, 'unknown', 'yes' from t, unnest(array['03','05']) x;
insert into public.club_dates (club_id, kind, title, day, at, until) select club, 'practice', 'Hour ' || h, day - 1, make_time(h, 0, 0), make_time(h + 2, 0, 0) from t, generate_series(12, 20, 2) h;
select pg_temp.act_as('02');
do $$ declare d record; r jsonb; begin
  for d in select h from generate_series(12, 20, 2) h loop
    reset role;
    update t set id = (select x.id from public.club_dates x where x.club_id = t.club and x.title = 'Hour ' || d.h);
    perform pg_temp.act_as('02');
    perform pg_temp.want(pg_temp.ok(public.save_came(id, '{"tia_pr": true, "una_pr": true}')), 'ticked') from t;
  end loop;
end $$;
-- Every one of the five is worth the same for Tia, wherever it falls: two hours less the 75 minutes she shared that day.
select pg_temp.want((select count(*) = 5 and count(distinct x ->> 'minutes') = 1 and min((x ->> 'minutes')::integer) = 45 from jsonb_array_elements(public.practice_person(club, 'tia_pr') -> 'times') x where x ->> 'how' = 'team'), 'the same minutes, whenever she skated') from t;
select pg_temp.want((select count(distinct x ->> 'minutes') = 2 from jsonb_array_elements(public.practice_person(club, 'una_pr') -> 'times') x where x ->> 'how' = 'team'), 'an adult''s, whose times the board sees, less the minutes in common') from t;
update t set id = (select (x ->> 'id')::bigint from jsonb_array_elements(public.practice_person(t.club, 'tia_pr') -> 'times') x where x ->> 'how' = 'here');
select pg_temp.want(pg_temp.ok(public.decide_practice(club, id, 74, 'left', 75)) and pg_temp.ok(public.decide_practice(club, id, 75, null, 74)), 'nor does changing hers answer') from t;
reset role;
select pg_temp.want((select ice from public.practice_judge(club, 'kraken', public.la_at(day - 1, '12:30'), public.la_at(day - 1, '13:30'), true)) = 'yes'
  and (select ice from public.practice_judge(club, 'kraken', public.la_at(day - 1, '12:30'), public.la_at(day - 1, '13:30'), false)) = 'unknown', 'nor a practice put on the calendar beside it') from t;

-- ---------- 5. a practice taken off the calendar takes its medals ----------
insert into public.club_dates (club_id, kind, title, day, at, until) select club, 'practice', 'Long one', day - 2, '08:00', '20:00' from t;
update t set id = (select x.id from public.club_dates x where x.club_id = t.club and x.title = 'Long one');
select pg_temp.act_as('02');
select pg_temp.want(pg_temp.ok(public.save_came(id, '{"vic_pr": true}')), 'ticked') from t;
reset role;
select pg_temp.want((select count(*) from public.practice_medals where user_id = pg_temp.id('04')) = 1, 'half is 10 hours');
delete from public.club_dates where id = (select id from t);
delete from public.club_visits where what = 'date' and ref = (select id from t);
select pg_temp.want(not exists (select 1 from public.practice_medals where user_id = pg_temp.id('04')) and not exists (select 1 from public.practice_times where user_id = pg_temp.id('04')), 'and its medal goes with it');

-- ---------- 4. a goal put down and up again gives nobody a medal ----------
insert into public.practice_times (club_id, user_id, day, how, asked, minutes, state, came, went) select club, pg_temp.id('04'), day - 3, 'here', 130, 130, 'yes', public.la_at(day - 3, '05:00'), public.la_at(day - 3, '07:10') from t;
select pg_temp.act_as('02');
select pg_temp.want(pg_temp.ok(public.save_practice_goal(club, 'winter', (b #>> '{quarter,starts}')::date, (b #>> '{quarter,ends}')::date, 120)), 'down') from t, lateral (select public.practice_board(club) b) y;
reset role;
insert into public.practice_times (club_id, user_id, day, how, asked, minutes, state, came, went) select club, pg_temp.id('02'), day - 3, 'here', 130, 130, 'yes', public.la_at(day - 3, '05:00'), public.la_at(day - 3, '07:10') from t;
select pg_temp.want((select count(*) from public.practice_medals where user_id in (pg_temp.id('02'), pg_temp.id('04')) and medal = 'gold') = 2, 'gold at two hours');
select pg_temp.act_as('02');
select pg_temp.want(pg_temp.ok(public.save_practice_goal(club, 'winter', (b #>> '{quarter,starts}')::date, (b #>> '{quarter,ends}')::date, 1200)), 'and up') from t, lateral (select public.practice_board(club) b) y;
reset role;
select pg_temp.want(not exists (select 1 from public.practice_medals where user_id in (pg_temp.id('02'), pg_temp.id('04'))), 'and none of them stays, whoever changed it');

-- ---------- 6. asking again shows as asking again ----------
select pg_temp.act_as('04');
select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 4, '05:00', '06:00')), 'asked') from t;
select pg_temp.want(pg_temp.ok(public.take_back_practice((select (x ->> 'id')::bigint from jsonb_array_elements(public.my_practice(club) -> 'times') x where x ->> 'how' = 'asked'))), 'taken back') from t;
select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 4, '05:00', '06:30')), 'asked again') from t;
select pg_temp.act_as('02');
select pg_temp.want((public.practice_person(club, 'vic_pr') ->> 'requests')::integer = 2, 'the second request, not the first') from t;

-- ---------- 2. and 3. a skate whose times are gone, and one outside any quarter ----------
reset role;
insert into public.practice_times (club_id, user_id, day, how, rink_id, asked, minutes, state, came, went) select club, pg_temp.id('04'), day - n, 'here', 'kraken', 60, 60, 'yes', public.la_at(day - n, '05:00'), public.la_at(day - n, '06:00') from t, unnest(array[45, 29]) n;
select public.tidy_practice();
select pg_temp.want((select bool_and(bare = (x.day = t.day - 45) and (rink_id is null) = bare and (came is null) = bare) from public.practice_times x, t where user_id = pg_temp.id('04') and x.day in (t.day - 45, t.day - 29)), 'a month after a skate outside every quarter, its rink and times go');
update public.practice_times set bare = true, rink_id = null, came = null, went = null where user_id = pg_temp.id('04') and day = (select day - 3 from t);
select pg_temp.act_as('04');
select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 5, '05:00', '06:00')), 'an old skate without its times stops nothing on another day') from t;
select pg_temp.want(pg_temp.no(public.ask_practice(club, 'kraken', day - 3, '15:00', '16:00'), 'twice'), 'and still counts once on its own') from t;
reset role;
insert into public.club_dates (club_id, kind, title, day, at, until) select club, 'practice', v.n, day - v.d, '10:00', '11:30' from t, (values ('Other day', 6), ('Same day', 3)) v(n, d);
do $$ declare d record; begin
  for d in select x.id from public.club_dates x join t on t.club = x.club_id where x.title in ('Other day', 'Same day') loop
    perform pg_temp.act_as('02');
    perform pg_temp.want(pg_temp.ok(public.save_came(d.id, '{"vic_pr": true}')), 'ticked');
  end loop;
end $$;
reset role;
select pg_temp.want((select minutes from public.practice_times x, t where user_id = pg_temp.id('04') and how = 'team' and x.day = t.day - 6) = 90, 'a whole team practice on another day');
select pg_temp.want(not exists (select 1 from public.practice_times x, t where user_id = pg_temp.id('04') and how = 'team' and x.day = t.day - 3), 'and nothing more on a day already counted for longer');

-- ---------- 9. what waits for the board is always there for its skater, whatever the quarter's days ----------
update public.club_quarters q set starts = t.day + 5, ends = t.day + 75 from t where q.club_id = t.club;
insert into public.practice_times (club_id, user_id, day, how, asked, minutes, state) select club, pg_temp.id('03'), day - 2, 'asked', 60, 60, s from t, unnest(array['waiting', 'no']) s;
insert into public.practice_off (club_id, user_id, kind, from_day, to_day, state) select club, pg_temp.id('03'), 'sick', day - 9 + n, day - 9 + n, s from t, (values (1, 'waiting'), (2, 'no')) v(n, s);
select pg_temp.act_as('03');
select pg_temp.want((select jsonb_array_length(m -> 'times') = 1 and m #>> '{times,0,state}' = 'waiting' and jsonb_array_length(m -> 'off') = 1 and m #>> '{off,0,state}' = 'waiting' and (m #>> '{state,waiting}')::integer = 0), 'only what waits from before the quarter, and none of it toward the goal') from t, lateral (select public.my_practice(club, 'winter') m) y;
select pg_temp.want(pg_temp.ok(public.start_practice(club, false)) and jsonb_array_length(public.my_practice(club, 'winter') -> 'times') = 1, 'still there once sharing has stopped') from t;
select pg_temp.want(pg_temp.ok(public.take_back_practice((m #>> '{times,0,id}')::bigint)) and pg_temp.ok(public.take_back_time_off((m #>> '{off,0,id}')::bigint)), 'and both can be taken back') from t, lateral (select public.my_practice(club, 'winter') m) y;
select pg_temp.want(m -> 'times' = '[]' and m -> 'off' = '[]', 'and are gone') from t, lateral (select public.my_practice(club, 'winter') m) y;
select pg_temp.act_as('04'); select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.my_practice(club, 'winter') -> 'times') x where x ->> 'state' <> 'waiting'), 'nobody else''s, and no old answers') from t;
reset role;
insert into public.practice_times (club_id, user_id, day, how, asked, minutes, state) select club, pg_temp.id('03'), day - 2, 'asked', 60, 60, 'waiting' from t;
insert into public.practice_off (club_id, user_id, kind, from_day, to_day) select club, pg_temp.id('03'), 'sick', day - 8, day - 8 from t;
create temp table kept as select (select count(*) from public.practice_times where user_id = pg_temp.id('03') and state <> 'waiting') n, (select count(*) from public.practice_times where user_id <> pg_temp.id('03') and state = 'waiting') o;
select pg_temp.act_as('02'); select pg_temp.want(pg_temp.ok(public.save_practice_skaters(club, '{"una_pr": false}')), 'switched off') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.practice_times where user_id = pg_temp.id('03') and state = 'waiting') and not exists (select 1 from public.practice_off where user_id = pg_temp.id('03') and state = 'waiting')
  and (select count(*) from public.practice_times where user_id = pg_temp.id('03') and state <> 'waiting') = n and (select count(*) from public.practice_times where user_id <> pg_temp.id('03') and state = 'waiting') = o, 'nothing of theirs waits once it''s switched off; what was counted, every no, and everyone else''s stay') from kept;

delete from auth.users where id = any (select pg_temp.id(x) from unnest(array['02','03','04','05','01']) x);
delete from public.clubs where name = 'Review Practice Club';
select 'practice review ok';
