-- The weekly club challenge (0083). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000083' || who)::uuid $$;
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
    values ('cc-' || who || '-' || d || '-' || mins, pg_temp.id(who), d, mins, now(), least(now(), (d::timestamp + interval '22 hours') at time zone 'America/Los_Angeles'));
$$;
create function pg_temp.work(n text) returns void language sql security definer as $$ select public.work_club_weeks(pg_temp.club(n)) $$;
create function pg_temp.kept(n text, w date) returns public.club_weeks language sql security definer as $$ select k from public.club_weeks k where k.club_id = pg_temp.club(n) and k.week = w $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
-- The save time is stamped by a trigger; here it's set by hand, so a week can be in the past.
alter table public.practice_sessions disable trigger user;
insert into auth.users (id, email) select pg_temp.id(x), 'cc.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','a9','b1','b2','b3','c1']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'cc_' || x, '18+', now() - interval '90 days' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','a9','b1','b2','b3','c1']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Nine Club', 'approved', pg_temp.id('a1'), now()), ('Three Club', 'approved', pg_temp.id('b1'), now());
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club('Nine Club'), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['a1','a2','a3','a4','a5','a6','a7','a8','a9']) x;
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club('Three Club'), pg_temp.id(x), case x when 'b1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['b1','b2','b3']) x;

-- ---------- the numbers ----------
select pg_temp.want(public.week_points(150, 1, 3) = 200 and public.week_points(1000, 17, 17) = 2000 and public.week_points(100, 60, 3) = 250, 'one more for each usual number of skaters, 2.5 at most');
select pg_temp.want(public.usual_skaters(pg_temp.club('Nine Club'), pg_temp.monday(), 52) = 17 and public.usual_skaters(pg_temp.club('Nine Club'), pg_temp.monday(), 9) = 3
  and public.usual_skaters(pg_temp.club('Nine Club'), pg_temp.monday(), 4) = 3, 'a third of the members to begin with, never under 3');

-- ---------- before it starts, and who may ask ----------
create or replace function public.challenge_from() returns date language sql immutable set search_path = '' as $$ select date '2199-01-05' $$;
select pg_temp.act_as('a1');
select pg_temp.want((select r ->> 'starts' = '2199-01-05' and r -> 'points' is null from public.club_challenge(pg_temp.club('Nine Club')) r), 'before the first week it only says when');
reset role;
select pg_temp.want((select count(*) = 0 from public.club_weeks), 'and nothing is kept');
-- From here the first week was four weeks ago.
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date - 28 $$;
select pg_temp.act_as('c1');
select pg_temp.want((public.club_challenge(pg_temp.club('Nine Club')) ->> 'ok') = 'false', 'someone outside the club is told nothing');
select pg_temp.act_as('b1');
select pg_temp.want((select r ->> 'small' = 'true' and r -> 'skaters' is null and r -> 'mine' is null from public.club_challenge(pg_temp.club('Three Club')) r), 'three members are too few to count');
do $$ begin
  begin perform * from public.club_weeks; raise exception 'TEST FAILED: the weeks were read'; exception when insufficient_privilege then null; end;
  begin perform * from public.toys_won; raise exception 'TEST FAILED: who won was read'; exception when insufficient_privilege then null; end;
  begin insert into public.toys_won (user_id, week) values (auth.uid(), date_trunc('week', now())::date); raise exception 'TEST FAILED: an animal was taken'; exception when insufficient_privilege then null; end;
  begin update public.profiles set holding = date_trunc('week', now())::date; raise exception 'TEST FAILED: held without asking'; exception when insufficient_privilege then null; end;
  begin perform public.work_club_weeks(1); raise exception 'TEST FAILED: a skater worked a club out'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------- a week two weeks ago that is won, and one last week that isn't ----------
-- Six of nine skate an hour each: each has 80 for the session, so 480 between them, times 1 + 6/3 (2.5 at most) = 1,200, over 220 × 3 = 660 and over 990.
insert into public.club_weeks (club_id, week, usual, goal, worked_at) values (pg_temp.club('Nine Club'), pg_temp.monday() - 14, 3, 660, now() - interval '9 days');
select pg_temp.skate(x, pg_temp.monday() - 12, 60) from unnest(array['a1','a2','a3','a4','a5','a6']) x;
select pg_temp.skate('a1', pg_temp.monday() - 5, 60), pg_temp.skate('a7', pg_temp.monday() - 5, 60);
select pg_temp.work('Nine Club');
select pg_temp.want((select k.skaters = 6 and k.points = 1200 and k.goal = 660 and k.won_at is not null and k.giant_at is not null and k.done from pg_temp.kept('Nine Club', pg_temp.monday() - 14) k), 'won, and by enough for a giant one');
select pg_temp.want((select count(*) = 6 and bool_and(t.giant) and bool_or(t.user_id = pg_temp.id('a6')) and not bool_or(t.user_id = pg_temp.id('a7')) from public.toys_won t where t.week = pg_temp.monday() - 14), 'everyone who skated has it, and nobody else');
-- The next week's usual number goes up by one at most: 4, so 880; two skaters have 160, times 1.5.
select pg_temp.want((select k.usual = 4 and k.goal = 880 and k.skaters = 2 and k.points = 240 and k.won_at is null from pg_temp.kept('Nine Club', pg_temp.monday() - 7) k), 'the week after follows from it');
select pg_temp.want((select count(*) = 0 from public.toys_won t where t.week = pg_temp.monday() - 7), 'and nobody has its animal');
select pg_temp.want((select k.usual <= 4 and not k.done from pg_temp.kept('Nine Club', pg_temp.monday()) k), 'this week is open');

