-- 0090: the order of someone who has left can be taken off, and an animal is only for who was there when it was won.
-- Run after club_life_hunt.sql, on the same database. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000090' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select (r ->> 'ok')::boolean $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Order Club' $$;
create function pg_temp.o() returns bigint language sql security definer as $$ select id from public.club_orders where name = 'Team Jackets' $$;
create function pg_temp.person(who text) returns jsonb language sql as $$ select x from jsonb_array_elements(public.order_list(pg_temp.o()) -> 'people') x where x ->> 'username' = 'to_' || who $$;
create function pg_temp.said() returns text language sql security definer as $$ select string_agg(h.action, ' | ') from public.club_history h where h.club_id = pg_temp.club() $$;
create function pg_temp.has_toy(who text) returns boolean language sql security definer as $$ select exists (select 1 from public.toys_won t where t.user_id = pg_temp.id(who)) $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
alter table public.practice_sessions disable trigger user;
insert into auth.users (id, email) select pg_temp.id(x), 'to.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'to_' || x, '18+', now() - interval '90 days' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Order Club', 'approved', pg_temp.id('a1'), now());
-- a1 the president, a2 runs orders, a3 on the board only, the rest members.
insert into public.club_members (club_id, user_id, role, since, purchaser, board) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days', x = 'a2', x = 'a3' from unnest(array['a1','a2','a3','a4','a5','a6']) x;

-- Closed, two people left, and given more time.
insert into public.club_orders (club_id, name, closes_at, opened_at, made_by) values (pg_temp.club(), 'Team Jackets', now() - interval '1 day', now() - interval '9 days', pg_temp.id('a2'));
insert into public.order_items (order_id, side, name, cents, sizes) values (pg_temp.o(), 'women', 'Jacket', 5000, array['S', 'M']);
insert into public.orders_sent (order_id, user_id) select pg_temp.o(), pg_temp.id(x) from unnest(array['a4','a5','a6']) x;
insert into public.order_choices (order_id, user_id, item_id, size) select pg_temp.o(), pg_temp.id(x), i.id, 'M' from unnest(array['a4','a5','a6']) x, public.order_items i where i.order_id = pg_temp.o();
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.set_paid(pg_temp.o(), 'to_a5', true, 5000)), 'a5 has paid');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.remove_member(pg_temp.club(), 'to_a4')), 'a4 is removed');
select pg_temp.act_as('a5');
select public.leave_club(pg_temp.club());
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.move_order(pg_temp.o(), now() + interval '3 days')), 'given more time');
select pg_temp.want((pg_temp.person('a4') ->> 'left')::boolean and (pg_temp.person('a5') ->> 'left')::boolean and not (pg_temp.person('a6') ->> 'left')::boolean, 'the list says who has left');

-- Not by a member, the board without the job, or the one who left; and never a member's own order.
select pg_temp.act_as('a6');
select pg_temp.want(not pg_temp.ok(public.take_off_order(pg_temp.o(), 'to_a4')), 'not by a member');
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(public.take_off_order(pg_temp.o(), 'to_a4')), 'not by the board without the job');
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.take_off_order(pg_temp.o(), 'to_a4')), 'not from outside the club');
select pg_temp.act_as('a2');
select pg_temp.want(public.take_off_order(pg_temp.o(), 'to_a6') ->> 'why' = 'gone' and public.take_off_order(pg_temp.o(), 'to_nobody') ->> 'why' = 'gone' and public.take_off_order(pg_temp.o(), null) ->> 'why' = 'gone', 'never a member''s order');

-- Off: the sizes go, a payment stays to be given back, and the club's history says it.
select pg_temp.want(pg_temp.ok(public.take_off_order(pg_temp.o(), 'to_a4')) and pg_temp.person('a4') is null, 'a4''s order is off');
select pg_temp.want(public.take_off_order(pg_temp.o(), 'to_a4') ->> 'why' = 'gone', 'once');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.take_off_order(pg_temp.o(), 'to_a5')), 'the president can too');
select pg_temp.want((pg_temp.person('a5') ->> 'total')::integer = 0 and (pg_temp.person('a5') ->> 'paid')::integer = 5000, 'what a5 paid still shows');
select pg_temp.want(public.club_order(pg_temp.o()) -> 'counts' = (select jsonb_build_object(i.id, jsonb_build_object('M', 1)) from (select (x ->> 'id') as id from jsonb_array_elements(public.club_order(pg_temp.o()) -> 'items') x) i), 'one jacket is left to buy');
select pg_temp.want(pg_temp.said() like '%took to_a4, who has left, off the order Team Jackets%', 'the history says it');

-- The club challenge (the owner, 2026-12-26): "if a member leaves a club before an animal was earned, then no animal should be rewarded".
reset role;
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club(), pg_temp.id(x), 'skater', now() - interval '80 days' from unnest(array['a4','a5']) x;
create or replace function public.challenge_from() returns date language sql stable set search_path = '' as $$ select date_trunc('week', public.la_today())::date - 28 $$;
insert into public.practice_sessions (id, user_id, date, minutes, saved_at, first_synced_at) select 'to-' || x, pg_temp.id(x), public.la_today(), 60, now(), now() from unnest(array['a1','a2','a3','a4','a5','a6']) x;
-- The goal is still far away when a4 leaves.
insert into public.club_weeks (club_id, week, usual, goal, skaters, points, worked_at) values (pg_temp.club(), date_trunc('week', public.la_today())::date - 7, 60, 13200, 0, 0, now()), (pg_temp.club(), date_trunc('week', public.la_today())::date, 60, 13200, 0, 0, now());
select public.work_club_weeks(pg_temp.club());
select pg_temp.want(not pg_temp.has_toy('a4') and not pg_temp.has_toy('a5'), 'nothing won yet');
select pg_temp.act_as('a4');
select public.leave_club(pg_temp.club());
reset role;
update public.club_weeks set usual = 3, goal = 660 where club_id = pg_temp.club() and week = date_trunc('week', public.la_today())::date;
select public.work_club_weeks(pg_temp.club());
select pg_temp.want(pg_temp.has_toy('a5') and pg_temp.has_toy('a6') and not pg_temp.has_toy('a4'), 'left before the win: no animal');
select pg_temp.act_as('a5');
select public.leave_club(pg_temp.club());
select pg_temp.want(pg_temp.has_toy('a5'), 'left after the win: the animal stays theirs');
reset role;
select public.work_club_weeks(pg_temp.club());
select pg_temp.want(not pg_temp.has_toy('a4'), 'and none later');

alter table public.practice_sessions enable trigger user;
delete from public.clubs where name = 'Order Club';
delete from auth.users where email like 'to.%@example.com';
select 'take_off_order: all passed' as result;
