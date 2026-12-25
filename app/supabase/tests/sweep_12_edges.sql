-- Sweep 12: the edges of Phase 5's numbers (exactly the limit, one over), who may do what, tokens, push gates.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.u(n integer) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000c' || lpad(n::text, 4, '0'))::uuid $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.u(i), 'sw12.' || i || '@example.com' from generate_series(1, 30) i;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) select pg_temp.u(i), 'sw_' || substr('bcdfghjkmnpqrstvwxyz', 1 + (i % 20), 1) || substr('bcdfghjkmnpqrstvwxyz', 1 + (i / 3), 1) || 'z' || i, '18+', now() - interval '30 days' from generate_series(1, 26) i;
create function pg_temp.ok(j jsonb) returns boolean language sql as $$ select coalesce((j ->> 'ok')::boolean, false) $$;
reset role;
-- u1..u8 hold a Kent stamp that counts; u9 has a stamp 6 days old; u10 has one visit day only; u11 none; u20 coach.
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select pg_temp.u(i), 'kent', current_date - 10, 2 from generate_series(1,8) i;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (pg_temp.u(9), 'kent', pg_temp.d(-6), 2), (pg_temp.u(10), 'kent', current_date - 10, 1);
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps where user_id <> pg_temp.u(10);
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (pg_temp.u(1), 'bremerton', current_date - 10, 2), (pg_temp.u(2), 'bremerton', current_date - 10, 2);
insert into public.stamp_second_days (user_id, rink_id) values (pg_temp.u(1), 'bremerton'), (pg_temp.u(2), 'bremerton');
insert into public.clubs (name, status) values ('Sweep12 FSC', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.u(20), 'coach' from public.clubs c where c.name = 'Sweep12 FSC';

-- ---------- who may suggest ----------
select pg_temp.act_as(pg_temp.u(11));
do $$ begin if pg_temp.ok(public.suggest_change('add','kent',null,'freestyle',pg_temp.d(2),'18:00','19:00')) then raise exception 'TEST FAILED: no stamp suggested'; end if; end $$;
select pg_temp.act_as(pg_temp.u(9));
do $$ begin if pg_temp.ok(public.suggest_change('add','kent',null,'freestyle',pg_temp.d(2),'18:00','19:00')) then raise exception 'TEST FAILED: a 6-day-old stamp counted'; end if; end $$;
select pg_temp.act_as(pg_temp.u(10));
do $$ begin if pg_temp.ok(public.suggest_change('add','kent',null,'freestyle',pg_temp.d(2),'18:00','19:00')) then raise exception 'TEST FAILED: a one-day stamp counted'; end if; end $$;
reset role;
update public.rink_stamps set first_visit = pg_temp.d(-7) where user_id = pg_temp.u(9);
select pg_temp.act_as(pg_temp.u(9));
do $$ begin if not pg_temp.ok(public.suggest_change('add','kent',null,'public',pg_temp.d(30),'18:00','19:00')) then raise exception 'TEST FAILED: a 7-day-old stamp refused'; end if; end $$;

-- ---------- edges of a session: length, day, price ----------
select pg_temp.act_as(pg_temp.u(2));
do $$
declare i integer := 0; r jsonb;
begin
  -- refused: 29 min, 241 min, today-1, today+36, price -1, 20001
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(5),'10:00','10:29')) then raise exception 'TEST FAILED: 29 minutes'; end if;
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(5),'06:00','10:01')) then raise exception 'TEST FAILED: 4h01'; end if;
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(-1),'10:00','11:00')) then raise exception 'TEST FAILED: yesterday'; end if;
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(36),'10:00','11:00')) then raise exception 'TEST FAILED: 36 days ahead'; end if;
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(5),'10:00','11:00',-1)) then raise exception 'TEST FAILED: price -1'; end if;
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(5),'10:00','11:00',20001)) then raise exception 'TEST FAILED: price 20001'; end if;
  -- allowed: 30 min, 240 min, today, today+35, price 0, 20000
  if not pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(5),'10:00','10:30',0)) then raise exception 'TEST FAILED: 30 minutes'; end if;
  if not pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(5),'11:00','15:00',20000)) then raise exception 'TEST FAILED: 4 hours'; end if;
  if not pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(0),'20:00','21:00')) then raise exception 'TEST FAILED: today'; end if;
  if not pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(35),'10:00','11:00')) then raise exception 'TEST FAILED: 35 days ahead'; end if;
  -- that was 4 of 10; a note outside the list and a bad kind are refused
  if pg_temp.ok(public.suggest_change('add','kent',null,'stick',pg_temp.d(6),'10:00','11:00',null,'<b>x</b>')) then raise exception 'TEST FAILED: free-text note'; end if;
