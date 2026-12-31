-- Club life: the calendar, reminders, fundraisers, hours and team orders (0060). Made-up people only.
\set ON_ERROR_STOP 1

-- What the club's history holds, newest first.
create function pg_temp.hist(p_club bigint) returns jsonb language sql security definer as $$ select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc, h.id desc), '[]'::jsonb) from public.club_history h where h.club_id = p_club $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000060' || who)::uuid $$;
create function pg_temp.act_as(who text, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', '00000000-0000-0000-0000-0000000060' || who, 'role', 'authenticated', 'aal', aal)::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.no(r jsonb, w text) returns boolean language sql as $$ select not (r ->> 'ok')::boolean and r ->> 'why' = w $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
create function pg_temp.year_of(d date) returns integer language sql as $$ select extract(year from d)::integer - (extract(month from d) < 7)::integer $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs the club, Bea and Bo are the board, Pam buys, Ada and Ari are adults, Teo is under 18, Zed is in another club.
update public.kill_switches set enabled = true where name in ('push', 'messages', 'signups');
insert into auth.users (id, email) select pg_temp.id(x), 'cl.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','b1','c1']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, b from (values ('a1','pia_cl','18+'),('a2','bea_cl','18+'),('a3','bo_cl','18+'),('a4','pam_cl','18+'),('a5','ada_cl','18+'),('a6','ari_cl','18+'),('b1','teo_cl','13-17'),('c1','zed_cl','18+')) v(x, n, b);
create temp table t (club bigint, other bigint, d bigint, f bigint, past bigint, o bigint, i1 bigint, i2 bigint, chat bigint, sent bigint, zchat bigint);
grant all on t to public;
insert into public.clubs (name, status, asked_by) values ('Life Club', 'approved', pg_temp.id('a1')), ('Zed Club', 'approved', pg_temp.id('c1'));
insert into t (club, other) select (select id from public.clubs where name = 'Life Club'), (select id from public.clubs where name = 'Zed Club');
insert into public.club_members (club_id, user_id, role) select t.club, pg_temp.id(x), r from t, (values ('a1','admin'),('a2','skater'),('a3','skater'),('a4','skater'),('a5','skater'),('a6','skater'),('b1','skater')) v(x, r);
insert into public.club_members (club_id, user_id, role) select t.other, pg_temp.id('c1'), 'admin' from t;
update t set chat = (select id from public.chats where club_id = t.club and main), zchat = (select id from public.chats where club_id = t.other and main);

-- ---------- the ticks ----------
select pg_temp.act_as(null);
do $$ begin perform public.club_life(1); raise exception 'TEST FAILED: a stranger opens it'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a1', 'aal1');
do $$ begin perform public.club_life((select club from t)); raise exception 'TEST FAILED: without two-step sign-in'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a5');
do $$ begin perform count(*) from public.club_orders; raise exception 'TEST FAILED: a table is readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.push_due_reminders(); raise exception 'TEST FAILED: a skater claims alerts'; exception when insufficient_privilege then null; end $$;
select pg_temp.want(not pg_temp.ok(public.set_jobs((select club from t), 'ada_cl', true, true, true)), 'nobody ticks themselves');
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.club_life((select club from t))) and not pg_temp.ok(public.set_jobs((select club from t), 'zed_cl', true, true, true)), 'another club''s president is nobody here');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.set_jobs(t.club, 'bea_cl', true, false, true)) and pg_temp.ok(public.set_jobs(t.club, 'bo_cl', true, false, false)) and pg_temp.ok(public.set_jobs(t.club, 'pam_cl', false, true, false)), 'the president ticks') from t;
select pg_temp.want(pg_temp.ok(public.set_jobs(t.club, 'pia_cl', true, true, true)), 'the president may be on the team') from t;
select pg_temp.want(not pg_temp.ok(public.set_jobs(t.club, 'zed_cl', true, true, true)), 'only members') from t;
select pg_temp.want(pg_temp.ok(public.set_team(t.club, array['pia_cl','bea_cl','ada_cl','teo_cl','zed_cl'])), 'the team') from t;
select pg_temp.want((select count(*) = 4 from jsonb_array_elements(public.club_roster(t.club) -> 'members') m where (m ->> 'on_team')::boolean), 'the president sees the ticks') from t;
select pg_temp.want((public.club_life(t.club) ->> 'president')::boolean and (public.club_life(t.club) ->> 'purchaser')::boolean, 'the president can do it all') from t;
select pg_temp.act_as('a2');
select pg_temp.want(r ->> 'board' = 'true' and r ->> 'purchaser' = 'false' and r ->> 'on_team' = 'true', 'Bea is on the board') from (select public.club_life(club) r from t) x;
select pg_temp.want(not (public.club_roster(t.club) -> 'members' -> 0 ? 'board'), 'members don''t see ticks') from t;

