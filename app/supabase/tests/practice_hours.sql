-- Practice hours, letting someone in on one screen, and the history for the whole board (0102). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000102' || who)::uuid $$;
create function pg_temp.act_as(who text, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', '00000000-0000-0000-0000-0000000102' || who, 'role', 'authenticated', 'aal', aal)::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.no(r jsonb, w text) returns boolean language sql as $$ select not (r ->> 'ok')::boolean and r ->> 'why' = w $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs the club, Bea and Bo are on its board, Ada, Ari and Tess (16) skate for it, Joe asks to join, Zed runs another club.
update public.kill_switches set enabled = true where name in ('push', 'messages', 'signups', 'club_life', 'practice_hours');
insert into auth.users (id, email) select pg_temp.id(x), 'ph.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','c1']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, b from (values ('a1','pia_ph','18+'),('a2','bea_ph','18+'),('a3','ada_ph','18+'),('a4','ari_ph','18+'),('a5','tess_ph','13-17'),('a6','joe_ph','18+'),('a7','bo_ph','18+'),('a8','jan_ph','18+'),('c1','zed_ph','18+')) v(x, n, b);
create temp table t (club bigint, other bigint, d bigint, id bigint, day date, year integer);
grant all on t to public;
insert into public.clubs (name, status, asked_by, checked_at) select v.n, 'approved', pg_temp.id(v.w), now() from (values ('Practice Club', 'a1'), ('Zed Practice Club', 'c1')) v(n, w);
insert into t (club, other, day) select (select id from public.clubs where name = 'Practice Club'), (select id from public.clubs where name = 'Zed Practice Club'), pg_temp.today();
insert into public.club_members (club_id, user_id, role, board, on_team) select t.club, pg_temp.id(x), r, b, x in ('a3', 'a4', 'a5') from t, (values ('a1','admin',false),('a2','skater',true),('a3','skater',false),('a4','skater',false),('a5','skater',false),('a7','skater',true)) v(x, r, b);
insert into public.club_members (club_id, user_id, role) select t.other, pg_temp.id('c1'), 'admin' from t;
insert into public.club_asks (club_id, user_id, name) select t.club, pg_temp.id(x), n from t, (values ('a6', 'Joe'), ('a8', 'Jan')) v(x, n);
-- Kraken has ice all day, today and yesterday; Kent was read and has none; Sprinker wasn't read.
delete from public.sessions; delete from public.source_checks;
insert into public.source_checks (source_id, last_ok, ok) select s.id, now(), true from public.schedule_sources s where s.rink_id in ('kraken', 'kent') and s.approved;
insert into public.sessions (source_id, rink_id, date, start_time, end_time, kind, title) select 'kraken-freestyle-week', 'kraken', pg_temp.today() - n, '00:00', '23:59', 'freestyle', 'Freestyle' from generate_series(0, 1) n;
-- A quarter around today, whatever the season. (In the first week of July it would reach into the school year before.)
update t set year = public.school_year(day);
insert into public.club_quarters (club_id, year, term, starts, ends, needed) select club, public.school_year(day), 'winter', greatest(day - 35, make_date(public.school_year(day), 7, 1)), greatest(day - 35, make_date(public.school_year(day), 7, 1)) + 69, 600 from t;

-- ---------- nobody from outside, and nothing without two steps ----------
select pg_temp.act_as(null);
do $$ begin perform public.practice_board((select club from t)); raise exception 'TEST FAILED: a stranger looks'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.club_happened((select club from t)); raise exception 'TEST FAILED: a stranger reads the history'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a2', 'aal1');
do $$ begin perform public.practice_board((select club from t)); raise exception 'TEST FAILED: without two-step sign-in'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a2');
do $$ begin perform count(*) from public.practice_times; raise exception 'TEST FAILED: the table is readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform count(*) from public.practice_checkins; raise exception 'TEST FAILED: the check-ins are readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.practice_state((select club from t), pg_temp.id('a3'), null); raise exception 'TEST FAILED: the inside one is open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.club_log((select club from t), 'let in everyone'); raise exception 'TEST FAILED: anyone writes history'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.practice_board(club)) and not pg_temp.ok(public.practice_person(club, 'ada_ph')) and not pg_temp.ok(public.club_waiting(club)) and not pg_temp.ok(public.club_happened(club)) and not pg_temp.ok(public.practice_summary(club))
  and not pg_temp.ok(public.club_ready(club)) and not pg_temp.ok(public.my_practice(club)) and not pg_temp.ok(public.save_practice_goal(club, 'winter', day, day + 60, 1200)) and not pg_temp.ok(public.save_practice_skaters(club, '{"ada_ph": true}')), 'another club sees nothing') from t;
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(public.practice_board(club)) and not pg_temp.ok(public.practice_person(club, 'ari_ph')) and not pg_temp.ok(public.practice_person(club, 'ada_ph')) and not pg_temp.ok(public.club_waiting(club)) and not pg_temp.ok(public.club_happened(club)) and not pg_temp.ok(public.practice_summary(club))
  and not pg_temp.ok(public.save_practice_goal(club, 'winter', day, day + 60, 1200)) and not pg_temp.ok(public.save_practice_skaters(club, '{"ari_ph": true}')) and not pg_temp.ok(public.save_member(club, 'ari_ph', false, true, true, null, true, false, false)), 'nor does a member who isn''t on the board') from t;