end $$;

-- ---------- 10 a day: the 10th goes, the 11th does not; a day later the count frees up ----------
do $$
declare i integer;
begin
  for i in 5..10 loop
    if not pg_temp.ok(public.suggest_change('add','bremerton',null,'adult',pg_temp.d(6),lpad((6+i)::text,2,'0')||':00',lpad((7+i)::text,2,'0')||':00')) then raise exception 'TEST FAILED: suggestion % refused', i; end if;
  end loop;
  if pg_temp.ok(public.suggest_change('add','bremerton',null,'adult',pg_temp.d(7),'06:00','07:00')) then raise exception 'TEST FAILED: the 11th suggestion in a day'; end if;
end $$;
reset role;
update public.session_changes set created_at = now() - interval '25 hours' where by_user = pg_temp.u(2);
select pg_temp.act_as(pg_temp.u(2));
do $$ begin if not pg_temp.ok(public.suggest_change('add','bremerton',null,'adult',pg_temp.d(7),'06:00','07:00')) then raise exception 'TEST FAILED: the limit didn''t free up after a day'; end if; end $$;

-- ---------- self confirmation, and the waiting list visible only to those who may ----------
do $$
declare id bigint := (public.my_ice(pg_temp.d(0),pg_temp.d(40)) -> 'waiting' -> 0 ->> 'id')::bigint;
begin
  if pg_temp.ok(public.confirm_change(id)) then raise exception 'TEST FAILED: confirmed own suggestion'; end if;
  perform set_config('t.w', id::text, false);
end $$;
select pg_temp.act_as(pg_temp.u(11));
do $$ begin if pg_temp.ok(public.confirm_change(current_setting('t.w')::bigint)) then raise exception 'TEST FAILED: non-stamp confirmed'; end if;
 if pg_temp.ok(public.report_change(current_setting('t.w')::bigint)) then raise exception 'TEST FAILED: non-stamp reported'; end if; end $$;
select pg_temp.act_as(pg_temp.u(3));
select public.confirm_change(current_setting('t.w')::bigint);
reset role;
do $$ begin
  if (select status from public.session_changes where id = current_setting('t.w')::bigint) <> 'live' then raise exception 'TEST FAILED: a stamp holder''s confirm didn''t go live'; end if;
  perform set_config('t.sid', (select session_id::text from public.session_changes where id = current_setting('t.w')::bigint), false);
  -- token awarded exactly once
  if (select count(*) from public.fresh_ice_earned where change_id = current_setting('t.w')::bigint) <> 1 then raise exception 'TEST FAILED: token count for a confirmed change'; end if;
end $$;
-- confirming a second time (already live) is refused and awards nothing more
select pg_temp.act_as(pg_temp.u(4));
do $$ begin if pg_temp.ok(public.confirm_change(current_setting('t.w')::bigint)) then raise exception 'TEST FAILED: confirmed a live change again'; end if; end $$;
reset role;
do $$ begin if (select count(*) from public.fresh_ice_earned where change_id = current_setting('t.w')::bigint) <> 1 then raise exception 'TEST FAILED: token awarded twice'; end if; end $$;