-- ---------- the calendar ----------
select pg_temp.want(not pg_temp.ok(public.save_club_date(t.club, null, 'bonding', 'Dinner', pg_temp.today() + 20, null, '18:30', null, null)), 'the board can''t add a date') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.save_club_date(t.club, null, 'party', 'Dinner', pg_temp.today() + 20, null, null, null, null), 'kind') and pg_temp.no(public.save_club_date(t.club, null, 'other', ' ', pg_temp.today(), null, null, null, null), 'words')
  and pg_temp.no(public.save_club_date(t.club, null, 'other', 'Dinner', pg_temp.today(), pg_temp.today() - 1, null, null, null), 'day'), 'a date is checked') from t;
update t set d = (public.save_club_date(t.club, null, 'competition', 'Autumn Classic', pg_temp.today() + 20, pg_temp.today() + 21, null, 'The rink', e'Bring skates.\n\nAnd a coat.') ->> 'id')::bigint;
select pg_temp.want(r ->> 'details' = e'Bring skates.\n\nAnd a coat.' and (r ->> 'can_edit')::boolean, 'lines stay') from (select public.club_date(d) r from t) x;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.club_date(t.d)) and not pg_temp.ok(public.club_calendar(t.club, pg_temp.today(), pg_temp.today() + 30)) and not pg_temp.ok(public.set_reminder('date', t.d, 'day', true)) and not pg_temp.ok(public.remove_club_date(t.d))
  and not pg_temp.ok(public.save_club_date(t.other, t.d, 'other', 'Mine', pg_temp.today(), null, null, null, null)), 'another club sees and changes nothing') from t;
select pg_temp.act_as('b1');
select pg_temp.want(jsonb_array_length(public.club_calendar(t.club, pg_temp.today(), pg_temp.today() + 30) -> 'days') = 1 and not pg_temp.ok(public.club_calendar(t.club, pg_temp.today(), pg_temp.today() + 300)), 'every member sees it, two months at most') from t;
select pg_temp.want(not pg_temp.ok(public.remove_club_date(t.d)), 'and can''t remove a date') from t;

-- ---------- reminders ----------
select pg_temp.want(pg_temp.ok(public.set_reminder('date', t.d, 'week', true)) and pg_temp.ok(public.set_reminder('date', t.d, 'own', true, now() + interval '2 days')) and pg_temp.no(public.set_reminder('date', t.d, 'own', true, now() - interval '1 minute'), 'past'), 'reminders') from t;
select pg_temp.act_as('a5');
select pg_temp.want(public.club_date(t.d) -> 'remind' = '{}'::jsonb, 'nobody else sees them') from t;
select pg_temp.want(pg_temp.ok(public.set_reminder('date', t.d, 'day', true)), 'Ada too') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.save_club_date(t.club, t.d, 'competition', 'Autumn Classic', pg_temp.today() + 30, pg_temp.today() + 31, null, null, null)), 'the date moves') from t;
reset role;
select pg_temp.want((select due_at = public.la_at(pg_temp.today() + 23, '07:00') from public.club_reminders where lead = 'week') and (select due_at between now() + interval '11 days 22 hours' and now() + interval '12 days 2 hours' from public.club_reminders where lead = 'own'), 'and its reminders with it');
insert into public.push_phones (user_id, endpoint, p256dh, auth) select pg_temp.id('b1'), 'https://web.push.apple.com/cl-teo', 'B' || repeat('A', 86), repeat('A', 22);
select pg_temp.want(public.push_due_reminders() = '[]'::jsonb, 'nothing is due');
update public.club_reminders set due_at = now() - interval '1 hour' where lead = 'week';
update public.kill_switches set enabled = false where name = 'club_life';
select pg_temp.want(public.push_due_reminders() = '[]'::jsonb and (select sent_at is null from public.club_reminders where lead = 'week'), 'switched off, they wait');
update public.kill_switches set enabled = true where name = 'club_life';
select pg_temp.want(public.push_due_reminders() = jsonb_build_array(jsonb_build_object('endpoint', 'https://web.push.apple.com/cl-teo', 'p256dh', 'B' || repeat('A', 86), 'auth', repeat('A', 22))), 'due once, with no words in it');
select pg_temp.want(public.push_due_reminders() = '[]'::jsonb, 'and never twice');
select pg_temp.act_as('b1');
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') i where i ->> 'kind' = 'remind' and i ->> 'title' = 'Autumn Classic'), 'it is in the inbox');