-- ---------- letting someone in on one screen ----------
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.save_member(club, 'joe_ph', true, true, true, null, true, false, false)), 'only the president lets in') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.save_member(club, 'joe_ph', true, true, true, 'President', true, false, true), 'kept'), 'a title that can''t be given') from t;
select pg_temp.want(public.club_waiting(club) -> 'asks' @> '[{"username": "joe_ph"}, {"username": "jan_ph"}]' and not exists (select 1 from jsonb_array_elements(public.club_roster(club) -> 'members') m where m ->> 'username' = 'joe_ph'), 'and then nothing of it is saved: they still wait') from t;
select pg_temp.want(pg_temp.ok(public.save_member(club, 'joe_ph', true, true, true, 'Secretary', true, false, true)), 'let in with everything at once') from t;
select pg_temp.want(m @> '{"title": "Secretary", "board": true, "purchaser": false, "can_lock": true, "on_team": true, "practice": true}', 'and it all took') from t, lateral (select m from jsonb_array_elements(public.club_roster(club) -> 'members') m where m ->> 'username' = 'joe_ph') x;
select pg_temp.want(pg_temp.no(public.save_member(club, 'joe_ph', true, true, true, null, false, false, false), 'gone'), 'twice is once') from t;
select pg_temp.want(pg_temp.ok(public.save_member(club, 'joe_ph', false, true, false, null, false, false, false)), 'the same screen later') from t;
select pg_temp.want(m @> '{"title": null, "board": false, "can_lock": false, "on_team": true, "practice": false}', 'takes away too') from t, lateral (select m from jsonb_array_elements(public.club_roster(club) -> 'members') m where m ->> 'username' = 'joe_ph') x;
select pg_temp.want(pg_temp.ok(public.decide_asks(club, '{}', array['jan_ph'])), 'a no') from t;
select pg_temp.want(pg_temp.ok(public.save_member(club, 'pia_ph', false, true, false, null, false, false, false)), 'the president''s own team') from t;

