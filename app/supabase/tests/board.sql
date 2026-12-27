-- 0091: the executive board's page, its cards, and a new board in one save. Run after take_off_order.sql, on the same database. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000091' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Board Club' $$;
create function pg_temp.said() returns text language sql security definer as $$ select string_agg(h.action, ' | ' order by h.at, h.id) from public.club_history h where h.club_id = pg_temp.club() $$;
create function pg_temp.member(who text) returns public.club_members language sql security definer as $$ select m from public.club_members m where m.club_id = pg_temp.club() and m.user_id = pg_temp.id(who) $$;
create function pg_temp.seen(who text) returns jsonb language sql as $$ select x from jsonb_array_elements(public.club_board(pg_temp.club()) -> 'people') x where x ->> 'username' = 'bo_' || who $$;
create function pg_temp.cards() returns bigint language sql security definer as $$ select count(*) from public.club_board_cards $$;
create function pg_temp.yr() returns integer language sql security definer as $$ select public.school_year(public.la_today()) $$;
create function pg_temp.bosses() returns text language sql security definer as $$ select string_agg(p.username, ',') from public.club_members m join public.profiles p on p.id = m.user_id where m.club_id = pg_temp.club() and m.role = 'admin' $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'bo.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','a7']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'bo_' || x, case x when 'a6' then '13-17' else '18+' end, now() - interval '90 days' from unnest(array['a1','a2','a3','a4','a5','a6','a7']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Board Club', 'approved', pg_temp.id('a1'), now());
-- a1 the president; a7 isn't in the club.
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['a1','a2','a3','a4','a5','a6']) x;

-- The year a title is for.
select pg_temp.want((pg_temp.member('a1')).seat_year = pg_temp.yr() and (pg_temp.member('a2')).seat_year is null, 'the president has a year, a member none');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a2', 'Treasurer', false)) and pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a2', true, false, false)), 'a2 is the treasurer');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a3', 'Costume Helper', false)), 'a3 has a title and no job');
select pg_temp.want((pg_temp.member('a2')).seat_year = pg_temp.yr(), 'a title given now is for this year');

-- Who is on the page: the president and the board, not every title. Anyone in the club may look; nobody outside.
select pg_temp.want(jsonb_array_length(public.club_board(pg_temp.club()) -> 'people') = 2 and public.club_board(pg_temp.club()) -> 'people' -> 0 ->> 'username' = 'bo_a1', 'two on it, the president first');
select pg_temp.act_as('a6');
select pg_temp.want(pg_temp.seen('a2') ->> 'title' = 'Treasurer' and not (pg_temp.seen('a2') ? 'can_lock') and not (pg_temp.seen('a2') ? 'ask'), 'a member sees the title and who runs orders, no more');
select pg_temp.act_as('a7');
select pg_temp.want(not pg_temp.ok(public.club_board(pg_temp.club())), 'not from outside');
-- My own place, for the bar on Home.
select pg_temp.act_as('a2');
select pg_temp.want(public.club_life(pg_temp.club()) -> 'seat' ->> 'title' = 'Treasurer' and (public.club_life(pg_temp.club()) -> 'seat' ->> 'year')::integer = pg_temp.yr(), 'my own title and its year');
select pg_temp.act_as('a3');
select pg_temp.want(public.club_life(pg_temp.club()) -> 'seat' = 'null'::jsonb, 'a title alone is not the board');

