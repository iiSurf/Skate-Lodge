-- The finish line (0068): who sets the hours, and the trophy and XP for reaching them, once a quarter. Made-up people only.
\set ON_ERROR_STOP 1

-- What the club's history holds, newest first.
create function pg_temp.hist(p_club bigint) returns jsonb language sql security definer as $$ select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc, h.id desc), '[]'::jsonb) from public.club_history h where h.club_id = p_club $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000068' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000068' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
create function pg_temp.xp() returns integer language sql as $$ select (public.my_progress() ->> 'total')::integer $$;
create function pg_temp.won() returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(public.my_badges()) b where b ->> 'id' = 'finish-1' and b ->> 'earned' is not null) $$;
create function pg_temp.done(who text) returns integer language sql security definer as $$ select count(*)::integer from public.hour_finishes where user_id = pg_temp.id(who) $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs the club and Bea is on the board. Ada, Ari and Bea are on the team; Kit isn't. Zed runs a club of two with Ada in it.
update public.kill_switches set enabled = true where name in ('club_life', 'signups');
insert into auth.users (id, email) select pg_temp.id(x), 'fl.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','c1']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), n, '18+', now() - interval '60 days'
  from (values ('a1','pia_fl'),('a2','bea_fl'),('a3','ada_fl'),('a4','ari_fl'),('a5','kit_fl'),('c1','zed_fl')) v(x, n);
create temp table t (club bigint, small bigint, h1 bigint, h2 bigint, h3 bigint, h4 bigint, h5 bigint);
grant all on t to public;
insert into public.clubs (name, status, asked_by, checked_at) values ('Finish Club', 'approved', pg_temp.id('a1'), now()), ('Tiny Club', 'approved', pg_temp.id('c1'), null);
insert into t (club, small) select (select id from public.clubs where name = 'Finish Club'), (select id from public.clubs where name = 'Tiny Club');
insert into public.club_members (club_id, user_id, role, board, on_team, since) select t.club, pg_temp.id(x), r, b, m, now() - interval '50 days' from t,
  (values ('a1','admin',false,false),('a2','skater',true,true),('a3','skater',false,true),('a4','skater',false,true),('a5','skater',false,false)) v(x, r, b, m);
insert into public.club_members (club_id, user_id, role, on_team, since) select t.small, pg_temp.id(x), r, true, now() - interval '50 days' from t, (values ('c1','admin'),('a3','skater')) v(x, r);
insert into public.club_hours (club_id, user_id, what, day, asked, minutes, state) select t.club, pg_temp.id(x), w, pg_temp.today() - 1, a, 0, 'waiting' from t,
  (values ('a3','One',240),('a3','Two',60),('a4','Three',300),('a5','Four',300),('a2','Five',300)) v(x, w, a);
update t set h1 = (select id from public.club_hours where club_id = t.club and what = 'One'), h2 = (select id from public.club_hours where club_id = t.club and what = 'Two'), h3 = (select id from public.club_hours where club_id = t.club and what = 'Three'),
  h4 = (select id from public.club_hours where club_id = t.club and what = 'Four'), h5 = (select id from public.club_hours where club_id = t.club and what = 'Five');
create function pg_temp.set_hours(c bigint, m integer) returns jsonb language sql as $$ select public.set_quarter(c, 'winter', greatest(pg_temp.today() - 10, make_date(public.school_year(pg_temp.today()), 7, 1)), least(pg_temp.today() + 20, make_date(public.school_year(pg_temp.today()) + 1, 6, 30)), m) $$;
create function pg_temp.say(h bigint, m integer) returns jsonb language sql as $$ select public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('id', h, 'minutes', m))) from t $$;
create function pg_temp.year() returns integer language sql security definer as $$ select public.school_year(pg_temp.today()) $$;
create or replace function pg_temp.set_hours(c bigint, m integer) returns jsonb language sql as $$ select public.set_quarter(c, 'winter', greatest(pg_temp.today() - 10, make_date(pg_temp.year(), 7, 1)), least(pg_temp.today() + 20, make_date(pg_temp.year() + 1, 6, 30)), m) $$;
grant execute on all functions in schema pg_temp to public;