-- ---------- fundraisers ----------
select pg_temp.want(not pg_temp.ok(public.save_fundraiser(t.club, null, 'Bake sale', 'Student union', null, pg_temp.today() + 3, '10:00', '14:00', 60, 2)), 'a member can''t make one') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.no(public.save_fundraiser(t.club, null, 'Bake sale', 'Student union', null, pg_temp.today() + 3, '10:00', '14:30', 60, 2), 'times') and pg_temp.no(public.save_fundraiser(t.club, null, 'Bake sale', 'Student union', null, pg_temp.today() - 1, '10:00', '14:00', 60, 2), 'day'), 'times fit') from t;
update t set f = (public.save_fundraiser(t.club, null, 'Bake sale', 'Student union', 'Bring something baked.', pg_temp.today() + 3, '10:00', '14:00', 60, 2) ->> 'id')::bigint;
select pg_temp.want(r ->> 'open' = '8' and jsonb_array_length(r -> 'slots') = 4, 'four times, eight places') from (select public.fundraiser(f) r from t) x;
select pg_temp.want(pg_temp.ok(public.post_fundraiser(t.f, t.chat, '60000000-0000-4000-8000-000000000001', '1.1.' || repeat('A', 60))), 'posted in a channel') from t;
select pg_temp.want(not pg_temp.ok(public.post_fundraiser(t.f, t.zchat, '60000000-0000-4000-8000-000000000002', '1.1.' || repeat('A', 60))), 'never in another club''s') from t;
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.post_fundraiser(t.f, t.chat, '60000000-0000-4000-8000-000000000003', '1.1.' || repeat('A', 60))), 'nor by a member') from t;
select pg_temp.want(pg_temp.ok(public.take_time(t.f, 0, 'Ada')) and pg_temp.no(public.take_time(t.f, 1, 'see https://x.example'), 'name') and not pg_temp.ok(public.take_time(t.f, 9, 'Ada')) and not pg_temp.ok(public.take_time(t.f, -1, 'Ada')), 'Ada takes a time') from t;
select pg_temp.want((select (m -> 'card') @> '{"open": 7, "total": 8, "name": "Bake sale"}' from jsonb_array_elements(public.read_chat(t.chat) -> 'messages') m where m ->> 'id' = '60000000-0000-4000-8000-000000000001'), 'the card counts') from t;
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.ok(public.take_time(t.f, 0, 'Teo Realname')), 'Teo too') from t;
select pg_temp.want(public.fundraiser(t.f) #>> '{slots,0,who,1,name}' = 'teo_cl', 'under 18, a username and never a typed name') from t;
reset role;
select pg_temp.want((select shown is null from public.fundraiser_places where user_id = pg_temp.id('b1')), 'and it isn''t kept either');
select pg_temp.act_as('a6');
select pg_temp.want(pg_temp.no(public.take_time(t.f, 0, 'Ari'), 'full') and not pg_temp.ok(public.free_time(t.f, 0, 'ada_cl')), 'full is full, and a place is its owner''s') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.take_time(t.f, 1, 'Zed')) and not pg_temp.ok(public.fundraiser(t.f)), 'not for another club') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.no(public.save_fundraiser(t.club, t.f, 'Bake sale', 'Student union', null, pg_temp.today() + 4, '10:00', '14:00', 60, 2), 'taken') and pg_temp.no(public.save_fundraiser(t.club, t.f, 'Bake sale', 'Student union', null, pg_temp.today() + 3, '10:00', '14:00', 60, 1), 'taken')
  and pg_temp.ok(public.save_fundraiser(t.club, t.f, 'Big bake sale', 'Student union', null, pg_temp.today() + 3, '10:00', '14:00', 60, 3)), 'times stay once taken') from t;
