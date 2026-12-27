-- The club challenge's first week is January 11, 2027 (0098). Made-up people only.
\set ON_ERROR_STOP 1
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000098' || who)::uuid $$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
reset role;
select pg_temp.want(public.challenge_from() = '2027-01-11' and extract(isodow from public.challenge_from()) = 1, 'a Monday, January 11');

update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'cs.' || x || '@example.com' from unnest(array['a1', 'a2']) x;
insert into public.profiles (id, username, age_band, created_at, holding, miss_seen) values
  (pg_temp.id('a1'), 'cs_a1', '18+', now() - interval '90 days', '2026-12-28', '2027-01-04'), (pg_temp.id('a2'), 'cs_a2', '18+', now() - interval '90 days', '2027-01-11', '2027-01-11');
insert into public.clubs (name, status, asked_by, checked_at) values ('Start Club', 'approved', pg_temp.id('a1'), now());
create function pg_temp.club() returns bigint language sql as $$ select id from public.clubs where name = 'Start Club' $$;
insert into public.club_members (club_id, user_id, role) values (pg_temp.club(), pg_temp.id('a1'), 'admin');
insert into public.club_dates (club_id, kind, title, day) values (pg_temp.club(), 'other', 'Pretend day', '2027-01-20');
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, won_at) select pg_temp.club(), w, 3, 660, 3, 700, now() from unnest(array['2026-12-28', '2027-01-04', '2027-01-11']::date[]) w;
insert into public.toys_won (user_id, week, club_id) select pg_temp.id(p), w, pg_temp.club() from (values ('a1', date '2026-12-28'), ('a2', '2027-01-11')) v(p, w);
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, note) values (pg_temp.id('a1'), 'cs-1', '2026-12-29', 60, now(), '');

-- Run late, and twice: the weeks before it go, the weeks from it on stay, and practice is never touched.
\ir ../migrations/0098_challenge_january.sql
\ir ../migrations/0098_challenge_january.sql
select pg_temp.want((select array_agg(k.week) from public.club_weeks k where k.club_id = pg_temp.club()) = array['2027-01-11']::date[], 'only from the first week on');
select pg_temp.want((select array_agg(t.week) from public.toys_won t where t.user_id in (pg_temp.id('a1'), pg_temp.id('a2'))) = array['2027-01-11']::date[], 'and its animals');
select pg_temp.want((select p.holding is null and p.miss_seen is null from public.profiles p where p.id = pg_temp.id('a1')) and (select p.holding = '2027-01-11' and p.miss_seen = '2027-01-11' from public.profiles p where p.id = pg_temp.id('a2')), 'nobody holds an early one');
select pg_temp.want((select count(*) from public.practice_sessions s where s.user_id = pg_temp.id('a1')) = 1, 'practice stays');
select pg_temp.want(not has_function_privilege('authenticated', 'public.challenge_from()', 'execute') and not has_function_privilege('anon', 'public.challenge_from()', 'execute'), 'nobody but the database asks');

-- The owner's look before launch reads this database as it is (checks/before_launch.sql).
\ir ../checks/before_launch.sql

delete from public.clubs where name = 'Start Club';
delete from auth.users where id in (pg_temp.id('a1'), pg_temp.id('a2'));