-- ---------- who sets the hours ----------
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(pg_temp.set_hours(t.club, 120)) and not pg_temp.ok(public.team_hours(t.club, null)), 'never the skater') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(pg_temp.set_hours(t.club, 120)), 'nor another club''s president') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 300)), 'the board does') from t;
select pg_temp.want((r ->> 'can_edit')::boolean and not (r ->> 'can_team')::boolean, 'and only the president picks the team') from (select public.team_hours(club, 'winter') r from t) x;
select pg_temp.want(not pg_temp.ok(public.set_team(t.club, array['ada_fl'])), 'which the database holds to') from t;
select pg_temp.act_as('a1');
select pg_temp.want((public.team_hours(t.club, 'winter') ->> 'can_team')::boolean and pg_temp.hist(t.club) #>> '{0,action}' like 'set winter quarter%' and pg_temp.hist(t.club) #>> '{0,actor}' = 'bea_fl', 'the history says who set it') from t;

-- ---------- what the Club page's tiles show ----------
select pg_temp.want(public.club_life(t.club) -> 'next' = 'null'::jsonb and (public.club_life(t.club) ->> 'on_board')::integer = 2, 'the president and Bea') from t;
create temp table fr (f bigint, g bigint);
grant all on fr to public;
insert into fr select (public.save_fundraiser(t.club, null, 'Bake sale', 'Student union', null, pg_temp.today() + 3, '11:00', '14:00', 60, 2) ->> 'id')::bigint, (public.save_fundraiser(t.club, null, 'Skate swap', 'The rink', null, pg_temp.today() + 9, '09:00', '13:00', 120, 2) ->> 'id')::bigint from t;
select pg_temp.act_as('a5');
select pg_temp.want(public.club_life(t.club) -> 'next' = jsonb_build_object('name', 'Bake sale', 'day', pg_temp.today() + 3, 'at', '11:00:00', 'mine', false), 'the next one') from t;
select pg_temp.want(pg_temp.ok(public.take_time(fr.g, 1, 'Kit')), 'a time on the later one') from fr;
select pg_temp.want(public.club_life(t.club) -> 'next' = jsonb_build_object('name', 'Skate swap', 'day', pg_temp.today() + 9, 'at', '11:00:00', 'mine', true), 'your own time first') from t;
select pg_temp.want(l #>> '{list,0,my_from}' is null and (l #>> '{list,0,each}')::integer = 60 and l #>> '{list,1,my_from}' = '11:00:00', 'and in the list') from (select public.club_fundraisers_list(club) l from t) x;
-- Each time's places, for the list's own tiles (0074): how many are open and whether one is yours, and never who.
select pg_temp.want(jsonb_array_length(l #> '{list,0,times}') = 3 and l #> '{list,1,times,1}' = jsonb_build_object('n', 1, 'from', '11:00:00', 'started', false, 'open', 1, 'mine', true)
  and l #> '{list,1,times,0,open}' = '2'::jsonb and l::text not like '%Kit%', 'the times on the list') from (select public.club_fundraisers_list(club) l from t) x;
select pg_temp.act_as('a4');
select pg_temp.want(l #> '{list,1,times,1,mine}' = 'false'::jsonb and l::text not like '%Kit%', 'someone else''s time is only a place gone') from (select public.club_fundraisers_list(club) l from t) x;
select pg_temp.act_as('c1');
select pg_temp.want(public.club_fundraisers_list(t.club) = jsonb_build_object('ok', false), 'and nothing for another club') from t;
select pg_temp.act_as('a5');

-- ---------- crossing the line ----------
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.say(h1, 240)), 'four of five hours') from t;
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.won() and pg_temp.xp() = 0 and public.my_hours(t.club) #> '{quarters,0,finish}' = 'null'::jsonb, 'not there yet') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.say(h2, 60)), 'the fifth') from t;
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.won() and pg_temp.xp() = 150, 'a trophy and 150 XP');
select pg_temp.want(public.my_hours(t.club) #>> '{quarters,0,finish,xp}' = '150' and exists (select 1 from jsonb_array_elements(public.my_club_life() -> 'hours_finished') f where f ->> 'quarter' = 'winter' and f ->> 'club' = 'Finish Club'), 'on the hours page, and in the download') from t;
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') i where i ->> 'title' = 'You finished your winter hours'), 'and a line in the inbox');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 600)) and pg_temp.ok(pg_temp.set_hours(t.club, 120)) and pg_temp.ok(pg_temp.set_hours(t.club, 300)), 'more, less, and back') from t;
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.won() and pg_temp.xp() = 150 and pg_temp.done('a3') = 1, 'once a quarter, and asking for more later takes nothing back');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.say(h2, 30)), 'a correction') from t;
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.won() and pg_temp.xp() = 0, 'takes it back');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.say(h2, 60)) and pg_temp.ok(pg_temp.say(h4, 300)), 'and it returns') from t;
select pg_temp.want(pg_temp.done('a3') = 1 and pg_temp.done('a5') = 0, 'but nobody off the team crosses');
select pg_temp.want(not pg_temp.ok(pg_temp.say(h5, 300)) and pg_temp.done('a2') = 0, 'nor by approving their own') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.set_team(t.club, array['ada_fl', 'ari_fl', 'bea_fl', 'kit_fl'])) and pg_temp.done('a5') = 1, 'put on the team with the hours done') from t;