select pg_temp.want(pg_temp.ok(public.free_time(t.f, 0, 'teo_cl')), 'the board clears a place') from t;
reset role;
insert into public.blocks (user_id, blocked) values (pg_temp.id('a6'), pg_temp.id('a5'));
select pg_temp.act_as('a6');
select pg_temp.want(public.fundraiser(t.f) #>> '{slots,0,taken}' = '1' and public.fundraiser(t.f) #> '{slots,0,who}' = '[]'::jsonb, 'a block hides the name, not the place') from t;
reset role;
delete from public.blocks;

-- ---------- hours ----------
update t set past = null;
with n as (insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people) select club, 'Car wash', 'The lot', pg_temp.today() - 1, '10:00', '12:00', 60, 5 from t returning id) update t set past = (select id from n);
insert into public.fundraiser_places (fundraiser_id, slot, user_id, shown) select t.past, 0, pg_temp.id(x), 'N' || x from t, unnest(array['a1', 'a2', 'a5', 'b1']) x;
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.set_quarter(t.club, 'autumn', pg_temp.today() - 10, pg_temp.today() + 5, 600)), 'a skater never sets a quarter') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.set_quarter(t.club, 'autumn', greatest(pg_temp.today() - 10, make_date(pg_temp.year_of(pg_temp.today()), 7, 1)), pg_temp.today() + 5, 600)), 'the board sets one (0068)') from t;
select pg_temp.want(pg_temp.no(public.set_quarter(t.club, 'winter', pg_temp.today() + 5, pg_temp.today() + 40, 600), 'overlap') and pg_temp.no(public.set_quarter(t.club, 'winter', pg_temp.today(), pg_temp.today() - 4, 600), 'day'), 'never two on one day') from t;
select pg_temp.act_as('a5');
select pg_temp.want(r #>> '{quarters,0,waiting}' = '60' and r #>> '{quarters,0,served}' = '0', 'a time that ended is waiting') from (select public.my_hours(club) r from t) x;
select pg_temp.want(jsonb_array_length(public.fundraiser(t.past) #> '{slots,0,who}') = 1 and public.fundraiser(t.past) #> '{slots,0,who,0}' @> '{"me": true, "name": "Na5", "username": "ada_cl"}'::jsonb and public.fundraiser(t.past) -> 'came' = 'null'::jsonb, 'a member sees only their own name once it''s past') from t;
select pg_temp.want(not pg_temp.ok(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.past, 'slot', 0, 'username', 'ada_cl', 'minutes', 60)))) and not pg_temp.ok(public.hours_waiting(t.club)) and not pg_temp.ok(public.team_hours(t.club, 'autumn')), 'a member approves nothing') from t;
select pg_temp.want(pg_temp.ok(public.add_hours(t.club, 'Food bank', pg_temp.today() - 1, 90)) and pg_temp.no(public.add_hours(t.club, 'Food bank', pg_temp.today() + 1, 90), 'day') and pg_temp.no(public.add_hours(t.club, 'Food bank', pg_temp.today(), 5000), 'minutes'), 'other volunteering') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.past, 'slot', 0, 'username', 'ada_cl', 'minutes', 60), jsonb_build_object('f', t.past, 'slot', 0, 'username', 'bea_cl', 'minutes', 60))), 'own'), 'nobody approves their own') from t;
select pg_temp.want((public.fundraiser(t.past) #>> '{came,2,state}') = 'waiting', 'and none of that list went through') from t;
select pg_temp.want(pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.past, 'slot', 0, 'username', 'ada_cl', 'minutes', 90))), 'reason') and pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.f, 'slot', 0, 'username', 'ada_cl', 'minutes', 60))), 'gone')
  and pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.past, 'slot', 1, 'username', 'ada_cl', 'minutes', 60))), 'gone') and pg_temp.no(public.decide_hours(t.club, '[{"minutes": "-5"}]'), 'shape'), 'more needs a reason, and it has to be over') from t;
