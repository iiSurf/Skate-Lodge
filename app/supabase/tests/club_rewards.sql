-- Club rewards (0061): who came, trophies and XP, who paid, clearing an order, and a club that wears every set. Made-up people only.
\set ON_ERROR_STOP 1

-- What the club's history holds, newest first.
create function pg_temp.hist(p_club bigint) returns jsonb language sql security definer as $$ select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc, h.id desc), '[]'::jsonb) from public.club_history h where h.club_id = p_club $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000061' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000061' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.no(r jsonb, w text) returns boolean language sql as $$ select not (r ->> 'ok')::boolean and r ->> 'why' = w $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
create function pg_temp.badge(who text) returns jsonb language sql as $$ select jsonb_object_agg(b ->> 'id', b) from jsonb_array_elements(public.my_badges()) b $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs the club, Bea is on the board, Pam buys, Ada and Ari skate, Neo joined today, Zed runs a club of one, Olga owns the site.
update public.kill_switches set enabled = true where name in ('club_life', 'signups');
insert into auth.users (id, email) select pg_temp.id(x), 'cr.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','c1','e1']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), n, '18+', now() - interval '60 days'
  from (values ('a1','pia_cr'),('a2','bea_cr'),('a3','pam_cr'),('a4','ada_cr'),('a5','ari_cr'),('a6','neo_cr'),('c1','zed_cr'),('e1','olga_cr')) v(x, n);
insert into public.staff (user_id, role) values (pg_temp.id('e1'), 'owner') on conflict do nothing;
create temp table t (club bigint, other bigint, d1 bigint, d2 bigint, d3 bigint, late bigint, soon bigint, reg bigint, zd bigint, f bigint, o bigint, i1 bigint, i2 bigint);
grant all on t to public;
insert into public.clubs (name, status, asked_by, checked_at) values ('Reward Club', 'approved', pg_temp.id('a1'), now()), ('Solo Club', 'approved', pg_temp.id('c1'), null);
insert into t (club, other) select (select id from public.clubs where name = 'Reward Club'), (select id from public.clubs where name = 'Solo Club');
insert into public.club_members (club_id, user_id, role, board, purchaser, since) select t.club, pg_temp.id(x), r, b, p, s from t, (values ('a1','admin',false,false,now() - interval '50 days'),('a2','skater',true,false,now() - interval '50 days'),
  ('a3','skater',false,true,now() - interval '50 days'),('a4','skater',false,false,now() - interval '50 days'),('a5','skater',false,false,now() - interval '50 days'),('a6','skater',false,false,now())) v(x, r, b, p, s);
insert into public.club_members (club_id, user_id, role, since) select t.other, pg_temp.id('c1'), 'admin', now() - interval '50 days' from t;

-- ---------- who came ----------
select pg_temp.act_as('a1');
update t set d1 = (public.save_club_date(t.club, null, 'bonding', 'Team dinner', pg_temp.today() - 1, null, '18:30', null, null) ->> 'id')::bigint,
  d2 = (public.save_club_date(t.club, null, 'competition', 'Autumn Classic', pg_temp.today() - 3, pg_temp.today() - 2, null, null, null) ->> 'id')::bigint,
  d3 = (public.save_club_date(t.club, null, 'practice', 'Early practice', pg_temp.today() - 1, null, null, null, null) ->> 'id')::bigint,
  late = (public.save_club_date(t.club, null, 'bonding', 'Long ago', pg_temp.today() - 15, null, null, null, null) ->> 'id')::bigint,
  soon = (public.save_club_date(t.club, null, 'bonding', 'Today', pg_temp.today(), null, null, null, null) ->> 'id')::bigint,
  reg = (public.save_club_date(t.club, null, 'registration', 'Entries close', pg_temp.today() - 1, null, null, null, null) ->> 'id')::bigint;