-- ---------- the goal, and who it is for ----------
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.no(public.save_practice_goal(club, 'winter', q.starts, q.ends, 30), 'minutes') and pg_temp.no(public.save_practice_goal(club, 'winter', q.ends, q.starts, 1200), 'day'), 'checked') from t, lateral (select * from jsonb_to_record(public.practice_board(club, 'winter') -> 'quarter') x(starts date, ends date)) q;
select pg_temp.want(pg_temp.ok(public.save_practice_goal(club, 'winter', q.starts, q.ends, 1200)), 'the board sets it') from t, lateral (select * from jsonb_to_record(public.practice_board(club, 'winter') -> 'quarter') x(starts date, ends date)) q;
select pg_temp.want((public.team_hours(club, 'winter') #>> '{quarter,needed}')::integer = 600, 'volunteer hours stay as they were') from t;
select pg_temp.want(pg_temp.ok(public.save_practice_skaters(club, '{"ada_ph": true, "ari_ph": true, "tess_ph": true, "bea_ph": true}')), 'who it is for') from t;
select pg_temp.want(pg_temp.no(public.save_practice_skaters(club, '{"ada_ph": false, "bea_ph": false}'), 'own'), 'nobody takes their own away') from t;
select pg_temp.want(jsonb_array_length(public.practice_board(club) -> 'team') = 4, 'and then none of it is saved') from t;
select pg_temp.want(jsonb_array_length(public.club_ready(club) -> 'ready') = 0, 'nobody is ready yet') from t;

-- ---------- nothing before Start ----------
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(public.practice_in('kraken')) and not (public.practice_now() ->> 'on')::boolean and not pg_temp.ok(public.ask_practice(club, 'kraken', day - 1, '10:00', '11:00')), 'not before Start') from t;
select pg_temp.want(pg_temp.ok(public.check_in('kraken')), 'a check-in is still a check-in');
reset role; select pg_temp.want((select count(*) from public.practice_checkins) = 0, 'and leaves nothing for the board');
select pg_temp.act_as('a3'); select pg_temp.want(pg_temp.ok(public.start_practice(club)), 'Start') from t;
select pg_temp.act_as('a4'); select pg_temp.want(pg_temp.ok(public.start_practice(club)), 'Start') from t;
select pg_temp.act_as('a5'); select pg_temp.want(pg_temp.ok(public.start_practice(club)), 'Start') from t;
select pg_temp.act_as('a2'); select pg_temp.want(pg_temp.ok(public.start_practice(club)), 'Start') from t;
select pg_temp.act_as('a7'); select pg_temp.want(not pg_temp.ok(public.start_practice(club)), 'not someone it isn''t asked of') from t;

-- ---------- a skate: in, out, and the yes ----------
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.ok(r) and not (r ->> 'again')::boolean and r #>> '{open,rink}' = 'kraken', 'in') from (select public.practice_in('kraken') r) x;
select pg_temp.want((r ->> 'again')::boolean, 'in again is the same skate') from (select public.practice_in('kraken') r) x;
select pg_temp.want(pg_temp.no(public.practice_out('kraken'), 'short') and pg_temp.no(public.practice_out('kent'), 'elsewhere') and pg_temp.no(public.practice_out(null, now() + interval '1 hour'), 'time') and pg_temp.no(public.practice_out(), 'time') and pg_temp.no(public.practice_share(array[(select club from t)]), 'gone'), 'five ways to cheat');
reset role; update public.practice_open set came = now() - interval '30 minutes' where user_id = pg_temp.id('a3');
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.no(public.practice_out(null, now() - interval '3 days'), 'time'), 'stopped before starting');
select pg_temp.want(pg_temp.ok(r) and r #>> '{open,clubs,0,ice}' = 'yes' and (r #>> '{open,clubs,0,minutes}')::integer = 30, 'out, with ice then') from (select public.practice_out('kraken') r) x;
select pg_temp.act_as('a2');
select pg_temp.want((public.practice_person(club, 'ada_ph') #>> '{state,done}')::integer = 0 and jsonb_array_length(public.practice_person(club, 'ada_ph') -> 'times') = 0, 'the board sees nothing before the yes') from t;
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.no(public.practice_share(array[(select other from t)]), 'twice'), 'not to a club they aren''t in');
select pg_temp.want(pg_temp.ok(r) and r #>> '{sent,0,state}' = 'yes' and (r #>> '{sent,0,now,done}')::integer = 30, 'shared') from (select public.practice_share(array[(select club from t)]) r) x;
select pg_temp.want(pg_temp.no(public.practice_share(array[(select club from t)]), 'gone'), 'once');
-- The same minutes again.
reset role; insert into public.practice_open (user_id, rink_id, came, went) values (pg_temp.id('a3'), 'kraken', now() - interval '29 minutes', now());
select pg_temp.act_as('a3'); select pg_temp.want(pg_temp.no(public.practice_share(array[(select club from t)]), 'twice') and pg_temp.ok(public.practice_drop()), 'never twice for the same time');
-- Kent has no ice: it can be sent, and waits.
select pg_temp.act_as('a4'); select pg_temp.want(pg_temp.ok(public.practice_in('kent')), 'at Kent');
reset role; update public.practice_open set came = now() - interval '30 minutes' where user_id = pg_temp.id('a4');
select pg_temp.act_as('a4');
select pg_temp.want(r #>> '{open,clubs,0,ice}' = 'none' and (r #>> '{open,late}')::boolean, 'no ice then, and finished later') from (select public.practice_out(null, now() - interval '1 minute') r) x;
select pg_temp.want(r #>> '{sent,0,state}' = 'waiting' and (r #>> '{sent,0,now,done}')::integer = 0, 'it waits') from (select public.practice_share(array[(select club from t)]) r) x;
-- Tess, 16, at a rink whose ice isn't read.
select pg_temp.act_as('a5'); select pg_temp.want(pg_temp.ok(public.practice_in('sprinker')), 'at Sprinker');
reset role; update public.practice_open set came = now() - interval '30 minutes' where user_id = pg_temp.id('a5');
select pg_temp.act_as('a5');
select pg_temp.want(public.practice_out('sprinker') #>> '{open,clubs,0,ice}' = 'unknown' and public.practice_share(array[(select club from t)]) #>> '{sent,0,state}' = 'yes', 'counts, not known');

-- ---------- what counts, on days that are fixed ----------
reset role;
insert into public.sessions (source_id, rink_id, date, start_time, end_time, kind, title) select 'kent-freestyle', 'kent', t.day + 1, v.a::time, v.b::time, v.k, 'x' from t, (values ('07:00','07:30','freestyle'),('07:30','08:00','freestyle'),('08:00','08:30','freestyle'),('12:00','13:00','stick')) v(a, b, k);
select pg_temp.want(j.ice = 'yes' and j.minutes = 90 and j.slots is null, 'back to back is one stretch, and Google''s times aren''t kept') from t, public.practice_judge(club, 'kent', public.la_at(day + 1, '07:00'), public.la_at(day + 1, '08:30'), true) j;
select pg_temp.want(j.minutes = 135, 'from 30 minutes before to 15 after') from t, public.practice_judge(club, 'kent', public.la_at(day + 1, '05:00'), public.la_at(day + 1, '11:00'), true) j;
select pg_temp.want(j.ice = 'none' and j.minutes = 60, 'hockey ice isn''t skating ice') from t, public.practice_judge(club, 'kent', public.la_at(day + 1, '12:00'), public.la_at(day + 1, '13:00'), true) j;
insert into public.club_dates (club_id, kind, title, day, at, until) select club, 'practice', 'Team ice', day + 1, '12:00', '13:00' from t;
select pg_temp.want(j.ice = 'yes' and j.minutes = 60 and j.slots -> 0 ->> 'kind' = 'team', 'a team practice on the calendar is') from t, public.practice_judge(club, 'kent', public.la_at(day + 1, '12:00'), public.la_at(day + 1, '13:00'), true) j;
select pg_temp.want(public.practice_goal(1200, 7, '2027-01-04', '2027-03-14') = 1080 and public.practice_goal(1200, 0, '2027-01-04', '2027-03-14') = 1200 and public.practice_goal(1200, 90, '2027-01-04', '2027-03-14') = 0, 'a week of ten is 2 hours of 20');
select pg_temp.want(public.practice_until('kraken', public.la_at(day, '10:00')) = public.la_at(day + 1, '00:59') and public.practice_until('sprinker', public.la_at(day, '10:00')) = public.la_at(day + 1, '00:00'), 'midnight, or an hour after late ice') from t;
-- Past ice is kept only for a rink that allows it.
insert into public.sessions (source_id, rink_id, date, start_time, end_time, kind, title) select 'kent-freestyle', 'kent', day - 1, '07:00', '08:00', 'freestyle', 'x' from t;
delete from public.sessions where date = (select day - 1 from t);
select pg_temp.want((select count(*) from public.ice_kept) = 1 and (select rink_id from public.ice_kept) = 'kraken', 'Kraken''s, not Kent''s');

-- ---------- the board looks, and decides ----------
select pg_temp.act_as('a2');
select pg_temp.want(x #>> '{times,0,rink}' is not null and x #> '{times,0,came}' <> 'null' and (x #>> '{state,done}')::integer = 30, 'an adult''s rink and times') from (select public.practice_person(club, 'ada_ph') x from t) y;
select pg_temp.want(not (x -> 'times' -> 0) ?| array['rink', 'came', 'went', 'slots', 'seen_in', 'filled_at'] and (x #>> '{times,0,minutes}')::integer = 30, 'under 18: the day and the length only') from (select public.practice_person(club, 'tess_ph') x from t) y;
select pg_temp.want((select p #>> '{last,rink}' is null and p #>> '{last,day}' is not null from jsonb_array_elements(public.practice_board(club) -> 'team') p where p ->> 'username' = 'tess_ph'), 'also in the list') from t;
update t set id = (public.practice_person(t.club, 'ari_ph') #>> '{times,0,id}')::bigint;
select pg_temp.want(pg_temp.no(public.decide_practice(club, id, 10, null), 'reason') and pg_temp.no(public.decide_practice(club, id, 29, null, 29), 'gone') and pg_temp.no(public.decide_practice(club, id, 900, 'longer'), 'minutes') and not pg_temp.ok(public.decide_practice(other, id, 29)), 'a reason, and what the screen said') from t;
select pg_temp.want(pg_temp.ok(public.decide_practice(club, id, 29)), 'counted') from t;
select pg_temp.want(pg_temp.ok(public.decide_practice(club, id, 26, 'left', 29)), 'changed') from t;
select pg_temp.want((x #>> '{times,0,minutes}')::integer = 26 and (x #>> '{times,0,asked}')::integer = 29 and x #>> '{times,0,why}' = 'left', 'the first is kept beside it') from (select public.practice_person(club, 'ari_ph') x from t) y;
select pg_temp.act_as('a4');
select pg_temp.want(not pg_temp.ok(public.decide_practice(club, id, 30, null, 26)), 'not the skater') from t;
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') i where i ->> 'title' = 'A practice was changed' and i ->> 'detail' like '%You left earlier.'), 'who is told why');
-- Bea is on the board and skates: hers is someone else's to decide.
select pg_temp.act_as('a2'); select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 1, '10:00', '11:15')), 'missed time') from t;
update t set id = (public.practice_person(t.club, 'bea_ph') #>> '{times,0,id}')::bigint;
select pg_temp.want(pg_temp.no(public.decide_practice(club, id, 75), 'own') and exists (select 1 from jsonb_array_elements(public.club_waiting(club) -> 'times') w where (w ->> 'me')::boolean), 'nobody decides their own') from t;
select pg_temp.want((public.club_life(club) ->> 'practice_waits')::integer = 0, 'and it isn''t counted as waiting for them') from t;
select pg_temp.act_as('a7');
select pg_temp.want((public.club_life(club) ->> 'practice_waits')::integer = 1 and public.club_life(club) -> 'asking' = 'null'::jsonb and public.club_waiting(club) -> 'asks' = 'null'::jsonb, 'it waits for Bo, who isn''t told who asks to join') from t;
select pg_temp.want(pg_temp.ok(public.decide_practice(club, id, 75)), 'Bo does') from t;

-- ---------- missed time ----------
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.no(public.ask_practice(club, 'kraken', day - 8, '10:00', '11:00'), 'week') and pg_temp.no(public.ask_practice(club, 'kraken', day + 1, '10:00', '11:00'), 'week') and pg_temp.no(public.ask_practice(club, 'kraken', day - 1, '10:00', '10:20'), 'short')
  and pg_temp.no(public.ask_practice(club, 'kraken', day - 1, '10:00', '23:30'), 'time') and pg_temp.no(public.ask_practice(club, 'kraken', day - 1, '11:00', '10:00'), 'time') and not pg_temp.ok(public.ask_practice(club, 'nowhere', day - 1, '10:00', '11:00')), 'what can be asked') from t;
select pg_temp.want(r ->> 'ice' = 'yes' and (r ->> 'minutes')::integer = 60 and r -> 'seen_in' = 'null' and not (r ->> 'tracked')::boolean and not r ? 'mates', 'what the board will see, before sending') from (select public.see_practice(club, 'kraken', day - 1, '10:30', '11:30') r from t) x;
select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 1, '10:30', '11:30')), 'asked') from t;
select pg_temp.want(pg_temp.no(public.ask_practice(club, 'kraken', day - 1, '11:00', '12:00'), 'twice'), 'not over itself') from t;
select pg_temp.want(not m ? 'mates' and not (m ->> 'seen')::boolean and not (m ->> 'tracked')::boolean and m ->> 'ice' = 'yes', 'the skater isn''t told who, or how many, were there') from t, lateral (select x m from jsonb_array_elements(public.my_practice(club) -> 'times') x where x ->> 'how' = 'asked') y;
select pg_temp.act_as('a5'); select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 1, '10:30', '11:30')), 'Tess asks') from t;
select pg_temp.act_as('a7');
select pg_temp.want(m #> '{mates,names}' = '["bea_ph"]' and m -> 'slots' <> 'null', 'the board sees who') from t, lateral (select x m from jsonb_array_elements(public.practice_person(club, 'ada_ph') -> 'times') x where x ->> 'how' = 'asked') y;
select pg_temp.want(not m ? 'mates' and not m ? 'rink' and not m ? 'came', 'never who, or how many, were there with someone under 18: that would say which rink') from t, lateral (select x m from jsonb_array_elements(public.practice_person(club, 'tess_ph') -> 'times') x where x ->> 'how' = 'asked') y;
select pg_temp.want((select public.decide_practice(club, (x ->> 'id')::bigint, 60) ->> 'ok' from jsonb_array_elements(public.practice_person(club, 'tess_ph') -> 'times') x where x ->> 'how' = 'asked') = 'true', 'Tess''s counts') from t;
select pg_temp.want(m #> '{mates,names}' = '["bea_ph"]' and (m #>> '{mates,n}')::integer = 1, 'and beside someone else''s she isn''t even counted') from t, lateral (select x m from jsonb_array_elements(public.practice_person(club, 'ada_ph') -> 'times') x where x ->> 'how' = 'asked') y;

-- ---------- time off ----------
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(public.ask_time_off(club, 'bored', day, day + 6)) and pg_temp.no(public.ask_time_off(club, 'sick', day, day - 1), 'day') and pg_temp.no(public.ask_time_off(club, 'sick', day, day + 300), 'day') and pg_temp.ok(public.ask_time_off(club, 'sick', day, day + 6)) and pg_temp.no(public.ask_time_off(club, 'away', day + 6, day + 7), 'offtwice'), 'time off') from t;
select pg_temp.want((public.my_practice(club) #>> '{state,goal}')::integer = 1200, 'nothing until the board says yes') from t;
select pg_temp.act_as('a7');
update t set id = (public.club_waiting(t.club) #>> '{off,0,id}')::bigint;
select pg_temp.want((x ->> 'goal')::integer = 1200 and (x ->> 'then')::integer = 1080 and pg_temp.ok(public.decide_time_off(club, id, true)) and pg_temp.no(public.decide_time_off(club, id, true), 'gone'), 'a yes, once') from t, lateral (select public.club_waiting(club) #> '{off,0}' x) y;
select pg_temp.want((public.practice_person(club, 'ada_ph') #>> '{state,goal}')::integer = 1080, 'its share comes off') from t;

-- ---------- a team practice the board ticks ----------
reset role; update public.club_members set since = now() - interval '40 days' where club_id = (select club from t);
with d as (insert into public.club_dates (club_id, kind, title, day, at, until) select club, 'practice', 'Team practice', day - 1, '10:00', '12:00' from t returning id) update t set d = (select id from d);
select pg_temp.act_as('a7');
select pg_temp.want(pg_temp.ok(public.save_came(d, '{"ari_ph": true, "bea_ph": true, "joe_ph": true}')), 'ticked') from t;
select pg_temp.want((select (x ->> 'minutes')::integer from jsonb_array_elements(public.practice_person(club, 'ari_ph') -> 'times') x where x ->> 'how' = 'team') = 120, 'its length') from t;
select pg_temp.want((select (x ->> 'minutes')::integer from jsonb_array_elements(public.practice_person(club, 'bea_ph') -> 'times') x where x ->> 'how' = 'team') = 45, 'less what she already has for the same minutes') from t;
select pg_temp.want(pg_temp.ok(public.save_came(d, '{"bea_ph": false}')), 'and off again') from t;
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.practice_person(club, 'bea_ph') -> 'times') x where x ->> 'how' = 'team'), 'and off again') from t;

-- ---------- medals ----------
reset role; insert into public.practice_times (club_id, user_id, day, how, asked, minutes, state, came, went) select club, pg_temp.id('a4'), day - n, 'here', 300, 300, 'yes', public.la_at(day - n, '05:00'), public.la_at(day - n, '10:00') from t, generate_series(2, 4) n;
select pg_temp.want((select array_agg(medal order by needed) from public.practice_medals where user_id = pg_temp.id('a4')) = array['bronze','silver'], 'half, and three quarters');
insert into public.practice_times (club_id, user_id, day, how, asked, minutes, state, came, went) select club, pg_temp.id('a4'), day - 5, 'here', 300, 300, 'yes', public.la_at(day - 5, '05:00'), public.la_at(day - 5, '10:00') from t;
select pg_temp.want((select count(*) from public.practice_medals where user_id = pg_temp.id('a4')) = 3, 'gold');
select pg_temp.act_as('a4');
select pg_temp.want((select (b ->> 'times')::integer = 1 and b ->> 'group' = 'Practice medals' from jsonb_array_elements(public.my_badges()) b where b ->> 'id' = 'medal-winter-gold') and (select b ->> 'earned' is null from jsonb_array_elements(public.my_badges()) b where b ->> 'id' = 'finish-1'), 'a trophy, and not the volunteer one');
select pg_temp.want((public.my_progress() ->> 'total')::integer >= 150, '150 XP');
update t set id = (select (x ->> 'id')::bigint from jsonb_array_elements(public.my_practice(t.club) -> 'times') x where x ->> 'how' = 'here' and (x ->> 'day')::date = t.day - 5);
select pg_temp.want(pg_temp.ok(public.take_back_practice(id)) and pg_temp.no(public.take_back_practice(id), 'gone'), 'taken back') from t;
select pg_temp.want(public.my_practice(club) -> 'medals' = '["bronze", "silver"]', 'and the gold with it') from t;
select pg_temp.want(pg_temp.no(public.take_back_practice((select (x ->> 'id')::bigint from jsonb_array_elements(public.my_practice(club) -> 'times') x where x ->> 'how' = 'team')), 'gone'), 'not what the board ticked') from t;
select pg_temp.act_as('a3'); select pg_temp.want(pg_temp.no(public.take_back_practice(id), 'gone'), 'nor someone else''s') from t;
select pg_temp.want(pg_temp.ok(public.ask_practice(club, 'kraken', day - 2, '05:00', '06:00')), 'asked') from t;
update t set id = (select (x ->> 'id')::bigint from jsonb_array_elements(public.my_practice(t.club) -> 'times') x where x ->> 'state' = 'waiting' and (x ->> 'day')::date = t.day - 2);
select pg_temp.act_as('a7'); select pg_temp.want(pg_temp.ok(public.decide_practice(club, id, 0, 'away')), 'a no') from t;
select pg_temp.act_as('a3'); select pg_temp.want(pg_temp.no(public.take_back_practice(id), 'gone'), 'a no can''t be taken off, or asking again would look like the first time') from t;

-- ---------- competition ready ----------
reset role; update public.club_members set practice_since = now() - interval '30 days' where practice;
select pg_temp.act_as('a7');
select pg_temp.want((select (p #>> '{state,behind}')::integer from jsonb_array_elements(public.practice_board(club) -> 'team') p where p ->> 'username' = 'tess_ph') > 0, 'Tess is behind') from t;
select pg_temp.want((select array_agg(p ->> 'username') from jsonb_array_elements(x -> 'ready') p) = array['ari_ph'] and x -> 'mine' = 'null' and x::text not like '%tess%' and not x ? 'behind' and not (x #> '{ready,0}') ?| array['done', 'minutes', 'state'], 'the club sees who is keeping up, and nothing of anyone else') from (select public.club_ready(club) x from t) y;
select pg_temp.act_as('a5'); select pg_temp.want(not (public.club_ready(club) #>> '{mine,ready}')::boolean and (public.club_ready(club) #>> '{mine,to_go}')::integer > 0, 'Tess sees her own spot') from t;

-- ---------- the heads up ----------
reset role;
select pg_temp.want(public.nudge_practice() >= 1, 'a heads up');
select pg_temp.want(exists (select 1 from public.practice_nudges where user_id = pg_temp.id('a5')) and not exists (select 1 from public.practice_nudges where user_id in (pg_temp.id('a4'), pg_temp.id('a3'))), 'who needs one, not who has time off');
select pg_temp.want(public.nudge_practice() = 0, 'once a week');
select pg_temp.act_as('a5'); select pg_temp.want(exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') i where i ->> 'title' like 'Skate % to keep up') and pg_temp.ok(public.set_practice_heads_up(club, false)), 'in their inbox, and it can be switched off') from t;
reset role; delete from public.practice_nudges; select public.nudge_practice(); select pg_temp.want(not exists (select 1 from public.practice_nudges where user_id = pg_temp.id('a5')), 'then none');
insert into public.push_phones (user_id, endpoint, p256dh, auth) select pg_temp.id('a5'), 'https://web.push.apple.com/ph-1', repeat('A', 87), repeat('B', 22);
insert into public.practice_nudges (user_id, club_id, short) select pg_temp.id('a5'), club, 60 from t;
select pg_temp.want(jsonb_array_length(public.push_due_reminders()) = 1 and jsonb_array_length(public.push_due_reminders()) = 0, 'it rings once');

-- ---------- the history ----------
select pg_temp.act_as('a7');
select pg_temp.want(h like '%said no to jan_ph, who asked to join%' and h like '%let in joe_ph%' and h like '%put joe_ph on the competition team%' and h like '%let joe_ph make locked channels%' and h like '%stopped joe_ph making locked channels%' and h like '%gave practice hours to ada_ph%'
  and h like '%set the winter practice goal: 20h 00m each%' and h like '%counted 0h 29m of practice for ari_ph%' and h like '%changed practice for ari_ph%' and h like '%approved time off for ada_ph%', 'the board reads it all') from (select public.club_happened(club)::text h from t) x;
select pg_temp.want(h not like '%sick%' and h not like '%kraken%' and h not like '%Kraken%' and h not like '%Kent%', 'no reason for time off, and no rink') from (select public.club_happened(club)::text h from t) x;
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.club_happened(club, null, 'hours') -> 'lines') l where l ->> 'action' like 'marked who came to %'), 'who came is under hours') from t;
select pg_temp.want((select bool_and(l ->> 'about' = 'practice') and count(*) > 3 from jsonb_array_elements(public.club_happened(club, null, 'practice') -> 'lines') l) and (select bool_and(l ->> 'action' ~ 'ada_ph') and count(*) > 1 from jsonb_array_elements(public.club_happened(club, null, null, 'Ada', array['ada_ph']) -> 'lines') l), 'filters and search') from t;
reset role;
insert into public.club_history (club_id, actor, action) select club, 'pia_ph', x from t, unnest(array['made a password code for ada_ph', 'gave homework to ada_ph', 'sent a cue card to ada_ph: Knees', 'deleted a message by ada_ph in #general', 'answered a jump clip from ada_ph', 'stopped being coached by ada_ph', 'replied to ada_ph''s note on a jump clip']) x;
insert into public.club_history (club_id, actor, action) select club, 'pia_ph', 'made the channel #c' || n from t, generate_series(1, 60) n;
select pg_temp.act_as('a1');
select pg_temp.want(h !~ '(password code|homework|cue card|deleted a message|jump clip|coached by)', 'three kinds aren''t in it, not even old ones') from (select public.club_happened(club)::text || public.club_happened(club, null, null, 'ada_ph')::text || (public.club_roster(club) -> 'history')::text h from t) x;
select pg_temp.want(jsonb_array_length(a -> 'lines') = 40 and (a ->> 'more')::boolean and (b #>> '{lines,0,id}')::bigint < (a #>> '{lines,39,id}')::bigint, 'a page at a time') from (select club, public.club_happened(club) a from t) x, lateral (select public.club_happened(club, (a #>> '{lines,39,id}')::bigint) b) y;
reset role; select public.club_log(club, 'gave homework to ada_ph') from t; select pg_temp.want((select count(*) from public.club_history where action = 'gave homework to ada_ph') = 1, 'and none is written any more');
select pg_temp.want(position('by_name' in p.prosrc) > 0 and position('club_log' in p.prosrc) = 0, 'a password code is in Skate Lodge''s own record') from pg_proc p where p.proname = 'make_password_code';
update public.club_members set board = false where user_id = pg_temp.id('a7');
select pg_temp.act_as('a7'); select pg_temp.want(not pg_temp.ok(public.club_happened(club)) and not pg_temp.ok(public.practice_board(club)), 'off the board, and it closes') from t;

-- ---------- the summary, my own copy, tidying, leaving ----------
select pg_temp.act_as('a2');
select pg_temp.want((select (p ->> 'goal')::integer = 1080 and (p ->> 'days_off')::integer = 7 and (p ->> 'needed')::integer = 600 from jsonb_array_elements(public.practice_summary(club) -> 'people') p where p ->> 'username' = 'ada_ph'), 'the summary') from t;
select pg_temp.want(public.practice_summary(club)::text !~* '(kraken|kent|sick)', 'no rink and no reason') from t;
select pg_temp.act_as('a3');
select pg_temp.want(x #>> '{practice,0,rink}' = 'kraken' and x #>> '{time_off,0,why}' = 'sick' and jsonb_array_length(x -> 'practice_hours') = 1, 'my own copy') from (select public.my_club_life() x) y;
reset role;
-- Everything 110 days back at once, which a real quarter never is: moving only its days would take the medals away, as it should.
alter table public.club_quarters disable trigger on_practice_goal;
update public.club_quarters set starts = starts - 110, ends = ends - 110 where club_id = (select club from t);
alter table public.club_quarters enable trigger on_practice_goal;
update public.practice_times set day = day - 110, came = came - interval '110 days', went = went - interval '110 days' where club_id = (select club from t);
update public.practice_off set from_day = from_day - 110, to_day = to_day - 110 where club_id = (select club from t);
update public.club_members set practice_since = practice_since - interval '110 days', since = since - interval '200 days' where club_id = (select club from t);
insert into public.practice_checkins (user_id, rink_id, at) values (pg_temp.id('a3'), 'kraken', now() - interval '15 days'), (pg_temp.id('a3'), 'kraken', now() - interval '13 days');
select public.tidy_practice();
select pg_temp.want(not exists (select 1 from public.practice_times where club_id = (select club from t) and (rink_id is not null or came is not null or went is not null or slots is not null or seen_in is not null)) and not exists (select 1 from public.practice_off where club_id = (select club from t) and kind is not null)
  and not exists (select 1 from public.practice_checkins where at < now() - interval '14 days') and exists (select 1 from public.practice_checkins where user_id = pg_temp.id('a3')), 'rinks, times and reasons go, and check-ins after 14 days');
select pg_temp.want((select practiced = 30 and goal = 1080 and days_off = 7 from public.practice_totals where user_id = pg_temp.id('a3')) and (select count(*) from public.practice_medals where user_id = pg_temp.id('a4')) = 2, 'the totals and the medals stay');
delete from public.club_quarters where club_id = (select club from t);
select pg_temp.act_as('a2');
select pg_temp.want((select (p ->> 'practiced')::integer = 30 from jsonb_array_elements(public.practice_summary(club, year, 'winter') -> 'people') p where p ->> 'username' = 'ada_ph'), 'also once the year is gone') from t;
select pg_temp.act_as('a3'); select pg_temp.want(pg_temp.ok(public.leave_club(club)), 'Ada leaves') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.practice_totals where user_id = pg_temp.id('a3')) and not exists (select 1 from public.practice_off where user_id = pg_temp.id('a3')) and not exists (select 1 from public.practice_checkins where user_id = pg_temp.id('a3'))
  and not exists (select 1 from public.practice_times where user_id = pg_temp.id('a3') and (not bare or state <> 'yes')), 'and nothing of where she skated stays');
-- Stopping: nothing more is shared.
select pg_temp.act_as('a4'); select pg_temp.want(pg_temp.ok(public.start_practice(club, false)), 'stops') from t;
select pg_temp.want(not (public.practice_now() ->> 'on')::boolean and not pg_temp.ok(public.practice_in('kraken')), 'stopped') from t;
-- Switched off, everything answers no.
reset role; update public.kill_switches set enabled = false where name = 'practice_hours';
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.practice_board(club)) and not pg_temp.ok(public.club_ready(club)) and not (public.practice_now() ->> 'on')::boolean and public.club_life(club) -> 'practice' = 'null'::jsonb and pg_temp.ok(public.club_waiting(club)) and pg_temp.ok(public.club_happened(club)), 'the switch') from t;
reset role; update public.kill_switches set enabled = true where name = 'practice_hours';
delete from auth.users where id = pg_temp.id('a4');
select pg_temp.want(not exists (select 1 from public.practice_times where user_id = pg_temp.id('a4')) and not exists (select 1 from public.practice_medals where user_id = pg_temp.id('a4')), 'an account deleted takes it all');
select 'practice_hours ok' as result;