select pg_temp.want(pg_temp.ok(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.past, 'slot', 0, 'username', 'ada_cl', 'minutes', 75, 'why', 'Stayed to clean up'), jsonb_build_object('f', t.past, 'slot', 0, 'username', 'teo_cl', 'minutes', 0), jsonb_build_object('f', t.past, 'slot', 0, 'username', 'pia_cl', 'minutes', 60)))), 'the board approves') from t;
update t set sent = (public.hours_waiting(t.club) #>> '{sent,0,id}')::bigint;
select pg_temp.want(pg_temp.ok(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('id', t.sent, 'minutes', 90)))), 'and hours sent in') from t;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.past, 'slot', 0, 'username', 'pia_cl', 'minutes', 60))), 'own'), 'the president can''t either') from t;
select pg_temp.want((select h ->> 'action' like '%ada_cl 1h 15m (more than 1h 00m: Stayed to clean up)%' from jsonb_array_elements(pg_temp.hist(t.club)) h where h ->> 'action' like '%Car wash%'), 'the history says who and why') from t;
select pg_temp.want((select (m ->> 'served')::int = 165 from jsonb_array_elements(public.team_hours(t.club, null) -> 'team') m where m ->> 'username' = 'ada_cl'), 'and the team''s list adds up') from t;
select pg_temp.act_as('a5');
select pg_temp.want(r #>> '{quarters,0,served}' = '165' and r #>> '{quarters,0,waiting}' = '0' and not pg_temp.ok(public.take_back_hours((select sent from t))), 'only approved minutes count, and they stay') from (select public.my_hours(club) r from t) x;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.decide_hours(t.other, jsonb_build_array(jsonb_build_object('id', t.sent, 'minutes', 9)))) and not pg_temp.ok(public.my_hours(t.club)), 'another club''s president can''t reach them') from t;

-- ---------- team orders ----------
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.save_order(t.club, null, 'Team jackets', now() + interval '5 days', 'Pay the treasury account.')), 'the board doesn''t run orders') from t;
select pg_temp.act_as('a4');
update t set o = (public.save_order(t.club, null, 'Team jackets', now() + interval '5 days', 'Pay the treasury account.') ->> 'id')::bigint;
select pg_temp.want(pg_temp.no(public.save_order(t.club, t.o, 'Team jackets', now() + interval '5 days', null, true), 'empty'), 'an empty order doesn''t open') from t;
update t set i1 = (public.save_order_item(t.o, null, 'women', 'Crewneck, purple', 4200, array['S','M','L']) ->> 'id')::bigint;
update t set i2 = (public.save_order_item(t.o, null, 'men', 'Joggers', 3800, array['M','L','M']) ->> 'id')::bigint;
select pg_temp.want(pg_temp.no(public.save_order_item(t.o, null, 'men', 'Joggers', -5, array['M']), 'price') and pg_temp.no(public.save_order_item(t.o, null, 'men', 'Joggers', 5, array['<b>']), 'sizes'), 'things are checked') from t;
reset role;
update public.profiles set age_band = '13-17' where username = 'pam_cl';
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.no(public.set_order_picture(t.i1, '1.1.' || repeat('A', 300)), 'age') and pg_temp.ok(public.set_order_picture(t.i1, '')), 'no picture from under 18; taking one away is fine') from t;
reset role;
update public.profiles set age_band = '18+' where username = 'pam_cl';
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.no(public.set_order_picture(t.i1, 'hello'), 'photo') and pg_temp.ok(public.set_order_picture(t.i1, '1.1.' || repeat('A', 300))), 'only a locked picture') from t;
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.club_order(t.o)) and public.order_picture(t.i1) is null and jsonb_array_length(public.club_orders_list(t.club) -> 'list') = 0 and not pg_temp.ok(public.send_order(t.o, '{}')), 'a draft is the purchaser''s') from t;
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.save_order(t.club, t.o, 'Team jackets', now() + interval '5 days', 'Pay the treasury account.', true)), 'opened') from t;
select pg_temp.act_as('a5');
select pg_temp.want(public.order_picture(t.i1) is not null and pg_temp.no(public.send_order(t.o, jsonb_build_object(t.i1::text, 'XXL')), 'changed') and pg_temp.no(public.send_order(t.o, '{"999999": "M"}'), 'changed') and pg_temp.ok(public.send_order(t.o, jsonb_build_object(t.i1::text, 'S'))) and pg_temp.ok(public.send_order(t.o, jsonb_build_object(t.i1::text, 'M', t.i2::text, 'L'))), 'Ada orders, then changes it') from t;
select pg_temp.want(r -> 'mine' = jsonb_build_object(t.i1::text, 'M', t.i2::text, 'L') and not r ? 'counts' and r ->> 'pay_by' = 'pam_cl' and r ->> 'pay_job' = 'team purchaser', 'their own only, and who wrote how to pay') from t, lateral (select public.club_order(t.o) r) x;
select pg_temp.want(not pg_temp.ok(public.order_list(t.o)) and not pg_temp.ok(public.move_order(t.o, now() + interval '9 days')) and not pg_temp.ok(public.remove_order(t.o)), 'nobody else''s') from t;
select pg_temp.want(pg_temp.ok(public.set_reminder('order', t.o, 'day', true)) and pg_temp.ok(public.report_order(t.o)), 'a reminder, and a report') from t;
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.order_list(t.o)) and not (public.club_order(t.o) ? 'counts'), 'the board doesn''t see sizes') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.club_order(t.o)) and public.order_picture(t.i1) is null and not pg_temp.ok(public.send_order(t.o, '{}')), 'nor another club') from t;
select pg_temp.act_as('a4');
select pg_temp.want(jsonb_array_length(public.order_list(t.o) -> 'list') = 2 and public.club_order(t.o) #>> array['counts', t.i1::text, 'M'] = '1', 'the purchaser does') from t;
select pg_temp.want(pg_temp.no(public.save_order_item(t.o, t.i1, 'women', 'Crewneck, purple', 9900, array['S','M','L']), 'ordered') and pg_temp.no(public.remove_order_item(t.i1), 'ordered') and pg_temp.no(public.set_order_picture(t.i1, ''), 'ordered'), 'nothing changes under someone who ordered it') from t;
select pg_temp.want(pg_temp.ok(public.move_order(t.o, now() + interval '8 days')), 'three more days') from t;
reset role;
select pg_temp.want((select r.due_at = public.la_at((o.closes_at at time zone 'America/Los_Angeles')::date - 1, '07:00') from public.club_reminders r join public.club_orders o on o.id = r.ref where r.what = 'order'), 'the reminder moved');
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.save_order(t.club, t.o, 'Team jackets', now() + interval '8 days', 'Pay me instead.', false)) and pg_temp.ok(public.move_order(t.o)), 'closed now') from t;
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.no(public.send_order(t.o, '{}'), 'closed'), 'closed is closed') from t;
select pg_temp.act_as('a1');
select pg_temp.want((select count(*) = 1 from jsonb_array_elements(pg_temp.hist(t.club)) h where h ->> 'action' = 'changed how to pay for Team jackets'), 'new words about paying are in the history') from t;

