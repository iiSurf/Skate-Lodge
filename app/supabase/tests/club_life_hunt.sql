-- 0089: hours that stay approved, reminders, the team, and a time given back. Run after toss_after_leaving.sql, on the same database. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000089' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Hunt Club' $$;
create function pg_temp.sale(n text) returns bigint language sql security definer as $$ select id from public.club_fundraisers where name = n $$;
create function pg_temp.today() returns date language sql security definer as $$ select public.la_today() $$;
create function pg_temp.year_start(d date) returns date language sql security definer as $$ select make_date(public.school_year(d), 7, 1) $$;
create function pg_temp.stamp() returns bigint language sql security definer as $$ select c.stamp from public.chats c where c.club_id = pg_temp.club() and c.main $$;
create function pg_temp.team(who text) returns boolean language sql security definer as $$ select m.on_team from public.club_members m where m.club_id = pg_temp.club() and m.user_id = pg_temp.id(who) $$;
create function pg_temp.main_chat() returns bigint language sql security definer as $$ select c.id from public.chats c where c.club_id = pg_temp.club() and c.main $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'hn.' || x || '@example.com' from unnest(array['a1','a2','a3','a4']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'hn_' || x, '18+', now() - interval '90 days' from unnest(array['a1','a2','a3','a4']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Hunt Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role, since, board, on_team) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days', x = 'a2', x in ('a2', 'a3') from unnest(array['a1','a2','a3','a4']) x;

-- 1. A fundraiser of a school year that's tidied away, and one of this week: the first leaves nothing waiting, the second keeps its place.
insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people, made_by) values
  (pg_temp.club(), 'Old Bake Sale', 'Union', pg_temp.year_start(pg_temp.today() - 60) - 10, '10:00', '12:00', 60, 2, pg_temp.id('a1')),
  (pg_temp.club(), 'New Bake Sale', 'Union', pg_temp.today() - 1, '10:00', '12:00', 60, 2, pg_temp.id('a1'));
insert into public.fundraiser_places (fundraiser_id, slot, user_id) values (pg_temp.sale('Old Bake Sale'), 0, pg_temp.id('a3')), (pg_temp.sale('New Bake Sale'), 0, pg_temp.id('a3'));
insert into public.club_hours (club_id, user_id, fundraiser_id, slot, what, day, asked, minutes, state, decided_by, decided_at)
  select f.club_id, pg_temp.id('a3'), f.id, 0, f.name, f.day, 60, 60, 'yes', pg_temp.id('a1'), now() from public.club_fundraisers f where f.club_id = pg_temp.club();
select public.tidy_club_life();
select pg_temp.want(not exists (select 1 from public.fundraiser_places p where p.fundraiser_id = pg_temp.sale('Old Bake Sale')), 'a tidied time leaves nothing to approve again');
select pg_temp.want(exists (select 1 from public.fundraiser_places p where p.fundraiser_id = pg_temp.sale('New Bake Sale')) and exists (select 1 from public.club_hours h where h.fundraiser_id = pg_temp.sale('New Bake Sale') and h.state = 'yes'), 'this year is kept');
select pg_temp.act_as('a1');
select pg_temp.want((public.my_hours(pg_temp.club()) ->> 'to_approve')::integer = 0, 'nothing waits for the board');

-- 2. Read, moved a week later, rung again: new again. A reminder that isn't to ring again keeps its mark.
select pg_temp.want((public.save_club_date(pg_temp.club(), null, 'bonding', 'Hunt Dinner', pg_temp.today() + 2, null, '18:30', null, null) ->> 'ok')::boolean, 'a date');
reset role;
insert into public.club_reminders (user_id, what, ref, lead, due_at, sent_at) select pg_temp.id('a3'), 'date', d.id, 'day', now() - interval '1 hour', now() - interval '1 hour' from public.club_dates d where d.title = 'Hunt Dinner';
insert into public.inbox_read (user_id, key) select r.user_id, 'remind:' || r.id from public.club_reminders r where r.user_id = pg_temp.id('a3');
insert into public.inbox_read (user_id, key) values (pg_temp.id('a3'), 'welcome-kept');
select pg_temp.act_as('a1');
select pg_temp.want((public.save_club_date(pg_temp.club(), (select (x ->> 'ref')::bigint from jsonb_array_elements(public.club_life(pg_temp.club()) -> 'coming') x where x ->> 'title' = 'Hunt Dinner'), 'bonding', 'Hunt Dinner', pg_temp.today() + 9, null, '18:30', null, null) ->> 'ok')::boolean, 'moved a week');
reset role;
select pg_temp.want((select r.sent_at is null from public.club_reminders r where r.user_id = pg_temp.id('a3')), 'it rings again');
select pg_temp.want((select array_agg(i.key) = array['welcome-kept'] from public.inbox_read i where i.user_id = pg_temp.id('a3')), 'and is new again, and nothing else is');