-- ---------- reports: one person 3 times is 1; 2 people is not enough; 3 undo; a coach alone undoes ----------
select pg_temp.act_as(pg_temp.u(5));
select public.report_change(current_setting('t.w')::bigint), public.report_change(current_setting('t.w')::bigint), public.report_change(current_setting('t.w')::bigint);
reset role;
do $$ begin if (select count(*) from public.change_reports where change_id = current_setting('t.w')::bigint) <> 1 then raise exception 'TEST FAILED: one skater''s 3 reports counted more than once'; end if; end $$;
reset role;
do $$ begin if (select status from public.session_changes where id = current_setting('t.w')::bigint) <> 'live' then raise exception 'TEST FAILED: one person reporting 3 times undid it'; end if; end $$;
select pg_temp.act_as(pg_temp.u(6));
select public.report_change(current_setting('t.w')::bigint);
reset role;
do $$ begin if (select status from public.session_changes where id = current_setting('t.w')::bigint) <> 'live' then raise exception 'TEST FAILED: 2 reports undid it'; end if; end $$;
select pg_temp.act_as(pg_temp.u(7));
select public.report_change(current_setting('t.w')::bigint);
reset role;
do $$ begin
  if (select status from public.session_changes where id = current_setting('t.w')::bigint) <> 'wrong' then raise exception 'TEST FAILED: 3 different reporters did not undo it'; end if;
  if exists (select 1 from public.fresh_ice_earned where change_id = current_setting('t.w')::bigint) then raise exception 'TEST FAILED: token kept for a change undone as wrong'; end if;
  if (select removed from public.shared_sessions where id = current_setting('t.sid')::uuid) is not true then raise exception 'TEST FAILED: the added session stayed'; end if;
end $$;
-- undo then redo: the same slot can be suggested again and goes live
select pg_temp.act_as(pg_temp.u(2));
do $$ begin if not pg_temp.ok(public.suggest_change('add','kent',null,'adult',pg_temp.d(8),'18:00','19:00')) then raise exception 'TEST FAILED: redo suggestion'; end if; end $$;
-- a coach alone undoes
select pg_temp.act_as(pg_temp.u(20));
select public.suggest_change('add','kent',null,'public',pg_temp.d(9),'18:00','19:00');
do $$
declare sid text := (select x ->> 'id' from jsonb_array_elements(public.shared_week(pg_temp.d(9),pg_temp.d(9))) x where x ->> 'start' = '18:00');
begin
  perform set_config('t.cs', sid, false);
  perform set_config('t.cc', public.my_ice(pg_temp.d(0),pg_temp.d(40)) -> 'recent' -> sid ->> 'id', false);
end $$;
select pg_temp.act_as(pg_temp.u(21));
do $$ begin if pg_temp.ok(public.undo_change(current_setting('t.cc')::bigint)) then raise exception 'TEST FAILED: a skater (no club) undid a coach''s change'; end if; end $$;
select pg_temp.act_as(pg_temp.u(20));
do $$ begin if not pg_temp.ok(public.undo_change(current_setting('t.cc')::bigint)) then raise exception 'TEST FAILED: a coach''s undo'; end if;
  if pg_temp.ok(public.undo_change(current_setting('t.cc')::bigint)) then raise exception 'TEST FAILED: undo twice'; end if; end $$;

-- ---------- cancels: 3 then the 4th refused, the coach is not limited ----------
select pg_temp.act_as(pg_temp.u(20));
select public.suggest_change('add','kent',null,'learn',pg_temp.d(10),lpad((6+i)::text,2,'0')||':00',lpad((7+i)::text,2,'0')||':00') from generate_series(1,5) i;
select pg_temp.act_as(pg_temp.u(4));
do $$
declare ids uuid[] := array(select (x ->> 'id')::uuid from jsonb_array_elements(public.shared_week(pg_temp.d(10),pg_temp.d(10))) x where x ->> 'kind' = 'learn' order by x ->> 'start'); i integer;
begin
  for i in 1..3 loop if not pg_temp.ok(public.suggest_change('cancel',null,ids[i])) then raise exception 'TEST FAILED: cancel % refused', i; end if; end loop;
  if pg_temp.ok(public.suggest_change('cancel',null,ids[4])) then raise exception 'TEST FAILED: the 4th cancel at one rink in a day'; end if;
  perform set_config('t.c4', ids[4]::text, false);