-- ---------- what the separate review found (2026-12-23) ----------
-- Closed now, then open again: the reminder is still there, and didn't ring in between.
reset role;
update public.club_reminders set due_at = now() - interval '1 hour', sent_at = null where what = 'order';
select pg_temp.want(jsonb_typeof(public.push_due_reminders()) = 'array' and exists (select 1 from public.club_reminders where what = 'order' and sent_at is null), 'a closed order doesn''t ring');
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.save_order(t.club, t.o, 'Team jackets', date_trunc('minute', x.closes_at), 'Pay the treasury account.', false)), 'closed, its words can still be put right') from t, lateral (select (public.club_order(t.o) ->> 'closes')::timestamptz closes_at) x;
select pg_temp.want(pg_temp.ok(public.move_order(t.o, now() + interval '9 days')), 'open again') from t;
select pg_temp.act_as('a5');
select pg_temp.want(public.club_order(t.o) -> 'remind' ? 'day' and (public.club_order(t.o) #>> '{remind,day}')::timestamptz > now(), 'the reminder came along') from t;
-- The hour moves on the same day: a reminder of one's own moves with it, and never lands after it.
select pg_temp.want(pg_temp.ok(public.set_reminder('order', t.o, 'own', true, (public.club_order(t.o) ->> 'closes')::timestamptz - interval '30 minutes')), 'my own time') from t;
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.move_order(t.o, (public.club_order(t.o) ->> 'closes')::timestamptz + interval '3 minutes')), 'a little later') from t;
select pg_temp.act_as('a5');
select pg_temp.want((public.club_order(t.o) #>> '{remind,own}')::timestamptz < (public.club_order(t.o) ->> 'closes')::timestamptz, 'still before it closes') from t;
select pg_temp.want(pg_temp.no(public.send_order(t.o, jsonb_build_object(t.i1::text, 'M'), 1), 'changed') and pg_temp.ok(public.send_order(t.o, jsonb_build_object(t.i1::text, 'M', t.i2::text, 'L'), 8000)), 'only at the price on the screen') from t;
reset role;
select pg_temp.want(public.lead_at('morning', '2026-12-26', '06:00') = '2026-12-26 05:00 America/Los_Angeles'::timestamptz and public.lead_at('morning', '2026-12-26', null) = '2026-12-26 07:00 America/Los_Angeles'::timestamptz, 'that morning is before an early start');
-- A busy channel doesn't use up reminders.
insert into public.push_phones (user_id, endpoint, p256dh, auth) values (pg_temp.id('a5'), 'https://web.push.apple.com/life', 'B' || repeat('A', 86), repeat('A', 22));
insert into public.push_sends (user_id, day, messages) values (pg_temp.id('a5'), pg_temp.today(), 900) on conflict (user_id, day) do update set messages = 900;
update public.club_reminders set due_at = now() - interval '1 minute', sent_at = null where user_id = pg_temp.id('a5') and what = 'order' and lead = 'day';
select pg_temp.want(jsonb_array_length(public.push_due_reminders()) = 1 and jsonb_array_length(public.push_due_reminders()) = 0, 'it rings once');
-- Hours: a list twice over, an old list, and the history.
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('id', t.sent, 'minutes', 80), jsonb_build_object('id', t.sent, 'minutes', 70))), 'shape'), 'the same one twice') from t;
select pg_temp.want(pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('id', t.sent, 'minutes', 0, 'was', null))), 'gone') and pg_temp.no(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('id', t.sent, 'minutes', 0, 'was', 10))), 'gone'), 'an old list changes nothing') from t;
select pg_temp.want(pg_temp.ok(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('id', t.sent, 'minutes', 80, 'was', 90), jsonb_build_object('f', t.past, 'slot', 0, 'username', 'ada_cl', 'minutes', 60)))), 'two things at once') from t;
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.ok(public.add_hours(t.club, 'Twice', pg_temp.today(), 20)) and pg_temp.ok(public.add_hours(t.club, 'Twice', pg_temp.today(), 20)), 'sent twice') from t;
reset role;
select pg_temp.want((select count(*) = 1 from public.club_hours where what = 'Twice'), 'is once');
delete from public.club_hours where what = 'Twice';
select pg_temp.want((select count(*) from public.club_history h, t where h.club_id = t.club and (h.action = 'decided hours for Food bank: ada_cl 1h 20m' or h.action = 'decided hours for Car wash: ada_cl 1h 00m')) = 2, 'each beside what it was for');
insert into public.club_history (club_id, at, actor, action) select t.club, now() + interval '1 second', 'bea_cl', 'decided hours for x' from t, generate_series(1, 600);
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.save_club_date(t.club, null, 'other', 'Meeting', pg_temp.today() + 3, null, null, null, null)), 'something else happens') from t;
select pg_temp.want((select bool_or(h ->> 'action' = 'changed how to pay for Team jackets') from jsonb_array_elements(pg_temp.hist(t.club)) h), 'a rush of hours hides nothing') from t;
select pg_temp.want(pg_temp.no(public.set_quarter(t.club, 'spring', make_date(pg_temp.year_of(pg_temp.today()) + 1, 5, 1), make_date(pg_temp.year_of(pg_temp.today()) + 1, 7, 20), 60), 'day'), 'a quarter ends inside its school year') from t;
-- Blocking the president keeps nobody a job.
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.move_order(t.o)), 'closed once more') from t;
select pg_temp.want(pg_temp.ok(to_jsonb(json_build_object('ok', public.block_user('pia_cl') is not null))), 'Pam blocks the president');
select pg_temp.act_as('a1');
select pg_temp.want((select count(*) = 1 from jsonb_array_elements(public.club_roster(t.club) -> 'members') m where m ->> 'username' = 'pam_cl') and not pg_temp.ok(public.set_jobs(t.club, 'pam_cl', true, true, false)) and pg_temp.ok(public.set_jobs(t.club, 'pam_cl', false, false, false)), 'and loses the job all the same') from t;
select pg_temp.want((select count(*) = 0 from jsonb_array_elements(public.club_roster(t.club) -> 'members') m where m ->> 'username' = 'pam_cl'), 'then is out of sight') from t;

