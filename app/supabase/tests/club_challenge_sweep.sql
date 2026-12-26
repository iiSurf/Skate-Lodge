-- The weekly club challenge after its sweep (0084). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000084' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.club(n text) returns bigint language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.monday() returns date language sql security definer as $$ select date_trunc('week', public.la_today())::date $$;
-- A session of so many minutes on a day, saved that evening.
create function pg_temp.skate(who text, d date, mins integer) returns void language sql security definer as $$
  insert into public.practice_sessions (id, user_id, date, minutes, saved_at, first_synced_at)
    values ('cs-' || who || '-' || d || '-' || mins, pg_temp.id(who), d, mins, now(), least(now(), (d::timestamp + interval '22 hours') at time zone 'America/Los_Angeles'));
$$;
create function pg_temp.work(n text) returns void language sql security definer as $$ select public.work_club_weeks(pg_temp.club(n)) $$;
create function pg_temp.kept(n text, w date) returns public.club_weeks language sql security definer as $$ select k from public.club_weeks k where k.club_id = pg_temp.club(n) and k.week = w $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
delete from public.toys_won; -- club_challenge.sql runs before this on the same database, and the counts below are of everyone
alter table public.practice_sessions disable trigger user;
insert into auth.users (id, email) select pg_temp.id(x), 'cs.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','a9','e1','e2','e3','e4','e5','e6','e7','e8','e9','f1','f2','f3','f4']) x;
insert into public.profiles (id, username, age_band, created_at) select u.id, 'cs_' || right(u.id::text, 2), '18+', now() - interval '90 days' from auth.users u where u.email like 'cs.%';
insert into public.clubs (name, status, asked_by, checked_at) values ('First Club', 'approved', pg_temp.id('a1'), now()), ('Four Club', 'approved', pg_temp.id('f1'), now());
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club('First Club'), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','a9']) x;
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club('Four Club'), pg_temp.id(x), case x when 'f1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['f1','f2','f3','f4']) x;
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date - 7 $$;

-- ---------- people who join on the Monday after a club's first week don't make it harder ----------
-- Four of nine skate two hours last week, over the goal for nine (660). Nobody has looked since, and nine more have joined this week.
select pg_temp.skate(x, pg_temp.monday() - 3, 120) from unnest(array['a1','a2','a3','a4']) x;
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club('First Club'), pg_temp.id(x), 'skater', pg_temp.monday()::timestamp at time zone 'America/Los_Angeles' from unnest(array['e1','e2','e3','e4','e5','e6','e7','e8','e9']) x;
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, worked_at) values (pg_temp.club('First Club'), pg_temp.monday() - 7, 3, 660, 2, 300, now() - interval '1 day');
select pg_temp.work('First Club');
select pg_temp.want((select k.usual = 3 and k.goal = 660 and k.skaters = 4 and k.won_at is not null from pg_temp.kept('First Club', pg_temp.monday() - 7) k), 'last week keeps its goal, and is won');
select pg_temp.want((select count(*) = 4 from public.toys_won where week = pg_temp.monday() - 7), 'and the four have it');
-- While it's running, a first week does follow the people who join.
delete from public.club_weeks where club_id = pg_temp.club('First Club');
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date $$;
select pg_temp.work('First Club');
select pg_temp.want((select k.usual = 6 from pg_temp.kept('First Club', pg_temp.monday()) k), 'a third of all eighteen');
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date - 7 $$;