end $$;
select pg_temp.act_as(pg_temp.u(20));
do $$ begin if not pg_temp.ok(public.suggest_change('cancel',null,current_setting('t.c4')::uuid)) then raise exception 'TEST FAILED: a coach''s 4th cancel'; end if; end $$;

-- ---------- a past session cannot be moved or cancelled ----------
reset role;
insert into public.shared_sessions (rink_id, kind, day, start_time, end_time) values ('kent','public', pg_temp.d(-1), '10:00', '11:00') returning id \gset past_
select set_config('t.past', :'past_id', false);
select pg_temp.act_as(pg_temp.u(4));
do $$ begin
  if pg_temp.ok(public.suggest_change('move',null,current_setting('t.past')::uuid,'public',pg_temp.d(2),'10:00','11:00')) then raise exception 'TEST FAILED: moved a past session'; end if;
  if pg_temp.ok(public.suggest_change('cancel',null,current_setting('t.past')::uuid)) then raise exception 'TEST FAILED: cancelled a past session'; end if;
end $$;
select pg_temp.act_as(pg_temp.u(20));
do $$ begin if pg_temp.ok(public.pick_shared(current_setting('t.past')::uuid, true)) then raise exception 'TEST FAILED: picked a past session'; end if; end $$;

-- ---------- Fresh Ice: days, and the cap on XP ----------
reset role;
insert into public.fresh_ice_earned (user_id, change_id, at) select pg_temp.u(12), c.id, now() - interval '30 days' from (select id from public.session_changes limit 3) c;
select pg_temp.act_as(pg_temp.u(12));
do $$ begin
  if pg_temp.ok(public.use_fresh_ice(pg_temp.d(-1))) or pg_temp.ok(public.use_fresh_ice(pg_temp.d(8))) then raise exception 'TEST FAILED: token on a day out of range'; end if;
  if not pg_temp.ok(public.use_fresh_ice(pg_temp.d(7))) then raise exception 'TEST FAILED: token 7 days ahead'; end if;
  if pg_temp.ok(public.use_fresh_ice(pg_temp.d(7))) then raise exception 'TEST FAILED: two tokens on one day'; end if;
  if not pg_temp.ok(public.use_fresh_ice(pg_temp.d(0))) or not pg_temp.ok(public.use_fresh_ice(pg_temp.d(1))) then raise exception 'TEST FAILED: tokens 2 and 3'; end if;
  if pg_temp.ok(public.use_fresh_ice(pg_temp.d(2))) then raise exception 'TEST FAILED: a 4th token spent'; end if;
end $$;
-- at most 3 held: u13 holds 3, earns nothing more; at most 2 a week for u14
reset role;
insert into public.fresh_ice_earned (user_id, change_id, at) select pg_temp.u(13), c.id, now() - interval '30 days' from (select id from public.session_changes order by id limit 3) c;
select pg_temp.act_as(pg_temp.u(13));
select public.suggest_change('add','kent',null,'other',pg_temp.d(12),'18:00','19:00');
select pg_temp.act_as(pg_temp.u(5));
select public.confirm_change((select x ->> 'id' from jsonb_array_elements(public.my_ice(pg_temp.d(0),pg_temp.d(40)) -> 'waiting') x where x ->> 'kind' = 'other' and x ->> 'date' = pg_temp.d(12)::text)::bigint);
reset role;
do $$ begin if (select count(*) from public.fresh_ice_earned where user_id = pg_temp.u(13)) <> 3 then raise exception 'TEST FAILED: a 4th held token earned: %', (select count(*) from public.fresh_ice_earned where user_id = pg_temp.u(13)); end if; end $$;
-- weekly cap (3 of any kind since 0080): u14 has one from a new rink, and 3 changes confirmed by 3 different skaters
insert into public.double_earned (user_id, key) values (pg_temp.u(14), 'rink:kent');
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (pg_temp.u(14),'kent',current_date-10,2);
insert into public.stamp_second_days (user_id, rink_id) values (pg_temp.u(14),'kent');
select pg_temp.act_as(pg_temp.u(14));
select public.suggest_change('add','kent',null,'other',pg_temp.d(13),lpad((6+i)::text,2,'0')||':00',lpad((7+i)::text,2,'0')||':00') from generate_series(1,3) i;
do $$
declare ids bigint[] := array(select (x ->> 'id')::bigint from jsonb_array_elements(public.my_ice(pg_temp.d(0),pg_temp.d(40)) -> 'waiting') x where x ->> 'date' = pg_temp.d(13)::text order by 1);
begin perform set_config('t.ids', ids::text, false); end $$;
select pg_temp.act_as(pg_temp.u(5)); select public.confirm_change((current_setting('t.ids')::bigint[])[1]);
select pg_temp.act_as(pg_temp.u(6)); select public.confirm_change((current_setting('t.ids')::bigint[])[2]);
select pg_temp.act_as(pg_temp.u(7)); select public.confirm_change((current_setting('t.ids')::bigint[])[3]);
reset role;
do $$ begin
  if (select count(*) from public.session_changes where by_user = pg_temp.u(14) and status = 'live') <> 3 then raise exception 'TEST FAILED: 3 confirms'; end if;
  if (select count(*) from public.fresh_ice_earned where user_id = pg_temp.u(14)) <> 2 then raise exception 'TEST FAILED: tokens in one week should stop at 3 in all, got % here', (select count(*) from public.fresh_ice_earned where user_id = pg_temp.u(14)); end if;