-- ---------- the calendar on a phone ----------
reset role;
alter table t add column k1 text, add column k2 text;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.calendar_link(t.club)), 'no link to a club that isn''t yours') from t;
do $$ begin perform public.club_feed(repeat('A', 43)); raise exception 'TEST FAILED: a skater reads a feed directly'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a5', 'aal1');
do $$ begin perform public.calendar_link((select club from t)); raise exception 'TEST FAILED: a link without two-step sign-in'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.ok(public.calendar_link(t.club)) and public.calendar_link(t.club) ->> 'key' is null, 'looking makes no link') from t;
update t set k1 = public.calendar_link(t.club, false) ->> 'key';
select pg_temp.want(t.k1 ~ '^[A-Za-z0-9_-]{43}$' and public.calendar_link(t.club) ->> 'key' = t.k1 and public.calendar_link(t.club, false) ->> 'key' = t.k1, 'one link, the same each time') from t;
select pg_temp.act_as('a6');
update t set k2 = public.calendar_link(t.club, false) ->> 'key';
select pg_temp.want(t.k1 <> t.k2, 'each member has their own') from t;
reset role;
select pg_temp.want(r ->> 'name' = 'Life Club' and exists (select 1 from jsonb_array_elements(r -> 'days') d where d ->> 'title' = 'Autumn Classic') and strpos(r::text, '_cl') = 0 and r::text not like '%Bring skates%', 'what, when and where, and nobody''s name') from (select public.club_feed(k1) r from t) x;
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.club_feed(t.k1) -> 'days') e(day_row), jsonb_object_keys(e.day_row) k where k not in ('what', 'ref', 'title', 'day', 'last_day', 'at', 'until', 'place')), 'nothing more') from t;
insert into public.club_dates (club_id, kind, title, day) select club, 'other', 'Far', public.la_today() + 729 from t;
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.club_feed(t.k1) -> 'days') e(day_row) where e.day_row ->> 'title' = 'Far'), 'as far ahead as a date can be') from t;
select pg_temp.want(public.la_at('2027-03-14', '02:30') = '2027-03-14 10:30Z' and public.la_at('2026-11-01', '01:30') = '2026-11-01 09:30Z', 'the clock changes, as the page has them (momentOf)');
delete from public.club_dates where title = 'Far';
select pg_temp.want(public.club_feed(repeat('A', 43)) is null and public.club_feed(null) is null, 'a made-up key opens nothing');
update public.clubs set status = 'paused' where id = (select club from t);
select pg_temp.want(public.club_feed(t.k1) is null, 'nor in a paused club') from t;
update public.clubs set status = 'approved' where id = (select club from t);
update public.kill_switches set enabled = false where name = 'club_life';
select pg_temp.want(public.club_feed(t.k1) is null, 'nor switched off') from t;
update public.kill_switches set enabled = true where name = 'club_life';
update public.profiles set closed_at = now() where id = pg_temp.id('a5');
select pg_temp.want(public.club_feed(t.k1) is null, 'nor for a paused account') from t;
update public.profiles set closed_at = null where id = pg_temp.id('a5');
select pg_temp.act_as('a6');
select pg_temp.want(public.calendar_link(t.club, true) ->> 'key' <> t.k2, 'a new one') from t;
reset role;
select pg_temp.want(public.club_feed(t.k2) is null and public.club_feed(t.k1) is not null, 'stops the old one, and nobody else''s') from t;
select pg_temp.act_as('a6');
select pg_temp.want(pg_temp.ok(public.stop_calendar_link(t.club)), 'off') from t;
reset role;
select pg_temp.want((select count(*) = 1 from public.club_feeds), 'is gone');