-- ---------- skated in a week that's already won: yours at once ----------
update public.club_weeks set won_at = now(), worked_at = now() where club_id = pg_temp.club('First Club') and week = pg_temp.monday();
select pg_temp.act_as('a5');
select pg_temp.want((select r ->> 'won' = 'true' and r #>> '{mine,skated}' = 'false' and r -> 'open' = '[]'::jsonb from public.club_challenge(pg_temp.club('First Club')) r), 'not for someone who hasn''t skated');
reset role;
select pg_temp.skate('a5', public.la_today(), 60);
update public.practice_sessions set first_synced_at = now() where user_id = pg_temp.id('a5');
select pg_temp.act_as('a5');
select pg_temp.want((select r #>> '{mine,skated}' = 'true' and (r #>> '{open,0,week}')::date = pg_temp.monday() and r #>> '{open,0,giant}' = 'false' and r ->> 'skaters' = '0' from public.club_challenge(pg_temp.club('First Club')) r), 'theirs at the first look, and the club''s count doesn''t move');
select pg_temp.want(jsonb_array_length(public.my_toys() -> 'toys') = 1, 'and in the Wardrobe');
reset role;
select pg_temp.want((select count(*) = 1 from public.toys_won where week = pg_temp.monday()), 'only theirs: nobody else''s is given by their look');
update public.club_weeks set giant_at = now() where club_id = pg_temp.club('First Club') and week = pg_temp.monday();
select pg_temp.act_as('a5');
select pg_temp.want((select jsonb_array_length(r -> 'open') = 1 and r #>> '{open,0,giant}' = 'true' from public.club_challenge(pg_temp.club('First Club')) r), 'the giant one too, once it''s won');

-- ---------- "So close" is for those who skated as a member ----------
reset role;
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, done, worked_at) values (pg_temp.club('First Club'), pg_temp.monday() - 7, 6, 1320, 4, 1000, true, now());
select pg_temp.skate('e1', pg_temp.monday() - 4, 60);
select pg_temp.act_as('e1');
select pg_temp.want((select r -> 'missed' = 'null'::jsonb from public.club_challenge(pg_temp.club('First Club')) r), 'joined after: not told');
select pg_temp.act_as('a1');
select pg_temp.want((select r #>> '{missed,percent}' = '75' from public.club_challenge(pg_temp.club('First Club')) r), 'a member who skated is');
select pg_temp.act_as('a9');
select pg_temp.want((select r -> 'missed' = 'null'::jsonb from public.club_challenge(pg_temp.club('First Club')) r), 'one who didn''t isn''t');

-- ---------- a club of four that won, and then lost a member ----------
reset role;
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, won_at, done, worked_at) values (pg_temp.club('Four Club'), pg_temp.monday() - 7, 3, 660, 3, 700, now(), true, now());
insert into public.toys_won (user_id, week, club_id) values (pg_temp.id('f1'), pg_temp.monday() - 7, pg_temp.club('Four Club'));
delete from public.club_members where user_id = pg_temp.id('f4');
select pg_temp.act_as('f1');
select pg_temp.want((select r ->> 'small' = 'true' and (r #>> '{open,0,week}')::date = pg_temp.monday() - 7 and r -> 'skaters' is null and r -> 'points' is null from public.club_challenge(pg_temp.club('Four Club')) r), 'still theirs to pick up, with no count of this week');
select pg_temp.act_as('f2');
select pg_temp.want((select r ->> 'small' = 'true' and r -> 'open' = '[]'::jsonb from public.club_challenge(pg_temp.club('Four Club')) r), 'nothing for one who has none');
reset role;
-- Won this week while there were four: one who skates after that still gets theirs.
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, won_at, worked_at) values (pg_temp.club('Four Club'), pg_temp.monday(), 3, 660, 3, 700, now(), now() - interval '1 hour');
select pg_temp.skate('f2', public.la_today(), 60);
update public.practice_sessions set first_synced_at = now() where user_id = pg_temp.id('f2');
select pg_temp.act_as('f2');
select pg_temp.want((select r ->> 'small' = 'true' and (r #>> '{open,0,week}')::date = pg_temp.monday() and r -> 'skaters' is null from public.club_challenge(pg_temp.club('Four Club')) r), 'theirs, though the club is three now');
select pg_temp.act_as('f3');
select pg_temp.want((select r -> 'open' = '[]'::jsonb from public.club_challenge(pg_temp.club('Four Club')) r), 'not for one who didn''t skate');
reset role;
select pg_temp.want((select k.worked_at < now() - interval '50 minutes' from pg_temp.kept('Four Club', pg_temp.monday()) k), 'and nothing was counted');

-- ---------- a session dated the Monday after isn't this week's ----------
-- A day ahead of the clock is allowed for travelers. Sunday evening, in a week that's won: it belongs to the next one.
select pg_get_functiondef('public.la_today()'::regprocedure) as was \gset
create or replace function public.la_today() returns date language sql stable set search_path = '' as $$ select date_trunc('week', now() at time zone 'America/Los_Angeles')::date - 1 $$;
delete from public.club_weeks where club_id = pg_temp.club('First Club');
delete from public.toys_won;
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, won_at, worked_at) values (pg_temp.club('First Club'), pg_temp.monday(), 6, 1320, 8, 1400, now(), now());
insert into public.practice_sessions (id, user_id, date, minutes, saved_at, first_synced_at) values ('cs-ahead', pg_temp.id('a7'), pg_temp.monday() + 7, 60, now(), ((pg_temp.monday() + 6)::timestamp + interval '20 hours') at time zone 'America/Los_Angeles');
select pg_temp.act_as('a7');
select pg_temp.want((select r #>> '{mine,skated}' = 'false' and r #>> '{mine,xp}' = '0' and r -> 'open' = '[]'::jsonb from public.club_challenge(pg_temp.club('First Club')) r), 'next Monday''s session wins nothing this week');
reset role;
:was;

-- ---------- someone leaves in a club's first week ----------
delete from public.club_weeks where club_id = pg_temp.club('First Club');
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date $$;
select pg_temp.work('First Club');
create temp table was as select k.usual, k.points from pg_temp.kept('First Club', pg_temp.monday()) k;
delete from public.club_members where club_id = pg_temp.club('First Club') and user_id in (select pg_temp.id(x) from unnest(array['e3','e4','e5','e6','e7','e8','e9']) x);
select pg_temp.work('First Club');
select pg_temp.want((select k.usual = was.usual and k.goal = 220 * was.usual and k.points = was.points from pg_temp.kept('First Club', pg_temp.monday()) k, was), 'the goal and the points stay as they were');
create or replace function public.challenge_from() returns date language sql immutable set search_path = '' as $$ select date '2026-12-28' $$;
alter table public.practice_sessions enable trigger user;