select pg_temp.want(jsonb_array_length(r -> 'people') = 5 and (r ->> 'can_tick')::boolean and not (r ->> 'small')::boolean, 'the board''s list: not Neo, who joined after') from (select public.event_came('date', t.d1) r from t) x;
select pg_temp.want(not (public.event_came('date', t.reg) ? 'people') and not (public.event_came('date', t.soon) ? 'people') and not (public.event_came('date', t.late) ->> 'can_tick')::boolean, 'no list for a deadline, or before it is over') from t;
select pg_temp.want(pg_temp.no(public.save_came(t.soon, '{"ada_cr": true}'), 'early') and pg_temp.no(public.save_came(t.late, '{"ada_cr": true}'), 'late') and not pg_temp.ok(public.save_came(t.reg, '{"ada_cr": true}')), 'only once it is over, for 14 days') from t;
select pg_temp.want(pg_temp.no(public.save_came(t.d1, '{"ada_cr": true, "pia_cr": true}'), 'themself') and pg_temp.no(public.save_came(t.d1, '{"ada_cr": true, "neo_cr": true}'), 'gone') and pg_temp.no(public.save_came(t.d1, '{"zed_cr": true}'), 'gone')
  and pg_temp.no(public.save_came(t.d1, '{"ada_cr": "yes"}'), 'gone') and pg_temp.no(public.save_came(t.d1, '{}'), 'limit') and not pg_temp.ok(public.save_came(t.d1, '["ada_cr"]')), 'not oneself, not someone who joined later, nobody outside') from t;
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.event_came('date', t.d1) -> 'people') p where (p ->> 'came')::boolean), 'all or none') from t;
select pg_temp.act_as('a4');
select pg_temp.want(not pg_temp.ok(public.save_came(t.d1, '{"ari_cr": true}')) and not (public.event_came('date', t.d1) ? 'people') and public.event_came('date', t.d1) -> 'mine' = 'null'::jsonb, 'a skater ticks nobody and sees no list') from t;
do $$ begin perform count(*) from public.club_visits; raise exception 'TEST FAILED: the visits are readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.paid_visits(auth.uid()); raise exception 'TEST FAILED: a helper can be called'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.event_came('date', t.d1)) and not pg_temp.ok(public.save_came(t.d1, '{"ada_cr": true}')), 'nor does another club') from t;
update t set zd = (public.save_club_date(t.other, null, 'bonding', 'Solo party', pg_temp.today() - 1, null, null, null, null) ->> 'id')::bigint;
select pg_temp.want(pg_temp.no(public.save_came(t.zd, '{"zed_cr": true}'), 'small') and (public.event_came('date', t.zd) ->> 'small')::boolean, 'a club of one gives nothing') from t;

select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.save_came(t.d1, '{"ada_cr": true, "ari_cr": true}')) and pg_temp.ok(public.save_came(t.d3, '{"ada_cr": true}')) and pg_temp.ok(public.save_came(t.d2, '{"ada_cr": true, "pia_cr": true}')) and pg_temp.ok(public.save_came(t.d1, '{"ada_cr": true}')), 'the board ticks, twice over is once') from t;
select pg_temp.act_as('a4');
select pg_temp.want((public.my_progress() ->> 'total')::integer = 80, '40 XP a day, not for each event: two on one day, one on another');
select pg_temp.want(public.event_came('date', t.d1) #>> '{mine,xp}' = '40' and public.event_came('date', t.d3) #>> '{mine,xp}' = '0' and public.event_came('date', t.d1) #>> '{mine,events}' = '2', 'the first one ticked that day pays') from t;
select pg_temp.want(b #>> '{club-1,earned}' is not null and b #>> '{comp-1,earned}' is not null and b #>> '{fund-1,earned}' is null and b #>> '{club-5,progress}' = '2' and b #>> '{club-1,group}' = 'With your club', 'the trophies') from (select pg_temp.badge('a4') b) x;
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') i where i ->> 'title' = 'You were there: Team dinner' and i ->> 'detail' = '40 XP'), 'the inbox says so');
select pg_temp.want(jsonb_array_length(public.my_club_life() -> 'events') = 3, 'and your copy has them');
-- A tick taken back takes its XP with it.
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.save_came(t.d1, '{"ari_cr": false}')), 'taken back') from t;
select pg_temp.want(pg_temp.no(public.save_club_date(t.club, t.d1, 'bonding', 'Team dinner', pg_temp.today() - 5, null, '18:30', null, null), 'ticked') and pg_temp.no(public.save_club_date(t.club, t.d1, 'competition', 'Team dinner', pg_temp.today() - 1, null, null, null, null), 'ticked')
  and pg_temp.ok(public.save_club_date(t.club, t.d1, 'bonding', 'Team supper', pg_temp.today() - 1, null, '19:00', null, null)), 'once ticked, its day and kind stay') from t;
select pg_temp.want(exists (select 1 from jsonb_array_elements(pg_temp.hist(t.club)) h where h ->> 'action' like 'marked who came to Team dinner: ada_cr, ari_cr' and h ->> 'actor' = 'bea_cr'), 'the history keeps who ticked') from t;
select pg_temp.act_as('a5');
select pg_temp.want((public.my_progress() ->> 'total')::integer = 0, 'and the XP goes back');
-- Someone either side of a block isn't named, and can't be ticked by them.
select public.block_user('bea_cr');
select pg_temp.act_as('a2');
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.event_came('date', t.d1) -> 'people') p where p ->> 'username' = 'ari_cr') and pg_temp.no(public.save_came(t.d1, '{"ari_cr": true}'), 'gone'), 'a block hides them') from t;