-- ---------- what doesn't count ----------
select pg_temp.act_as('c1');
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.small, 120)), 'a club of two sets hours') from t;
reset role;
insert into public.club_hours (club_id, user_id, what, day, asked, minutes, state, decided_by, decided_at) select t.small, pg_temp.id('c1'), 'Tiny', pg_temp.today() - 1, 300, 300, 'yes', pg_temp.id('a3'), now() from t;
select pg_temp.want(pg_temp.done('c1') = 0, 'too small a club pays nothing');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 60)) and pg_temp.ok(pg_temp.say(h3, 90)) and pg_temp.done('a4') = 0, 'nor does an hour or two asked for') from t;
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 300)) and pg_temp.ok(pg_temp.say(h3, 300)) and pg_temp.done('a4') = 1, 'the same skater, with the hours done') from t;

-- ---------- what the review found (2026-12-23) ----------
-- Moved days: the same hours finish one quarter, never one after another; and a skater's own new entry takes nothing away.
-- away: a day of this school year far from today, whenever this runs.
reset role;
create function pg_temp.away(d integer) returns date language sql as $$ select case when extract(month from pg_temp.today()) >= 7 then make_date(pg_temp.year() + 1, 6, 20 + d) else make_date(pg_temp.year(), 7, d) end $$;
grant execute on all functions in schema pg_temp to public;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.set_quarter(t.club, 'winter', pg_temp.away(1), pg_temp.away(2), 300)), 'the quarter moves off its hours') from t;
select pg_temp.want(pg_temp.done('a4') = 0 and pg_temp.done('a5') = 0, 'and the finishes go with it');
select pg_temp.want(pg_temp.ok(public.set_quarter(t.club, 'spring', greatest(pg_temp.today() - 10, make_date(pg_temp.year(), 7, 1)), least(pg_temp.today() + 20, make_date(pg_temp.year() + 1, 6, 30)), 300)) and pg_temp.done('a4') = 1, 'the right quarter pays once') from t;
select pg_temp.want(pg_temp.ok(public.set_quarter(t.club, 'spring', pg_temp.away(5), pg_temp.away(6), 300)) and pg_temp.done('a4') = 0, 'and is taken back the same way') from t;
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 300)) and pg_temp.done('a4') = 1, 'back where it was') from t;
-- Whoever sets the hours doesn't cross by setting them.
reset role;
update public.club_hours set state = 'yes', minutes = 300, decided_by = pg_temp.id('a1'), decided_at = now() from t where club_hours.id = t.h5;
delete from public.hour_finishes where user_id = pg_temp.id('a2');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 120)) and pg_temp.ok(pg_temp.set_hours(t.club, 300)) and pg_temp.done('a2') = 0, 'never by their own setting') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 300)) and pg_temp.done('a2') = 1, 'by someone else''s') from t;
-- A finish from before more was asked for says what it was for, and an entry still waiting doesn't touch it.
select pg_temp.want(pg_temp.ok(pg_temp.set_hours(t.club, 900)), 'more is asked for') from t;
select pg_temp.act_as('a4');
select pg_temp.want((select (q #>> '{finish,needed}')::integer = 300 and (q ->> 'needed')::integer = 900 from jsonb_array_elements(public.my_hours(t.club) -> 'quarters') q where q ->> 'term' = 'winter'), 'the finish keeps its own number') from t;
select pg_temp.want(pg_temp.ok(public.add_hours(t.club, 'Snack table', pg_temp.today(), 30)) and pg_temp.done('a4') = 1, 'waiting hours take nothing away') from t;
-- Two clubs: turned down in one, held by the other.
reset role;
insert into public.club_members (club_id, user_id, role, board, on_team, since) select t.small, pg_temp.id(x), 'skater', false, true, now() - interval '50 days' from t, unnest(array['a2','a3','a4']) x on conflict (club_id, user_id) do update set on_team = true;
insert into public.club_hours (club_id, user_id, what, day, asked, minutes, state, decided_by, decided_at) select t.small, pg_temp.id('a4'), 'Other club', pg_temp.today() - 1, 300, 300, 'yes', pg_temp.id('c1'), now() from t;
select pg_temp.want(pg_temp.done('a4') = 1, 'still one a quarter');
update public.club_hours set minutes = 0, state = 'no' from t where club_hours.club_id = t.club and user_id = pg_temp.id('a4') and state = 'yes';
select pg_temp.want((select f.club_id = t.small from public.hour_finishes f, t where f.user_id = pg_temp.id('a4')), 'the other club''s hours hold it');
-- A fundraiser that has ended is never the next one.
insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people) select t.club, 'Long gone', 'Rink', pg_temp.today() - 1, '09:00', '10:00', 60, 2 from t;
select pg_temp.act_as('a4');
select pg_temp.want(coalesce(public.club_life(t.club) #>> '{next,name}', '') <> 'Long gone', 'over is over') from t;

-- ---------- the day's limit, leaving, and starting fresh ----------
reset role;
select pg_temp.want((r ->> 'total')::integer = 450 and (r ->> 'today')::integer = 300, 'the 150 come whole on a full day, and aren''t doubled or limited') from (select public.progress_state(pg_temp.id('a4'), array[(pg_temp.today(), 'session', 'x', 900, '{}'::jsonb, true)::public.xp_item, (pg_temp.today(), 'finish', 'y', 150, '{}'::jsonb, true)::public.xp_item]) r) x;
delete from public.club_hours where user_id = pg_temp.id('a4');
delete from public.club_members where user_id = pg_temp.id('a4');
select pg_temp.want(pg_temp.done('a4') = 1, 'hours tidied away and a club left change nothing');
insert into public.fresh_starts (user_id, at) values (pg_temp.id('a4'), now() + interval '1 second');
select pg_temp.act_as('a4');
select pg_temp.want(not pg_temp.won() and pg_temp.xp() = 0, 'a fresh start is fresh');
do $$ begin perform count(*) from public.hour_finishes; raise exception 'TEST FAILED: the finishes are readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.settle_finish(1, null, 2026, 'winter', false); raise exception 'TEST FAILED: anyone can settle'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.paid_finishes(pg_temp.id('a3')); raise exception 'TEST FAILED: anyone can read them'; exception when insufficient_privilege then null; end $$;

-- ---------- tidy up ----------
reset role;
delete from public.clubs where name in ('Finish Club', 'Tiny Club');
delete from auth.users where id::text like '%0068__';
select pg_temp.want(not exists (select 1 from public.hour_finishes where user_id::text like '%0068__'), 'and it goes with the account');