end $$;
-- XP: a Fresh Ice day counts twice and stops at 600 (300 otherwise)
insert into public.practice_sessions (user_id, id, date, minutes, saved_at) select pg_temp.u(15), 'x' || i, pg_temp.d(-1), 60, now() from generate_series(1,12) i;
do $$
declare a int; b int; f int;
begin
  a := (public.progress_state(pg_temp.u(15), public.all_items(pg_temp.u(15))) -> 'days' -> 0 ->> 'xp')::int;
  if a is null or a > 300 then raise exception 'TEST FAILED: ordinary day XP % over 300', a; end if;
  insert into public.fresh_ice_days (user_id, day) values (pg_temp.u(15), pg_temp.d(-1));
  b := (public.progress_state(pg_temp.u(15), public.all_items(pg_temp.u(15))) -> 'days' -> 0 ->> 'xp')::int;
  if b <> least(600, 2 * (select sum(i.xp) from unnest(public.all_items(pg_temp.u(15))) i where i.day = pg_temp.d(-1) and i.eligible)) then raise exception 'TEST FAILED: Fresh Ice day XP % (ordinary %)', b, a; end if;
  if b > 600 then raise exception 'TEST FAILED: over 600'; end if;
end $$;

-- ---------- picks: 300 exactly, 301st refused; counts only from 3 others ----------
reset role;
insert into public.shared_sessions (rink_id, kind, day, start_time, end_time)
select 'kraken','public', pg_temp.d(14 + i / 30), make_time(6 + (i % 30) / 2, (i % 2) * 30, 0), make_time(6 + (i % 30) / 2, (i % 2) * 30, 0) + interval '30 minutes' from generate_series(0, 300) i;
insert into public.shared_picks (user_id, session_id) select pg_temp.u(16), id from public.shared_sessions where rink_id = 'kraken' order by day, start_time limit 299;
select set_config('t.free', (select array(select s.id from public.shared_sessions s where s.rink_id='kraken' and not exists (select 1 from public.shared_picks p where p.session_id = s.id) order by s.day, s.start_time limit 2))::text, false);
select pg_temp.act_as(pg_temp.u(16));
do $$
declare ids uuid[] := current_setting('t.free')::uuid[];
begin
  if not pg_temp.ok(public.pick_shared(ids[1], true)) then raise exception 'TEST FAILED: the 300th pick refused'; end if;
  if pg_temp.ok(public.pick_shared(ids[2], true)) then raise exception 'TEST FAILED: the 301st pick'; end if;
  perform public.pick_shared(ids[1], false);
  if not pg_temp.ok(public.pick_shared(ids[2], true)) then raise exception 'TEST FAILED: a pick after unpicking'; end if;