-- A card: only by its own person, only on the board, 120 letters, clean words.
select pg_temp.want(not pg_temp.ok(public.set_board_card(pg_temp.club(), 'junior', 'fact', 'Hello')), 'not off the board');
select pg_temp.act_as('a2');
select pg_temp.want((pg_temp.seen('a2') ->> 'ask')::boolean, 'asked for a card');
select pg_temp.want(public.set_board_card(pg_temp.club(), 'fifth', null, null) ->> 'why' = 'pick' and public.set_board_card(pg_temp.club(), 'junior', 'poem', 'Hi') ->> 'why' = 'pick' and public.set_board_card(pg_temp.club(), 'junior', null, 'Hi') ->> 'why' = 'pick', 'only the choices there are');
select pg_temp.want(public.set_board_card(pg_temp.club(), 'junior', 'fact', repeat('a ', 61)) ->> 'why' = 'long', 'not over 120');
select pg_temp.want(public.set_board_card(pg_temp.club(), 'junior', 'fact', 'fuck this') ->> 'why' = 'word', 'no unkind words');
select pg_temp.want(pg_temp.ok(public.set_board_card(pg_temp.club(), 'junior', 'fact', '  Owns eleven pairs of gloves.  ')) and pg_temp.seen('a2') ->> 'words' = 'Owns eleven pairs of gloves.' and not (pg_temp.seen('a2') ->> 'ask')::boolean, 'a card, and not asked again');
select pg_temp.want(pg_temp.ok(public.set_board_card(pg_temp.club(), null, null, null)) and pg_temp.seen('a2') ->> 'words' is null and not (pg_temp.seen('a2') ->> 'ask')::boolean, 'all of it can be left out');
select pg_temp.want(pg_temp.ok(public.set_board_card(pg_temp.club(), 'junior', 'memory', 'The bus sing along.')), 'and written again');
-- Cleared by the president only, reported by a clubmate, and never seen across a block.
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(public.clear_board_card(pg_temp.club(), 'bo_a2')), 'a member cannot clear one');
select pg_temp.want(pg_temp.ok(public.report_board_card(pg_temp.club(), 'bo_a2')) and not pg_temp.ok(public.report_board_card(pg_temp.club(), 'bo_a3')), 'reported; and only a card there is');
select public.block_user('bo_a2');
select pg_temp.want(pg_temp.seen('a2') is null, 'blocked: not on the page');
select public.unblock_user('bo_a2');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.clear_board_card(pg_temp.club(), 'bo_a2')) and pg_temp.seen('a2') ->> 'words' is null and pg_temp.seen('a2') ->> 'year' = 'junior' and pg_temp.said() like '%cleared the board card of bo_a2%', 'cleared, and written down');

-- Off the board: the card goes.
select pg_temp.want(pg_temp.ok(public.set_board_card(pg_temp.club(), 'phd', 'fact', 'I name my skates.')) and pg_temp.cards() = 2, 'two cards');
select pg_temp.want(pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a2', false, false, false)), 'a2 off the board');
select pg_temp.want(pg_temp.cards() = 1, 'their card went');
select pg_temp.want(pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a2', true, true, false)), 'back on');

-- A new board: the president only, everyone checked first, all or nothing.
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a2","president":true}]')), 'not by the board');
select pg_temp.act_as('a1');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr() + 2, '[{"username":"bo_a4","title":"Treasurer"}]') ->> 'why' = 'year' and public.start_board(pg_temp.club(), pg_temp.yr(), '[]') ->> 'why' = 'list' and public.start_board(pg_temp.club(), pg_temp.yr(), null) ->> 'why' = 'list'
  and public.start_board(pg_temp.club(), pg_temp.yr(), '{"a":1}') ->> 'why' = 'list' and public.start_board(pg_temp.club(), pg_temp.yr(), '[1, null, "x"]') ->> 'why' = 'who', 'nothing odd');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4","title":"Treasurer"},{"username":"bo_a7","title":"Activities Chair"}]') ->> 'username' = 'bo_a7' and (pg_temp.member('a4')).title is null, 'someone outside: nothing changes at all');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4","title":"Treasurer"},{"username":"bo_a4","title":"Activities Chair"}]') ->> 'why' = 'who', 'nobody twice');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4","president":true},{"username":"bo_a5","president":true}]') ->> 'why' = 'list', 'one president');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4","title":"President"}]') ->> 'why' = 'kept' and public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4","title":"X"}]') ->> 'why' = 'title' and public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4"}]') ->> 'why' = 'title', 'titles as always');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a1","title":"Treasurer"}]') ->> 'why' = 'list', 'the president cannot take a title and leave nobody in charge');
select pg_temp.want(pg_temp.bosses() = 'bo_a1' and (pg_temp.member('a2')).title = 'Treasurer', 'still the old board');