-- What the separate review found (2026-12-23): a long event is its last day, so many that end together pay once, and someone whose
-- account opened in the middle of one is paid.
reset role;
update public.profiles set created_at = now() - interval '4 days' where id = pg_temp.id('a5');
delete from public.blocks;
create temp table long (id bigint); grant all on long to public;
select pg_temp.act_as('a1');
insert into long select (public.save_club_date(t.club, null, 'practice', 'Long ' || n, pg_temp.today() - 4 - n, pg_temp.today() - 4, null, null, null) ->> 'id')::bigint from t, generate_series(1, 5) n;
select pg_temp.want(bool_and(pg_temp.ok(public.save_came(id, '{"ari_cr": true}'))), 'five long ones') from long;
select pg_temp.act_as('a5');
select pg_temp.want((public.my_progress() ->> 'total')::integer = 40, 'pay once, on the day they end');
select pg_temp.want(count(*) filter (where (public.event_came('date', id) #>> '{mine,other}')::boolean) = 4, 'and the page can say why') from long;
-- An event isn't doubled on a Fresh Ice day, in the total or on the receipt.
reset role;
insert into public.practice_sessions (user_id, id, date, minutes, saved_at) values (pg_temp.id('a4'), 'cr1', pg_temp.today() - 1, 120, now() - interval '20 hours');
insert into public.practice_entries (user_id, session_id, position, skill_id, stars) select pg_temp.id('a4'), 'cr1', n, 'zz-' || n, 2 from generate_series(1, 26) n;
insert into public.fresh_ice_days (user_id, day) values (pg_temp.id('a4'), pg_temp.today() - 1);
select pg_temp.act_as('a4');
select pg_temp.want(r #>> '{session,capped}' = 'false' and (r #>> '{session,added}')::integer = 540, 'the receipt is right') from (select public.my_progress('cr1') r) x;

-- A mistake taken off the calendar takes its ticks; an old one tidied away doesn't.
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.remove_club_date(t.d3)), 'removed') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.club_visits v join t on v.ref = t.d3 and v.what = 'date'), 'its ticks went');
update public.club_dates d set day = d.day - 500, last_day = null from t where d.id = t.d2;
select public.tidy_club_life();
select pg_temp.want(exists (select 1 from public.club_visits v join t on v.ref = t.d2 where v.user_id = pg_temp.id('a4')) and not exists (select 1 from public.club_dates d join t on d.id = t.d2), 'the trophy outlives the event');
do $$ begin insert into public.club_visits (user_id, what, ref, kind, title, day, by_user) values (pg_temp.id('a1'), 'date', 9, 'other', 'x', current_date, pg_temp.id('a1')); raise exception 'TEST FAILED: the table takes a tick of one''s own'; exception when check_violation then null; end $$;

-- ---------- a fundraiser: the hours say who came ----------
with f as (insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people, made_by) select t.club, 'Bake sale', 'Front doors', pg_temp.today() - 6, '10:00', '12:00', 60, 2, pg_temp.id('a2') from t returning id) update t set f = (select id from f);
insert into public.fundraiser_places (fundraiser_id, slot, user_id) select t.f, s, pg_temp.id('a4') from t, generate_series(0, 1) s;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.f, 'slot', 0, 'username', 'ada_cr', 'minutes', 60), jsonb_build_object('f', t.f, 'slot', 1, 'username', 'ada_cr', 'minutes', 0)))), 'one time of two') from t;
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.badge('a4') #>> '{fund-1,earned}' is not null and public.event_came('fundraiser', t.f) #>> '{mine,xp}' = '40', 'coming for one time is coming') from t;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.decide_hours(t.club, jsonb_build_array(jsonb_build_object('f', t.f, 'slot', 0, 'username', 'ada_cr', 'minutes', 0)))), 'turned down after all') from t;
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.badge('a4') #>> '{fund-1,earned}' is null, 'and it goes');