end $$;
reset role;
do $$ declare s uuid := (select id from public.shared_sessions where rink_id='kraken' order by day, start_time limit 1);
begin
  delete from public.shared_picks where session_id = s;
  insert into public.shared_picks (user_id, session_id) select pg_temp.u(i), s from generate_series(17,19) i;
  update public.profiles set count_me = true where id in (pg_temp.u(17), pg_temp.u(18));
  perform set_config('t.cs3', s::text, false);
end $$;
select pg_temp.act_as(pg_temp.u(21));
do $$ begin if public.my_ice(pg_temp.d(0),pg_temp.d(42)) -> 'counts' ? current_setting('t.cs3') then raise exception 'TEST FAILED: a count of 2 shown'; end if; end $$;
select pg_temp.act_as(pg_temp.u(19)); select public.set_count_me(true);
select pg_temp.act_as(pg_temp.u(21));
do $$ begin if (public.my_ice(pg_temp.d(0),pg_temp.d(42)) -> 'counts' ->> current_setting('t.cs3'))::int <> 3 then raise exception 'TEST FAILED: the count of exactly 3 not shown'; end if; end $$;
select pg_temp.act_as(pg_temp.u(19)); select public.set_count_me(false);
select pg_temp.act_as(pg_temp.u(21));
do $$ begin if public.my_ice(pg_temp.d(0),pg_temp.d(42)) -> 'counts' ? current_setting('t.cs3') then raise exception 'TEST FAILED: count stayed after count-me went off'; end if; end $$;

-- ---------- the off switch ----------
reset role;
update public.kill_switches set enabled = false where name = 'shared_updates';
select pg_temp.act_as(pg_temp.u(20));
do $$ begin
  if pg_temp.ok(public.suggest_change('add','kent',null,'public',pg_temp.d(20),'18:00','19:00')) then raise exception 'TEST FAILED: suggest with switch off'; end if;
  if pg_temp.ok(public.undo_change(1)) or pg_temp.ok(public.report_change(1)) or pg_temp.ok(public.confirm_change(1)) then raise exception 'TEST FAILED: a change action with switch off'; end if;
end $$;
reset role;
update public.kill_switches set enabled = true where name = 'shared_updates';

-- ---------- push: who may do what ----------
create function pg_temp.addr(n integer) returns text language sql as $$ select 'https://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds' || n $$;
select pg_temp.act_as(pg_temp.u(1));
select public.save_phone(pg_temp.addr(1), 'B' || repeat('A', 86), repeat('Q', 22));
select pg_temp.act_as(pg_temp.u(2));
do $$
declare f text;
begin
  perform public.forget_phone(pg_temp.addr(1));
  if not (public.phone_saved(pg_temp.addr(1)) ->> 'saved')::boolean is false then raise exception 'TEST FAILED: u2 sees u1''s phone as saved'; end if;
  foreach f in array array['push_due()','push_due_sharpen()','owner_phones()','forget_dead_phone(''x'')','tidy_logs()','spike_counts(null)','sharpen_check(null,null)'] loop
    begin
      execute 'select public.' || f;
      raise exception 'TEST FAILED: a skater ran %', f;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
do $$ begin if not exists (select 1 from public.push_phones where user_id = pg_temp.u(1)) then raise exception 'TEST FAILED: u2 forgot u1''s phone'; end if; end $$;
-- the cap: 10th push goes, 11th not; counted per flush
insert into public.push_sends (user_id, day, n) values (pg_temp.u(1), public.la_today(), 9);
insert into public.schedule_alerts (user_id, change_id, what) select pg_temp.u(1), (select min(id) from public.session_changes), 'live';
update public.schedule_alerts set pushed_at = now() where pushed_at is null and user_id <> pg_temp.u(1);
set role service_role;
do $$ begin if jsonb_array_length(public.push_due()) <> 1 then raise exception 'TEST FAILED: the 10th push of the day'; end if; end $$;
reset role;
insert into public.schedule_alerts (user_id, change_id, what) select pg_temp.u(1), (select min(id) from public.session_changes), 'undone';
set role service_role;
do $$ begin if jsonb_array_length(public.push_due()) <> 0 then raise exception 'TEST FAILED: the 11th push of the day'; end if; end $$;
reset role;
select 'sweep 12 edges passed' as result;