-- The real one: a4 becomes the president, a1 stays as a vice president, a5 joins, a2 is off, a3 keeps their own title.
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a4","president":true},{"username":"bo_a1","title":"VP of Operations"},{"username":"bo_a5","title":"Co-Fundraiser","purchaser":true}]')), 'a new board');
select pg_temp.want(pg_temp.bosses() = 'bo_a4', 'one president, the new one');
select pg_temp.want((pg_temp.member('a1')).title = 'VP of Operations' and (pg_temp.member('a1')).board and not (pg_temp.member('a1')).purchaser, 'a1 stays, as a vice president');
select pg_temp.want((pg_temp.member('a5')).board and (pg_temp.member('a5')).purchaser and (pg_temp.member('a5')).seat_year = pg_temp.yr(), 'a5 has both jobs');
select pg_temp.want((pg_temp.member('a2')).title is null and not (pg_temp.member('a2')).board and not (pg_temp.member('a2')).purchaser and (pg_temp.member('a2')).seat_year is null, 'a2 has nothing left');
select pg_temp.want((pg_temp.member('a3')).title = 'Costume Helper', 'a title off the board stays');
select pg_temp.want(pg_temp.cards() = 1, 'a1 keeps their card across it');
select pg_temp.want(pg_temp.said() like '%started the board for %' and pg_temp.said() like '%made bo_a4 the president%' and pg_temp.said() like '%took bo_a2 off the executive board%' and pg_temp.said() like '%gave bo_a5 the title Co-Fundraiser%', 'written in the history');
select pg_temp.want(not pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"}]')), 'a1 is not in charge any more');
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"}]')) and pg_temp.bosses() = 'bo_a4' and not (pg_temp.member('a5')).purchaser, 'with nobody marked, the president stays');
select pg_temp.want(pg_temp.cards() = 0, 'and a card goes with its seat');

-- The sweep, 2026-12-26. Someone new on the board can make locked channels; someone who stays keeps what the president chose.
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations"}]')) and (pg_temp.member('a2')).can_lock, 'a2 is new: locked channels');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a2', 'VP of Operations', false)) and pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations"}]')) and not (pg_temp.member('a2')).can_lock, 'switched off, and still off after the next save');
-- A block with the president: they keep the place they have, get no new one, and lose it like anyone else.
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a2', 'VP of Operations', true)), 'on again');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.set_board_card(pg_temp.club(), 'senior', 'fact', 'I collect pins.')), 'a card first');
select public.block_user('bo_a4');
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.seen('a2') ->> 'words' = 'I collect pins.' and pg_temp.ok(public.report_board_card(pg_temp.club(), 'bo_a2')), 'the president sees it across the block, so they can report it');
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations"}]')), 'the new board isn''t held up by a block');
select pg_temp.want(public.set_title(pg_temp.club(), 'bo_a2', 'Activities Chair', true) ->> 'why' = 'take' and (pg_temp.member('a2')).title = 'VP of Operations', 'no new title across a block');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"Activities Chair"}]') ->> 'why' = 'who' and public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations","purchaser":true}]') ->> 'why' = 'who'
  and public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","president":true}]') ->> 'why' = 'who' and pg_temp.bosses() = 'bo_a4', 'across a block a new board gives nothing new: no other title, no orders, not the club');
select pg_temp.want(public.set_jobs(pg_temp.club(), 'bo_a2', true, true, false) ->> 'why' = 'take', 'nor a job, and it says why');
select pg_temp.want(pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a2', false, false, false)), 'the board job goes');
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.club_roster(pg_temp.club()) -> 'members') x where x ->> 'username' = 'bo_a2'), 'the president still sees who has a title');
select pg_temp.want((select (c ->> 'people')::integer from jsonb_array_elements(public.my_chats() -> 'clubs') c where (c ->> 'id')::bigint = pg_temp.club()) = jsonb_array_length(public.club_people(pg_temp.club()) -> 'people'), 'and the number in Messages is that list');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a2', null, false)) and (pg_temp.member('a2')).title is null and not (pg_temp.member('a2')).can_lock, 'and can take it away, with the locked channels');
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.club_roster(pg_temp.club()) -> 'members') x where x ->> 'username' = 'bo_a2'), 'then they are off the list, as with anyone');
select pg_temp.want(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations"}]') ->> 'why' = 'who', 'and are given no place');
select pg_temp.act_as('a2');
select public.unblock_user('bo_a4');
-- Off the board, but with one of its titles and the orders still: a new board without them takes both. A title of their own stays.
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a2', 'Co-Fundraiser', true)) and pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a2', false, true, false)) and pg_temp.ok(public.start_board(pg_temp.club(), pg_temp.yr(), '[{"username":"bo_a5","title":"Treasurer"}]'))
  and (pg_temp.member('a2')).title is null and not (pg_temp.member('a2')).purchaser and not (pg_temp.member('a2')).can_lock and (pg_temp.member('a3')).title = 'Costume Helper' and pg_temp.said() like '%took away the title of bo_a2%', 'a leftover place ends with the board');