-- ---------- your copy, switching off, handing over, leaving, tidying ----------
select pg_temp.act_as('a5');
select pg_temp.want(jsonb_array_length(r -> 'hours') = 2 and jsonb_array_length(r #> '{orders,0,things}') = 2 and jsonb_array_length(r -> 'times') = 2, 'your copy') from (select public.my_club_life() r) x;
select pg_temp.want(pg_temp.ok(public.leave_club(t.club)), 'Ada leaves') from t;
reset role;
select pg_temp.want(public.club_feed(t.k1) is null and not exists (select 1 from public.club_feeds), 'and the link stops with it') from t;
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.club_life(t.club)) and not pg_temp.ok(public.fundraiser(t.f)), 'gone is gone') from t;
reset role;
select pg_temp.want((select count(*) = 1 from public.fundraiser_places where user_id = pg_temp.id('a5')) and not exists (select 1 from public.club_reminders where user_id = pg_temp.id('a5')) and exists (select 1 from public.orders_sent where user_id = pg_temp.id('a5')), 'times to come and reminders go; a closed order stays for the purchaser');
update public.kill_switches set enabled = false where name = 'club_life';
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.ok(public.club_life(t.club)) and not pg_temp.ok(public.save_club_date(t.club, null, 'other', 'X', pg_temp.today(), null, null, null, null)) and not pg_temp.ok(public.club_order(t.o)), 'switched off') from t;
reset role;
update public.kill_switches set enabled = true where name = 'club_life';
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.hand_over_club(t.club, 'bea_cl')), 'handed over') from t;
select pg_temp.want(r ->> 'president' = 'false' and r ->> 'board' = 'false' and r ->> 'purchaser' = 'false', 'the last president keeps no job') from (select public.club_life(club) r from t) x;
reset role;
update public.club_orders set closes_at = now() - interval '91 days';
update public.club_fundraisers set day = pg_temp.today() - 31 where id = (select past from t);
select public.tidy_club_life();
select pg_temp.want(not exists (select 1 from public.order_items) and not exists (select 1 from public.orders_sent) and not exists (select 1 from public.order_pictures) and not exists (select 1 from public.fundraiser_places p join t on t.past = p.fundraiser_id where p.shown is not null), 'sizes, pictures and typed names are cleared');
select pg_temp.want(exists (select 1 from public.club_hours), 'hours stay for the year');
delete from public.clubs where id in (select club from t union select other from t);
select pg_temp.want(not exists (select 1 from public.club_dates) and not exists (select 1 from public.club_hours), 'and all of it goes with the club');