-- 3. A board member who blocked the president: taken off the team, never put on.
select pg_temp.act_as('a2');
select public.block_user('hn_a1');
select pg_temp.act_as('a1');
select public.set_team(pg_temp.club(), array['hn_a3']);
select pg_temp.want(not pg_temp.team('a2') and pg_temp.team('a3'), 'off the team across a block');
select public.set_team(pg_temp.club(), array['hn_a2', 'hn_a3']);
select pg_temp.want(not pg_temp.team('a2') and pg_temp.team('a3'), 'but not put on across one');

-- 4. Hours from a school year already tidied away are refused with a word about the day; the first day of the oldest kept, and today, are fine.
select pg_temp.act_as('a4');
select pg_temp.want(public.add_hours(pg_temp.club(), 'Food bank', pg_temp.year_start(pg_temp.today() - 60) - 1, 60) ->> 'why' = 'day', 'before the oldest year kept');
select pg_temp.want((public.add_hours(pg_temp.club(), 'Food bank', greatest(pg_temp.year_start(pg_temp.today() - 60), pg_temp.today() - 200), 60) ->> 'ok')::boolean and (public.add_hours(pg_temp.club(), 'Clean up', pg_temp.today(), 60) ->> 'ok')::boolean, 'in it');
select pg_temp.want(jsonb_array_length(public.my_hours(pg_temp.club()) -> 'list') = 2, 'and what was taken in is shown, the spring''s in July and August too');

-- 5. Someone with a time is removed: the chat with that fundraiser's card reads it again.
reset role;
insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people, made_by) values (pg_temp.club(), 'Car Wash', 'Lot', pg_temp.today() + 3, '10:00', '11:00', 60, 1, pg_temp.id('a1'));
select pg_temp.act_as('a1');
select pg_temp.want((public.post_fundraiser(pg_temp.sale('Car Wash'), pg_temp.main_chat(), '60000000-0000-4000-8000-000000000089', '1.1.' || repeat('A', 60)) ->> 'ok')::boolean, 'a card in the chat');
select pg_temp.act_as('a4');
select pg_temp.want((public.take_time(pg_temp.sale('Car Wash'), 0, 'Ari') ->> 'ok')::boolean, 'the only time taken');
select pg_temp.act_as('a1');
create temporary table was as select pg_temp.stamp() as n;
select public.remove_member(pg_temp.club(), 'hn_a4');
select pg_temp.want(pg_temp.stamp() > (select n from was) and (public.fundraiser(pg_temp.sale('Car Wash')) ->> 'open')::integer = 1, 'the card is read again, with room');
-- A whole club, or an account, with times still to come can go without trouble.
select pg_temp.act_as('a3');
select public.take_time(pg_temp.sale('Car Wash'), 0, 'Bo');
reset role;
delete from auth.users where id = pg_temp.id('a3');
select pg_temp.want(not exists (select 1 from public.fundraiser_places p where p.fundraiser_id = pg_temp.sale('Car Wash')), 'an account that is deleted gives its time back');
delete from public.clubs where name = 'Hunt Club';
select pg_temp.want(not exists (select 1 from public.club_fundraisers f where f.name = 'Car Wash'), 'the club is gone');