-- How many are on the board, as the member can see them: a number one too high would tell them of a block.
select pg_temp.act_as('a5');
select public.block_user('bo_a6');
select pg_temp.act_as('a6');
select pg_temp.want((public.club_life(pg_temp.club()) ->> 'on_board')::integer = jsonb_array_length(public.club_board(pg_temp.club()) -> 'people'), 'the count is the list');
select pg_temp.act_as('a5');
select public.unblock_user('bo_a6');
-- The spring: next year's board started, saved again with two people swapped, and a place filled later are all next year's.
reset role;
begin;
create or replace function public.la_today() returns date language sql stable set search_path = '' as $$ select make_date(2028, 4, 10) $$;
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), 2028, '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations"}]')), 'next year''s, in April');
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), 2028, '[{"username":"bo_a2","title":"Treasurer"},{"username":"bo_a5","title":"VP of Operations"}]')) and (pg_temp.member('a2')).seat_year = 2028 and (pg_temp.member('a5')).seat_year = 2028, 'swapped: still next year');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.club(), 'bo_a1', 'Activities Chair', true)) and pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a1', true, false, false)) and (pg_temp.member('a1')).seat_year = 2028, 'a place filled later is on the same board');
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), 2027, '[{"username":"bo_a5","title":"Treasurer"},{"username":"bo_a2","title":"VP of Operations"}]')) and (pg_temp.member('a2')).seat_year = 2027 and (pg_temp.member('a4')).seat_year = 2027, 'and back to this year''s');
-- Two on the board in spring: handing the club over keeps next year.
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), 2028, '[{"username":"bo_a5","title":"Treasurer"}]')) and pg_temp.ok(public.hand_over_club(pg_temp.club(), 'bo_a5')) and pg_temp.bosses() = 'bo_a5' and (pg_temp.member('a5')).seat_year = 2028, 'the club handed over keeps the year');
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.ok(public.start_board(pg_temp.club(), 2028, '[{"username":"bo_a5","president":true}]')) and pg_temp.ok(public.hand_over_club(pg_temp.club(), 'bo_a1')) and pg_temp.bosses() = 'bo_a1' and (pg_temp.member('a1')).seat_year = 2028, 'also when nobody else is on it yet, to someone who wasn''t');
rollback;
-- A title from before, given the board's job later: the year is the one they joined in.
reset role;
update public.club_members m set seat_year = 2024 where m.club_id = pg_temp.club() and m.user_id = pg_temp.id('a3');
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.set_jobs(pg_temp.club(), 'bo_a3', true, false, false)) and (pg_temp.member('a3')).seat_year = pg_temp.yr(), 'on the board from now');

-- Nobody reads the tables themselves, and nothing works signed out.
do $$ begin perform 1 from public.club_board_cards; raise exception 'TEST FAILED: the cards can be read'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.on_seat(); raise exception 'TEST FAILED: a trigger can be called'; exception when insufficient_privilege then null; end $$;
reset role;
set role anon;
do $$ begin perform public.club_board(1); raise exception 'TEST FAILED: signed out'; exception when insufficient_privilege then null; end $$;
reset role;
delete from public.clubs where name = 'Board Club';
select pg_temp.want(not exists (select 1 from public.club_board_cards), 'the cards go with the club');
delete from auth.users where email like 'bo.%@example.com';
select 'board: all passed' as result;