-- ---------- a skater's own ----------
select pg_temp.act_as('a1');
create temp table seen as select public.club_challenge(pg_temp.club('Nine Club')) as r;
grant select on seen to public;
select pg_temp.want((select jsonb_array_length(r -> 'open') = 1 and r #>> '{open,0,giant}' = 'true' and r #>> '{open,0,picked}' = 'false' and (r #>> '{open,0,skaters}')::integer = 6 from seen), 'one to pick up');
select pg_temp.want((select r -> 'missed' = 'null'::jsonb and jsonb_array_length(r -> 'wins') = 1 from seen), '27 percent isn''t a near miss');
select pg_temp.want((select r::text !~ 'cc_|00000000' from seen), 'no name and no account in the answer');
reset role;
update public.club_weeks set points = 700, done = false where week = pg_temp.monday() - 7;
select pg_temp.act_as('a1');
select pg_temp.want((select r -> 'missed' = 'null'::jsonb from public.club_challenge(pg_temp.club('Nine Club')) r), 'nor one that can still be won');
reset role;
update public.club_weeks set done = true where week = pg_temp.monday() - 7;
select pg_temp.act_as('a1');
select pg_temp.want((select r #>> '{missed,percent}' = '79' from public.club_challenge(pg_temp.club('Nine Club')) r), 'how close last week was');
select pg_temp.want((public.hold_toy(pg_temp.monday() - 7) ->> 'ok') = 'false' and (public.hold_toy(date '2020-01-06') ->> 'ok') = 'false', 'one that wasn''t won can''t be held');
select pg_temp.want((public.challenge_seen('toy', pg_temp.monday() - 7) ->> 'ok') = 'false', 'nor picked up');
select pg_temp.want((public.challenge_seen('toy', pg_temp.monday() - 14) ->> 'holding')::date = pg_temp.monday() - 14, 'picked up and held');
select pg_temp.want((public.challenge_seen('toy', pg_temp.monday() - 14) ->> 'ok') = 'false', 'once');
select pg_temp.want((public.challenge_seen('giant', pg_temp.monday() - 14) ->> 'ok') = 'true' and (public.challenge_seen('miss', pg_temp.monday() - 7) ->> 'ok') = 'true'
  and (public.challenge_seen('miss', pg_temp.monday() + 70) ->> 'ok') = 'false' and (public.challenge_seen(null, null) ->> 'ok') = 'false', 'the giant one and the miss, seen');
select pg_temp.want((select r -> 'open' = '[]'::jsonb and r -> 'missed' = 'null'::jsonb from public.club_challenge(pg_temp.club('Nine Club')) r), 'nothing is shown twice');
select pg_temp.want((select (r ->> 'holding')::date = pg_temp.monday() - 14 and jsonb_array_length(r -> 'toys') = 1 and r #>> '{toys,0,club}' = 'Nine Club' from public.my_toys() r), 'and it''s with the others');
select pg_temp.want((public.my_outfit() ->> 'toy')::date = pg_temp.monday() - 14 and (public.my_outfit() ->> 'toys') = 'true' and (public.my_pond() ->> 'giant')::date = pg_temp.monday() - 14, 'worn, and the giant one on the pond');
select pg_temp.want((public.hold_toy(null) ->> 'ok') = 'true', 'put away');
select pg_temp.want((public.my_outfit() -> 'toy') = 'null'::jsonb, 'nothing held');
select pg_temp.want((public.hold_toy(pg_temp.monday() - 14) ->> 'ok') = 'true', 'held again');
select pg_temp.act_as('a7');
select pg_temp.want((select r -> 'open' = '[]'::jsonb and r #>> '{missed,percent}' = '79' from public.club_challenge(pg_temp.club('Nine Club')) r), 'someone who only skated last week');
select pg_temp.act_as('a9');
select pg_temp.want((select r -> 'missed' = 'null'::jsonb and r #>> '{mine,skated}' = 'false' from public.club_challenge(pg_temp.club('Nine Club')) r), 'someone who didn''t skate isn''t told of a miss');

-- ---------- friends ----------
reset role;
select public.make_friends(pg_temp.id('a1'), pg_temp.id('c1'));
select pg_temp.act_as('c1');
select pg_temp.want((select (r ->> 'toy')::date = pg_temp.monday() - 14 and (r ->> 'giant')::date = pg_temp.monday() - 14 from public.visit_pond('cc_a1') r), 'a friend sees both on the pond');
select pg_temp.want((select (f ->> 'toy')::date = pg_temp.monday() - 14 from jsonb_array_elements(public.my_friends() -> 'friends') f where f ->> 'username' = 'cc_a1'), 'and in their list');
select pg_temp.act_as('a2');
select pg_temp.want((public.visit_pond('cc_a1') ->> 'ok') = 'false', 'a clubmate who isn''t a friend doesn''t');

-- ---------- this week ----------
reset role;
delete from public.club_weeks where week = pg_temp.monday();
select pg_temp.act_as('a3');
select pg_temp.want((select r #>> '{mine,xp}' = '0' and r ->> 'skaters' = '0' and r ->> 'won' = 'false' from public.club_challenge(pg_temp.club('Nine Club')) r), 'a week begins empty');
reset role;
select pg_temp.skate('a3', public.la_today(), 60), pg_temp.skate('a4', public.la_today(), 60);
-- The clock a test can't move: the week was worked out a minute ago, before either was saved.
update public.practice_sessions set first_synced_at = now() where id like 'cc-a_-' || public.la_today() || '%';
update public.club_weeks set worked_at = now() - interval '1 minute' where week = pg_temp.monday();
select pg_temp.act_as('a5');
select pg_temp.want((select r ->> 'skaters' = '0' from public.club_challenge(pg_temp.club('Nine Club')) r), 'someone else''s session shows within ten minutes, not at once');
select pg_temp.act_as('a3');
select pg_temp.want((select r #>> '{mine,xp}' = '80' and r #>> '{mine,skated}' = 'true' from public.club_challenge(pg_temp.club('Nine Club')) r), 'your own part shows at once');
select pg_temp.want((select r ->> 'skaters' = '0' and r ->> 'points' = '0' from public.club_challenge(pg_temp.club('Nine Club')) r), 'but saving something doesn''t count the club again: two looks would give someone else''s XP');
reset role;
update public.club_weeks set worked_at = now() - interval '11 minutes' where week = pg_temp.monday();
select pg_temp.act_as('a5');
select pg_temp.want((select r ->> 'skaters' = '2' from public.club_challenge(pg_temp.club('Nine Club')) r), 'ten minutes on, both count');
-- 150 a skater a week is the most that counts.
reset role;
select pg_temp.skate('a3', public.la_today(), 120);
select pg_temp.work('Nine Club');
select pg_temp.want((select k.points = public.week_points(230, 2, k.usual) from pg_temp.kept('Nine Club', pg_temp.monday()) k), 'one skater can''t carry it');
-- Won stays won, whoever deletes what.
update public.club_weeks set won_at = now() where week = pg_temp.monday();
select pg_temp.work('Nine Club');
select pg_temp.want((select count(*) = 2 from public.toys_won where week = pg_temp.monday()), 'both have this week''s');
delete from public.practice_sessions where user_id = pg_temp.id('a4') and date = public.la_today();
select pg_temp.work('Nine Club');
select pg_temp.want((select k.won_at is not null and k.skaters = 2 and k.points = public.week_points(230, 2, k.usual) from pg_temp.kept('Nine Club', pg_temp.monday()) k) and (select count(*) = 2 from public.toys_won where week = pg_temp.monday()), 'a week won stays won, and its numbers don''t drop: that would say whose they were');
-- Someone who joined after a week was over has no part in it.
select pg_temp.skate('c1', pg_temp.monday() - 3, 60);
insert into public.club_members (club_id, user_id, role) values (pg_temp.club('Nine Club'), pg_temp.id('c1'), 'skater');
update public.club_weeks set done = false where week = pg_temp.monday() - 7;
select pg_temp.work('Nine Club');
select pg_temp.want((select k.skaters = 2 from pg_temp.kept('Nine Club', pg_temp.monday() - 7) k), 'a new member doesn''t change last week');

-- ---------- the separate review's cases (2026-12-25) ----------
-- Removed: nothing moves. Joined after skating: only what comes after counts.
create temp table before as select * from pg_temp.kept('Nine Club', pg_temp.monday());
delete from public.club_members where club_id = pg_temp.club('Nine Club') and user_id = pg_temp.id('a3');
select pg_temp.work('Nine Club');
select pg_temp.want((select k.skaters = b.skaters and k.points = b.points from pg_temp.kept('Nine Club', pg_temp.monday()) k, before b), 'a member who''s removed takes no numbers along');
select pg_temp.skate('b2', pg_temp.monday() - 14, 60), pg_temp.skate('b2', pg_temp.monday() - 9, 45);
update public.club_members set since = (pg_temp.monday() - 10)::timestamp at time zone 'America/Los_Angeles' where user_id = pg_temp.id('b2');
-- Three members, two won-sized weeks, and then a fourth: those weeks stay uncounted.
select pg_temp.skate(x, pg_temp.monday() - 4, 120) from unnest(array['b1','b2','b3']) x;
insert into public.club_weeks (club_id, week, usual, goal, worked_at) values (pg_temp.club('Three Club'), pg_temp.monday() - 7, 3, 660, now() - interval '9 days');
insert into public.club_members (club_id, user_id, role) values (pg_temp.club('Three Club'), pg_temp.id('a9'), 'skater');
select pg_temp.work('Three Club');
select pg_temp.want((select k.skaters = 0 and k.points = 0 and k.won_at is null from pg_temp.kept('Three Club', pg_temp.monday() - 7) k) and not exists (select 1 from public.toys_won where user_id = pg_temp.id('b1')), 'a week with three members isn''t counted later');
select pg_temp.want((select k.usual = 3 and k.goal = 660 from pg_temp.kept('Three Club', pg_temp.monday()) k), 'this one is, with four');
-- Work off the ice counts for the club as it does for you: three days of it in a week give XP, so there's some from Wednesday on.
insert into public.office_logs (user_id, day, kind, minutes) select pg_temp.id('b3'), d::date, 'strength', 30 from generate_series(pg_temp.monday(), public.la_today(), interval '1 day') d;
select pg_temp.work('Three Club');
select pg_temp.act_as('b3');
select pg_temp.want((select ((r #>> '{mine,xp}')::integer > 0 or extract(isodow from now() at time zone 'America/Los_Angeles') < 3) and (r ->> 'points')::integer >= (r #>> '{mine,xp}')::integer and r ->> 'skaters' = '0' from public.club_challenge(pg_temp.club('Three Club')) r), 'off ice work counts, and isn''t skating');
reset role;
-- In two clubs that won the same week: the giant one, and the club it came from.
insert into public.club_members (club_id, user_id, role, since) values (pg_temp.club('Nine Club'), pg_temp.id('b1'), 'skater', now() - interval '80 days');
delete from public.toys_won where user_id = pg_temp.id('b1');
insert into public.toys_won (user_id, week, club_id) values (pg_temp.id('b1'), pg_temp.monday() - 7, pg_temp.club('Three Club'));
update public.club_weeks set won_at = now(), giant_at = now(), done = false where club_id = pg_temp.club('Nine Club') and week = pg_temp.monday() - 7;
select pg_temp.work('Nine Club');
select pg_temp.want((select t.giant and t.club_id = pg_temp.club('Nine Club') from public.toys_won t where t.user_id = pg_temp.id('b1') and t.week = pg_temp.monday() - 7), 'the giant one is shown by the club that won it');

-- ---------- starting fresh, a closed account, the switch ----------
select pg_temp.act_as('a1');
select pg_temp.want((public.start_fresh() ->> 'ok') = 'true', 'started fresh');
select pg_temp.want((public.my_toys() -> 'toys') = '[]'::jsonb and (public.my_toys() -> 'holding') = 'null'::jsonb, 'the animals go with the rest');
reset role;
select pg_temp.want((select k.won_at is not null from pg_temp.kept('Nine Club', pg_temp.monday() - 14) k), 'the club keeps its win');
update public.kill_switches set enabled = false where name = 'club_challenge';
select pg_temp.act_as('a2');
select pg_temp.want((public.club_challenge(pg_temp.club('Nine Club')) ->> 'ok') = 'false' and (public.my_outfit() ->> 'toys') = 'false', 'switched off');
reset role;
update public.profiles set holding = pg_temp.monday() - 14 where id = pg_temp.id('a1');
select pg_temp.act_as('c1');
select pg_temp.want((select r -> 'toy' = 'null'::jsonb and r -> 'giant' = 'null'::jsonb from public.visit_pond('cc_a1') r) and (select (f -> 'toy') = 'null'::jsonb from jsonb_array_elements(public.my_friends() -> 'friends') f where f ->> 'username' = 'cc_a1'), 'friends see none either');
reset role;
update public.kill_switches set enabled = true where name = 'club_challenge';
delete from auth.users where id = pg_temp.id('a2');
select pg_temp.want((select count(*) = 0 from public.toys_won where user_id = pg_temp.id('a2')), 'an account''s animals go with it');
create or replace function public.challenge_from() returns date language sql immutable set search_path = '' as $$ select date '2026-12-28' $$;
alter table public.practice_sessions enable trigger user;