-- ---------- who ordered what, and who paid ----------
select pg_temp.act_as('a3');
update t set o = (public.save_order(t.club, null, 'Team jackets', now() + interval '5 days', 'Pay the treasury account.') ->> 'id')::bigint;
update t set i1 = (public.save_order_item(t.o, null, 'women', 'Crewneck', 4200, array['S','M']) ->> 'id')::bigint;
update t set i2 = (public.save_order_item(t.o, null, 'men', 'Joggers', 3800, array['M','L']) ->> 'id')::bigint;
select pg_temp.want(pg_temp.ok(public.set_order_picture(t.i1, '1.1.' || repeat('A', 300))) and pg_temp.ok(public.save_order(t.club, t.o, 'Team jackets', now() + interval '5 days', 'Pay the treasury account.', true)), 'open') from t;
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.send_order(t.o, jsonb_build_object(t.i1::text, 'M'), 4200)) and not pg_temp.ok(public.set_paid(t.o, 'ada_cr', true, 4200)), 'a skater can''t mark themself paid') from t;
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.ok(public.send_order(t.o, jsonb_build_object(t.i1::text, 'S', t.i2::text, 'L'), 8000)), 'Ari orders two') from t;
select pg_temp.act_as('a2');
select pg_temp.want(not pg_temp.ok(public.set_paid(t.o, 'ada_cr', true, 4200)) and not pg_temp.ok(public.order_list(t.o)), 'nor can the board, or see it') from t;
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.no(public.set_paid(t.o, 'ada_cr', true, 4100), 'gone') and pg_temp.no(public.set_paid(t.o, 'bea_cr', true, 0), 'gone') and pg_temp.no(public.set_paid(t.o, 'ada_cr', false, 4200), 'gone') and pg_temp.ok(public.set_paid(t.o, 'ada_cr', true, 4200)), 'only the amount on the screen') from t;
select pg_temp.want(jsonb_array_length(r -> 'people') = 2 and r #>> '{people,0,paid}' = '4200' and r #>> '{people,0,by}' = 'pam_cr' and r #>> '{people,1,paid}' is null and r #>> '{people,1,total}' = '8000', 'the purchaser sees who paid') from (select public.order_list(t.o) r from t) x;
select pg_temp.act_as('a4');
select pg_temp.want(public.club_order(t.o) #>> '{paid,cents}' = '4200' and pg_temp.ok(public.send_order(t.o, jsonb_build_object(t.i1::text, 'M', t.i2::text, 'M'), 8000)) and public.club_order(t.o) #>> '{paid,cents}' = '4200', 'changing the order keeps what was paid') from t;
select pg_temp.act_as('a5');
select pg_temp.want(public.club_order(t.o) -> 'paid' = 'null'::jsonb and not (public.club_order(t.o) ? 'counts'), 'nobody sees another''s payment') from t;
select pg_temp.act_as('a1');
select pg_temp.want(exists (select 1 from jsonb_array_elements(pg_temp.hist(t.club)) h where h ->> 'action' = 'marked ada_cr as paid for Team jackets'), 'the history says who marked it') from t;

-- ---------- clearing, 14 days after it closes ----------
reset role;
update public.club_orders o set closes_at = (pg_temp.today() - 13 + time '12:00') at time zone 'America/Los_Angeles' from t where o.id = t.o;
select public.tidy_club_life();
select pg_temp.want(exists (select 1 from public.order_items i join t on i.order_id = t.o), 'not on day 13');
select pg_temp.act_as('a3');
select pg_temp.want((public.club_order(t.o) ->> 'clears')::date = pg_temp.today() + 1, 'the purchaser is told the day') from t;
reset role;
update public.club_orders o set closes_at = (pg_temp.today() - 14 + time '12:00') at time zone 'America/Los_Angeles' from t where o.id = t.o;
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.ok(public.move_order(t.o, now() + interval '3 days')), 'more time') from t;
reset role;
select public.tidy_club_life();
select pg_temp.want(exists (select 1 from public.order_items i join t on i.order_id = t.o), 'more time starts the wait again');
update public.club_orders o set closes_at = (pg_temp.today() - 14 + time '12:00') at time zone 'America/Los_Angeles' from t where o.id = t.o;
select public.tidy_club_life();
select public.tidy_club_life();
select pg_temp.want(not exists (select 1 from public.order_items i join t on i.order_id = t.o) and not exists (select 1 from public.order_pictures) and not exists (select 1 from public.order_choices c join t on c.order_id = t.o) and not exists (select 1 from public.order_payments), 'things, pictures, sizes and payments are gone');
select pg_temp.want(o.people = 2 and o.things = 4 and o.pay is null and o.pay_by is null and o.name = 'Team jackets', 'the short record stays') from public.club_orders o join t on o.id = t.o;
select pg_temp.act_as('a3');
select pg_temp.want(r #>> '{people,0,username}' = 'ada_cr' and r #>> '{people,0,total}' = '3800' and r #>> '{people,1,total}' = '8000' and r -> 'list' = '[]'::jsonb, 'only what is still owed') from (select public.order_list(t.o) r from t) x;
select pg_temp.want(not pg_temp.ok(public.move_order(t.o, now() + interval '3 days')) and not pg_temp.ok(public.save_order(t.club, t.o, 'Mine', now() + interval '3 days', null, true)) and not pg_temp.ok(public.save_order_item(t.o, null, 'men', 'Hat', 100, array['M'])) and not pg_temp.ok(public.remove_order(t.o)), 'a cleared order stays cleared') from t;
select pg_temp.want(pg_temp.no(public.set_paid(t.o, 'ada_cr', false, 3800), 'gone') and pg_temp.ok(public.set_paid(t.o, 'ada_cr', true, 3800)), 'after clearing it can only be marked paid') from t;
select pg_temp.want(pg_temp.no(public.set_paid(t.o, 'ada_cr', true, 3800), 'gone') and jsonb_array_length(public.order_list(t.o) -> 'people') = 1, 'ticked, the name goes') from t;
select pg_temp.act_as('a5');
select pg_temp.want(public.club_order(t.o) ->> 'due' = '8000' and public.club_orders_list(t.club) #>> '{list,0,cleared}' = 'true' and (public.club_orders_list(t.club) #>> '{list,0,sent}')::boolean and pg_temp.no(public.send_order(t.o, '{}'), 'closed'), 'a member sees their own') from t;
reset role;
update public.club_orders o set closes_at = now() - interval '91 days' from t where o.id = t.o;
select public.tidy_club_life();
select pg_temp.want(exists (select 1 from public.club_orders o join t on o.id = t.o) and not exists (select 1 from public.orders_sent s join t on s.order_id = t.o), 'after 90 days, no names');

-- ---------- a club that wears every set ----------
select pg_temp.act_as('a4');
select pg_temp.want(not pg_temp.ok(public.wear_set('archive')) and public.my_outfit() -> 'sets_from' = 'null'::jsonb, 'by level, as ever');
do $$ begin perform public.owner_club_sets((select club from t), true); raise exception 'TEST FAILED: a skater opens the wardrobe'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a1');
do $$ begin perform public.owner_club_sets((select club from t), true); raise exception 'TEST FAILED: a president opens the wardrobe'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('e1');
select pg_temp.want(pg_temp.ok(public.owner_club_sets(t.club, true)), 'switched on') from t;
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.owner_clubs()) c where (c ->> 'all_sets')::boolean and c ->> 'name' = 'Reward Club'), 'the owner does') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.wear_set('archive')), 'not for another club');
select pg_temp.act_as('a4');
select pg_temp.want(pg_temp.ok(public.wear_set('archive')), 'on');
select pg_temp.want(public.my_outfit() ->> 'wearing' = 'archive' and public.my_outfit() ->> 'sets_from' = 'Reward Club', 'any member, any set');
select pg_temp.act_as('a5');
select pg_temp.want(pg_temp.ok(public.wear_set('sakura')) and pg_temp.ok(public.leave_club(t.club)), 'left') from t;
select pg_temp.want(public.my_outfit() ->> 'wearing' is null, 'leaving takes it off');
select pg_temp.act_as('e1');
reset role;
update public.clubs c set status = 'paused' from t where c.id = t.club;
select pg_temp.act_as('e1');
select pg_temp.want(not pg_temp.ok(public.owner_club_sets(t.other + 1000000, true)) and pg_temp.ok(public.owner_club_sets(t.club, false)), 'switched off, paused or not') from t;
reset role;
update public.clubs c set status = 'approved' from t where c.id = t.club;
select pg_temp.act_as('a4');
select pg_temp.want(public.my_outfit() ->> 'wearing' is null and not pg_temp.ok(public.wear_set('archive')), 'and it comes off too');

-- Starting fresh takes the XP, and the club keeps its record. Then the club goes, and the trophies stay.
reset role;
insert into public.fresh_starts (user_id, at) values (pg_temp.id('a1'), now() + interval '1 second') on conflict (user_id) do update set at = excluded.at;
select pg_temp.want(not exists (select 1 from public.paid_visits(pg_temp.id('a1'))) and exists (select 1 from public.club_visits where user_id = pg_temp.id('a1')), 'a fresh start is fresh');
delete from public.clubs where id in (select club from t union select other from t);
select pg_temp.want(exists (select 1 from public.paid_visits(pg_temp.id('a4'))), 'trophies outlive the club');
delete from auth.users where id in (select pg_temp.id(x) from unnest(array['a1','a2','a3','a4','a5','a6','c1','e1']) x);
select pg_temp.want(not exists (select 1 from public.club_visits where user_id::text like '%0061__') and not exists (select 1 from public.order_payments where user_id::text like '%0061__'), 'nothing is left of a deleted account');