-- 7. The same thing saved twice, as when the answer to the first got lost: one of each. Something different is a second one.
create function pg_temp.lines() returns bigint language sql security definer as $$ select count(*) from public.homework h where h.coach = pg_temp.id('a1') $$;
insert into public.clubs (name, status, asked_by, checked_at) values ('Hunt Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['a1', 'a2', 'a4']) x;
select pg_temp.act_as('a1');
do $$
declare c bigint := pg_temp.club(); d date := pg_temp.today() + 12; x jsonb; y jsonb; o bigint;
begin
  x := public.save_club_date(c, null, 'bonding', 'Twice Dinner', d, null, '18:30', null, null);
  y := public.save_club_date(c, null, 'bonding', 'Twice Dinner', d, null, '18:30', null, null);
  perform pg_temp.want((x ->> 'ok')::boolean and x = y, 'the same date is the same one');
  perform pg_temp.want(public.save_club_date(c, null, 'bonding', 'Twice Dinner', d, null, '19:30', null, null) ->> 'id' <> x ->> 'id', 'another time is another date');
  x := public.save_fundraiser(c, null, 'Twice Sale', 'Union', null, d, '10:00', '12:00', 60, 2);
  y := public.save_fundraiser(c, null, 'Twice Sale', 'Union', null, d, '10:00', '12:00', 60, 2);
  perform pg_temp.want((x ->> 'ok')::boolean and x = y, 'the same fundraiser is the same one');
  perform pg_temp.want(public.save_fundraiser(c, null, 'Twice Sale', 'Union', null, d, '10:00', '12:00', 60, 3) ->> 'id' <> x ->> 'id', 'another size is another one');
  x := public.save_order(c, null, 'Twice Order', d::timestamptz, null);
  y := public.save_order(c, null, 'Twice Order', d::timestamptz, null);
  perform pg_temp.want((x ->> 'ok')::boolean and x = y, 'the same order is the same one');
  o := (x ->> 'id')::bigint;
  x := public.save_order_item(o, null, 'women', 'Crewneck', 4500, array['S', 'M']);
  y := public.save_order_item(o, null, 'women', 'Crewneck', 4500, array['S', 'M']);
  perform pg_temp.want((x ->> 'ok')::boolean and x = y, 'the same thing on it is the same one');
  perform pg_temp.want(public.save_order_item(o, null, 'men', 'Crewneck', 4500, array['S', 'M']) ->> 'id' <> x ->> 'id', 'the other page is another');
end $$;
reset role;
insert into public.coach_links (coach, student, club_id) values (pg_temp.id('a1'), pg_temp.id('a4'), pg_temp.club());
select pg_temp.act_as('a1');
do $$
declare wk date := date_trunc('week', pg_temp.today())::date;
begin
  if not (public.give_homework('hn_a4', 'pre-free-skate.waltz-jump', 3, 5, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: homework'; end if;
  perform pg_temp.want((public.give_homework('hn_a4', 'pre-free-skate.waltz-jump', 3, 5, null, wk) ->> 'ok')::boolean and pg_temp.lines() = 1, 'the same homework once');
  perform pg_temp.want((public.give_homework('hn_a4', 'pre-free-skate.waltz-jump', 4, 5, null, wk) ->> 'ok')::boolean and pg_temp.lines() = 2, 'another target is another line');
end $$;

-- 8. A board member's own fundraiser time isn't theirs to look at.
reset role;
insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people, made_by) values (pg_temp.club(), 'Own Sale', 'Union', pg_temp.today() - 1, '10:00', '12:00', 60, 2, pg_temp.id('a1'));
insert into public.fundraiser_places (fundraiser_id, slot, user_id) values (pg_temp.sale('Own Sale'), 0, pg_temp.id('a1'));
select pg_temp.act_as('a1');
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.hours_waiting(pg_temp.club()) -> 'fundraisers') f where f ->> 'name' = 'Own Sale'), 'your own time isn''t yours to look at');
reset role;
insert into public.fundraiser_places (fundraiser_id, slot, user_id) values (pg_temp.sale('Own Sale'), 1, pg_temp.id('a2'));
select pg_temp.act_as('a1');
select pg_temp.want((select (f ->> 'n')::integer = 1 from jsonb_array_elements(public.hours_waiting(pg_temp.club()) -> 'fundraisers') f where f ->> 'name' = 'Own Sale'), 'someone else''s is');
