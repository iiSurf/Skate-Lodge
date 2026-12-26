-- 0088: an animal won in two clubs is still tossed after leaving one. Run after shop_stars.sql, on the same database. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000088' || who)::uuid $$;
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
    values ('cl-' || who || '-' || d || '-' || mins, pg_temp.id(who), d, mins, now(), least(now(), (d::timestamp + interval '22 hours') at time zone 'America/Los_Angeles'));
$$;
create function pg_temp.work(n text) returns void language sql security definer as $$ select public.work_club_weeks(pg_temp.club(n)) $$;
create function pg_temp.kept(n text, w date) returns public.club_weeks language sql security definer as $$ select k from public.club_weeks k where k.club_id = pg_temp.club(n) and k.week = w $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
alter table public.practice_sessions disable trigger user;
insert into auth.users (id, email) select pg_temp.id(x), 'cl.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'cl_' || x, '18+', now() - interval '90 days' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Left Club', 'approved', pg_temp.id('a1'), now()), ('Stay Club', 'approved', pg_temp.id('a2'), now()), ('Late Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club(c), pg_temp.id(x), case when (c = 'Left Club' and x = 'a1') or (c = 'Stay Club' and x = 'a2') then 'admin' else 'skater' end, now() - interval '80 days'
  from unnest(array['Left Club', 'Stay Club']) c, unnest(array['a1','a2','a3','a4','a5']) x;
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date - 28 $$;
select pg_temp.skate(x, public.la_today(), 60) from unnest(array['a1','a2','a3','a4','a5']) x;
update public.practice_sessions set first_synced_at = now() where id like 'cl-%';
select pg_temp.work('Left Club');
select pg_temp.work('Stay Club');
select pg_temp.want((select club_id = pg_temp.club('Left Club') from public.toys_won where user_id = pg_temp.id('a3') and week = pg_temp.monday()), 'kept under the club counted first');
select pg_temp.want((select won_at is not null from public.club_weeks where club_id = pg_temp.club('Stay Club') and week = pg_temp.monday()), 'both clubs won');

-- In both clubs: tossed by the one it's kept under, and only there.
select pg_temp.act_as('a3');
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Left Club')) -> 'open') = 1 and jsonb_array_length(public.club_challenge(pg_temp.club('Stay Club')) -> 'open') = 0, 'one toss while in both');
-- Left the first: the other tosses it.
select public.leave_club(pg_temp.club('Left Club'));
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Stay Club')) -> 'open') = 1, 'the other club tosses it after leaving');
select pg_temp.act_as('a4');
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Stay Club')) -> 'open') = 0, 'nothing changes for someone still in both');
-- The first is paused: the other tosses it until it's back.
reset role;
update public.clubs set status = 'paused' where name = 'Left Club';
select pg_temp.act_as('a4');
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Stay Club')) -> 'open') = 1, 'the other club tosses it while the first is paused');
reset role;
update public.clubs set status = 'approved' where name = 'Left Club';

-- Another club that hasn't won, or that they joined afterwards, never tosses it.
reset role;
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club('Late Club'), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() from unnest(array['a1','a2','a3','a4']) x;
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, worked_at) values (pg_temp.club('Late Club'), pg_temp.monday(), 3, 660, 2, 300, now());
select pg_temp.act_as('a3');
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Late Club')) -> 'open') = 0, 'a club that has not won');
reset role;
update public.toys_won set week = pg_temp.monday() - 7 where user_id = pg_temp.id('a3');
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, worked_at, won_at) values (pg_temp.club('Late Club'), pg_temp.monday() - 7, 3, 660, 4, 900, now(), now());
select pg_temp.act_as('a3');
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Late Club')) -> 'open') = 0, 'a week from before they joined');

-- Picked up once, it's done.
reset role;
update public.toys_won set week = pg_temp.monday() where user_id = pg_temp.id('a3');
select pg_temp.act_as('a3');
select pg_temp.want((public.challenge_seen('toy', pg_temp.monday()) ->> 'ok')::boolean, 'picked up');
select public.challenge_seen('giant', pg_temp.monday());
select pg_temp.want(jsonb_array_length(public.club_challenge(pg_temp.club('Stay Club')) -> 'open') = 0, 'and not tossed again');
reset role;
alter table public.practice_sessions enable trigger user;
delete from public.clubs where name in ('Left Club', 'Stay Club', 'Late Club');
delete from auth.users where email like 'cl.%@example.com';
select 'toss_after_leaving: all passed' as result;
