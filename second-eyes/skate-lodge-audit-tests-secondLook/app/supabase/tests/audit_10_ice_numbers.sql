-- Audit 10: phase 5's numbers at the edge (ROADMAP "Phase 5's numbers"), checked in a real Postgres after every migration.
-- Every check here is expected to PASS. The bugs found are in audit_10_bug_*.sql, one file each, and those FAIL.
-- Made-up names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.u(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001a' || n)::uuid $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
-- a1..a9: adults with stamps that count. n1: no stamp. n2: a Bremerton stamp only. y1: a Kent stamp from one day only.
-- k1: a coach in an approved club. f1, f2: Fresh Ice XP. t1: 13 to 17 with a Kent stamp.
insert into auth.users (id, email)
select pg_temp.u(x), 'audit10.' || x || '@example.com'
from unnest(array['a001','a002','a003','a004','a005','a006','a007','a008','a009','b001','b002','c001','d001','e001','e002','f001']) x;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at)
select pg_temp.u(x), 'aud10_' || x, case when x = 'f001' then '13-17' else '18+' end, now() - interval '3 days'
from unnest(array['a001','a002','a003','a004','a005','a006','a007','a008','a009','b001','b002','c001','d001','e001','e002','f001']) x;
-- Stamps that count: a second day and a first visit at least a week ago (0019).
insert into public.rink_stamps (user_id, rink_id, first_visit, visits)
select pg_temp.u(x), r, current_date - 10, 2
from unnest(array['a001','a002','a003','a004','a005','a006','a007','a008','a009','f001']) x,
     unnest(array['kent','lynnwood','bellevue','everett','kraken','tacoma-twin']) r;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (pg_temp.u('b002'), 'bremerton', current_date - 10, 2);
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
-- y1 (c001): a Kent stamp with one day only, so it doesn't count yet.
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (pg_temp.u('c001'), 'kent', current_date - 10, 3);
insert into public.clubs (name, status) values ('Audit Ten FSC', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.u('d001'), 'coach' from public.clubs c where c.name = 'Audit Ten FSC';

-- ---------- a session lasts 30 minutes to 4 hours ----------
select pg_temp.act_as(pg_temp.u('a001'));
do $$
declare r jsonb;
begin
  r := public.suggest_change('add', 'lynnwood', null, 'freestyle', pg_temp.d(2), '18:00', '18:30');
  if not pg_temp.ok(r) then raise exception 'TEST FAILED: exactly 30 minutes was refused: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'freestyle', pg_temp.d(2), '19:00', '19:29');
  if pg_temp.ok(r) or r ->> 'why' !~ '30 minutes' then raise exception 'TEST FAILED: 29 minutes: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'public', pg_temp.d(2), '08:00', '12:00');
  if not pg_temp.ok(r) then raise exception 'TEST FAILED: exactly 4 hours was refused: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'public', pg_temp.d(2), '13:00', '17:01');
  if pg_temp.ok(r) or r ->> 'why' !~ '4 hours' then raise exception 'TEST FAILED: 4 hours and a minute: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'public', pg_temp.d(2), '23:00', '00:00');
  if pg_temp.ok(r) then raise exception 'TEST FAILED: a session ending at midnight wrapped round: %', r; end if;
end;
$$;

-- ---------- at most 5 weeks ahead, never in the past ----------
select pg_temp.act_as(pg_temp.u('a002'));
do $$
declare r jsonb;
begin
  r := public.suggest_change('add', 'lynnwood', null, 'adult', pg_temp.d(35), '10:00', '11:00');
  if not pg_temp.ok(r) then raise exception 'TEST FAILED: exactly 35 days ahead was refused: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'adult', pg_temp.d(36), '10:00', '11:00');
  if pg_temp.ok(r) or r ->> 'why' !~ '5 weeks' then raise exception 'TEST FAILED: 36 days ahead: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'adult', pg_temp.d(0), '22:00', '23:00');
  if not pg_temp.ok(r) then raise exception 'TEST FAILED: today was refused: %', r; end if;
  r := public.suggest_change('add', 'lynnwood', null, 'adult', pg_temp.d(-1), '10:00', '11:00');
  if pg_temp.ok(r) then raise exception 'TEST FAILED: yesterday was taken: %', r; end if;
end;
$$;

-- ---------- at most 10 suggestions a day per skater (the 10th goes, the 11th doesn't) ----------
select pg_temp.act_as(pg_temp.u('a003'));
do $$
declare i integer; r jsonb;
begin
  for i in 1..10 loop
    r := public.suggest_change('add', case when i <= 5 then 'bellevue' else 'everett' end, null, 'stick', pg_temp.d(3),
                               lpad((6 + i)::text, 2, '0') || ':00', lpad((7 + i)::text, 2, '0') || ':00');
    if not pg_temp.ok(r) then raise exception 'TEST FAILED: suggestion % of 10 refused: %', i, r; end if;
  end loop;
  r := public.suggest_change('add', 'kraken', null, 'stick', pg_temp.d(3), '20:00', '21:00');
  if pg_temp.ok(r) or r ->> 'why' !~ 'most suggestions' then raise exception 'TEST FAILED: an 11th suggestion in a day: %', r; end if;
end;
$$;

-- ---------- more than 3 cancellations at one rink in a day needs a coach ----------
select pg_temp.act_as(pg_temp.u('d001'));
do $$
declare i integer; r jsonb;
begin
  for i in 1..5 loop
    r := public.suggest_change('add', 'kraken', null, 'freestyle', pg_temp.d(4), lpad((6 + i)::text, 2, '0') || ':00', lpad((7 + i)::text, 2, '0') || ':00');
    if not (r ->> 'live')::boolean then raise exception 'TEST FAILED: the coach''s add % wasn''t live: %', i, r; end if;
  end loop;
end;
$$;
select pg_temp.act_as(pg_temp.u('a004'));
do $$
declare
  ids uuid[] := array(select (x ->> 'id')::uuid from jsonb_array_elements(public.shared_week(pg_temp.d(4), pg_temp.d(4))) x
                      where x ->> 'rink' = 'kraken' order by x ->> 'start');
  i integer; r jsonb;
begin
  if cardinality(ids) <> 5 then raise exception 'TEST FAILED: the coach''s 5 sessions: %', ids; end if;
  for i in 1..3 loop
    r := public.suggest_change('cancel', null, ids[i]);
    if not pg_temp.ok(r) then raise exception 'TEST FAILED: cancel % of 3 refused: %', i, r; end if;
  end loop;
  r := public.suggest_change('cancel', null, ids[4]);
  if pg_temp.ok(r) or r ->> 'why' !~ 'more than 3' then raise exception 'TEST FAILED: a 4th cancel at one rink: %', r; end if;
  perform set_config('t.k4', ids[4]::text, false);
end;
$$;
select pg_temp.act_as(pg_temp.u('d001'));
do $$
begin
  if not (public.suggest_change('cancel', null, current_setting('t.k4')::uuid) ->> 'live')::boolean then raise exception 'TEST FAILED: the coach couldn''t make the 4th cancel'; end if;
end;
$$;

-- ---------- who may suggest: a stamp that counts at that rink, or a coach ----------
do $$
declare who text; r jsonb;
begin
  foreach who in array array['b001', 'b002', 'c001'] loop
    perform pg_temp.act_as(pg_temp.u(who));
    r := public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(5), '06:00', '07:00');
    if pg_temp.ok(r) then raise exception 'TEST FAILED: % (no stamp that counts at Kent) suggested: %', who, r; end if;
  end loop;
end;
$$;

-- ---------- a suggestion at Kent: no confirming your own, then someone else confirms ----------
select pg_temp.act_as(pg_temp.u('a001'));
do $$
declare r jsonb; w jsonb;
begin
  r := public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00');
  if not pg_temp.ok(r) or (r ->> 'live')::boolean then raise exception 'TEST FAILED: the Kent suggestion: %', r; end if;
  select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'rink' = 'kent';
  perform set_config('t.add', w ->> 'id', false);
  if (w ->> 'may')::boolean or not (w ->> 'mine')::boolean then raise exception 'TEST FAILED: my own suggestion offered to me to confirm: %', w; end if;
  r := public.confirm_change((w ->> 'id')::bigint);
  if pg_temp.ok(r) or r ->> 'why' !~ 'Someone else' then raise exception 'TEST FAILED: confirmed my own suggestion: %', r; end if;
  r := public.report_change((w ->> 'id')::bigint);
  if pg_temp.ok(r) then raise exception 'TEST FAILED: turned down my own suggestion: %', r; end if;
end;
$$;
-- No stamp (n1), another rink's stamp (n2), a one-day stamp (y1): none may confirm or turn it down.
do $$
declare who text;
begin
  foreach who in array array['b001', 'b002', 'c001'] loop
    perform pg_temp.act_as(pg_temp.u(who));
    if pg_temp.ok(public.confirm_change(current_setting('t.add')::bigint)) then raise exception 'TEST FAILED: % confirmed', who; end if;
    if pg_temp.ok(public.report_change(current_setting('t.add')::bigint)) then raise exception 'TEST FAILED: % turned it down', who; end if;
  end loop;
end;
$$;
select pg_temp.act_as(pg_temp.u('a002'));
do $$
begin
  if not pg_temp.ok(public.confirm_change(current_setting('t.add')::bigint)) then raise exception 'TEST FAILED: a2''s confirm'; end if;
  if pg_temp.ok(public.confirm_change(current_setting('t.add')::bigint)) then raise exception 'TEST FAILED: the same change confirmed twice'; end if;
  perform set_config('t.sid', (select x ->> 'id' from jsonb_array_elements(public.shared_week(pg_temp.d(2), pg_temp.d(2))) x
                               where x ->> 'rink' = 'kent' and x ->> 'start' = '18:00'), false);
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.fresh_ice_earned where change_id = current_setting('t.add')::bigint) <> 1 then
    raise exception 'TEST FAILED: the Fresh Ice token for one change was given % times',
      (select count(*) from public.fresh_ice_earned where change_id = current_setting('t.add')::bigint);
  end if;
end;
$$;

-- ---------- "N skaters picked this": shown from 3 others who count themselves, never 2 ----------
do $$
declare who text;
begin
  foreach who in array array['a005', 'a006'] loop
    perform pg_temp.act_as(pg_temp.u(who));
    perform public.pick_shared(current_setting('t.sid')::uuid, true);
    perform public.set_count_me(true);
  end loop;
end;
$$;
select pg_temp.act_as(pg_temp.u('b001'));
do $$
begin
  if public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ? current_setting('t.sid') then raise exception 'TEST FAILED: a count of 2 was shown'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('a007'));
select public.pick_shared(current_setting('t.sid')::uuid, true), public.set_count_me(true);
select pg_temp.act_as(pg_temp.u('b001'));
do $$
begin
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ->> current_setting('t.sid'))::int is distinct from 3 then
    raise exception 'TEST FAILED: a count of exactly 3 wasn''t shown: %', public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts';
  end if;
end;
$$;
-- The 13 to 17 picker (f001) is never counted.
select pg_temp.act_as(pg_temp.u('f001'));
do $$
begin
  perform public.pick_shared(current_setting('t.sid')::uuid, true);
  if pg_temp.ok(public.set_count_me(true)) then raise exception 'TEST FAILED: 13 to 17 counted'; end if;
end;
$$;

-- ---------- a move goes live; "This is wrong": the same skater 3 times is one report, 3 different skaters undo it ----------
select pg_temp.act_as(pg_temp.u('a001'));
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '19:00', '20:00');
select pg_temp.act_as(pg_temp.u('a008'));
do $$
declare w jsonb;
begin
  select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  perform set_config('t.move', w ->> 'id', false);
  if not pg_temp.ok(public.confirm_change((w ->> 'id')::bigint)) then raise exception 'TEST FAILED: a8''s confirm of the move'; end if;
end;
$$;
create function pg_temp.start_now() returns text language sql as $$
  select x ->> 'start' from jsonb_array_elements(public.shared_week(pg_temp.d(2), pg_temp.d(2))) x where x ->> 'id' = current_setting('t.sid') $$;
select pg_temp.act_as(pg_temp.u('a005'));
do $$
declare r jsonb; i integer;
begin
  for i in 1..3 loop
    r := public.report_change(current_setting('t.move')::bigint);
    if not pg_temp.ok(r) or r ->> 'done' <> 'counted' then raise exception 'TEST FAILED: report % by the same skater: %', i, r; end if;
  end loop;
  if pg_temp.start_now() <> '19:00' then raise exception 'TEST FAILED: one skater reporting 3 times undid the move'; end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.change_reports where change_id = current_setting('t.move')::bigint) <> 1 then raise exception 'TEST FAILED: one skater''s 3 reports were kept as more than one'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('a006'));
do $$
begin
  if public.report_change(current_setting('t.move')::bigint) ->> 'done' <> 'counted' then raise exception 'TEST FAILED: the 2nd different report'; end if;
  if pg_temp.start_now() <> '19:00' then raise exception 'TEST FAILED: 2 reports undid the move'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('a007'));
do $$
begin
  if public.report_change(current_setting('t.move')::bigint) ->> 'done' <> 'undone' then raise exception 'TEST FAILED: the 3rd different report didn''t undo it'; end if;
  if pg_temp.start_now() <> '18:00' then raise exception 'TEST FAILED: after 3 reports the session starts at %', pg_temp.start_now(); end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.fresh_ice_earned where change_id = current_setting('t.move')::bigint) then raise exception 'TEST FAILED: a token kept for a change undone as wrong'; end if;
  if (select status from public.session_changes where id = current_setting('t.move')::bigint) <> 'wrong' then raise exception 'TEST FAILED: not marked wrong'; end if;
end;
$$;

-- ---------- one coach's "This is wrong" is enough ----------
select pg_temp.act_as(pg_temp.u('a002'));
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '17:00', '18:00');
select pg_temp.act_as(pg_temp.u('a009'));
do $$
declare w jsonb;
begin
  select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  perform set_config('t.move2', w ->> 'id', false);
  if not pg_temp.ok(public.confirm_change((w ->> 'id')::bigint)) then raise exception 'TEST FAILED: a9''s confirm'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('d001'));
do $$
begin
  if public.report_change(current_setting('t.move2')::bigint) ->> 'done' <> 'undone' then raise exception 'TEST FAILED: one coach''s report didn''t undo it'; end if;
  if pg_temp.start_now() <> '18:00' then raise exception 'TEST FAILED: after the coach''s report it starts at %', pg_temp.start_now(); end if;
end;
$$;

-- ---------- undo, then the same change again ----------
select pg_temp.act_as(pg_temp.u('a004'));
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '20:00', '21:00');
select pg_temp.act_as(pg_temp.u('a003'));
do $$
declare w jsonb;
begin
  select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  perform set_config('t.m3', w ->> 'id', false);
  if not pg_temp.ok(public.confirm_change((w ->> 'id')::bigint)) then raise exception 'TEST FAILED: a3''s confirm'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('d001'));
do $$
begin
  if not pg_temp.ok(public.undo_change(current_setting('t.m3')::bigint)) then raise exception 'TEST FAILED: the coach''s undo'; end if;
  if pg_temp.start_now() <> '18:00' then raise exception 'TEST FAILED: the undo left it at %', pg_temp.start_now(); end if;
  if pg_temp.ok(public.undo_change(current_setting('t.m3')::bigint)) then raise exception 'TEST FAILED: the same change undone twice'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('a004'));
do $$
begin
  if not pg_temp.ok(public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '20:00', '21:00')) then
    raise exception 'TEST FAILED: the same move couldn''t be suggested again after the undo';
  end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('a005'));
do $$
declare w jsonb;
begin
  select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  perform set_config('t.m4', w ->> 'id', false);
  if not pg_temp.ok(public.confirm_change((w ->> 'id')::bigint)) then raise exception 'TEST FAILED: the redo''s confirm'; end if;
  if pg_temp.start_now() <> '20:00' then raise exception 'TEST FAILED: the redo left it at %', pg_temp.start_now(); end if;
end;
$$;
-- The picker who didn't take part (a6) heard all three: live, undone, live again.
select pg_temp.act_as(pg_temp.u('a006'));
do $$
declare keys text[] := array(select x ->> 'key' from jsonb_array_elements(public.my_inbox() -> 'items') x);
begin
  if not keys @> array['ice:live:' || current_setting('t.m3'), 'ice:undone:' || current_setting('t.m3'), 'ice:live:' || current_setting('t.m4')] then
    raise exception 'TEST FAILED: the picker''s alerts for undo and redo: %', keys;
  end if;
end;
$$;

-- ---------- Fresh Ice tokens: at most 2 a week, hold at most 3 ----------
-- a9 suggests three changes at Tacoma this week, each confirmed by someone different: the third earns nothing.
select pg_temp.act_as(pg_temp.u('d001'));
do $$
declare i integer;
begin
  for i in 1..3 loop perform public.suggest_change('add', 'tacoma-twin', null, 'public', pg_temp.d(6), lpad((8 + i)::text, 2, '0') || ':00', lpad((9 + i)::text, 2, '0') || ':00'); end loop;
end;
$$;
do $$
declare
  ids uuid[];
  conf text[] := array['a006', 'a007', 'a008'];
  i integer; w jsonb;
begin
  perform pg_temp.act_as(pg_temp.u('a009'));
  ids := array(select (x ->> 'id')::uuid from jsonb_array_elements(public.shared_week(pg_temp.d(6), pg_temp.d(6))) x where x ->> 'rink' = 'tacoma-twin' order by x ->> 'start');
  for i in 1..3 loop
    perform pg_temp.act_as(pg_temp.u('a009'));
    if not pg_temp.ok(public.suggest_change('cancel', null, ids[i], null, null, null, null, null, 'holiday')) then raise exception 'TEST FAILED: a9''s cancel %', i; end if;
    perform pg_temp.act_as(pg_temp.u(conf[i]));
    select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = ids[i]::text;
    if not pg_temp.ok(public.confirm_change((w ->> 'id')::bigint)) then raise exception 'TEST FAILED: the confirm of a9''s cancel %', i; end if;
  end loop;
  perform pg_temp.act_as(pg_temp.u('a009'));
  if (public.my_fresh_ice() ->> 'this_week')::int <> 2 or (public.my_fresh_ice() ->> 'held')::int <> 2 then
    raise exception 'TEST FAILED: 3 confirmed changes in a week gave %', public.my_fresh_ice();
  end if;
end;
$$;
-- Holding 3: a8 already holds 2 from earlier weeks and earns a 3rd; with 3 held, a 4th isn't given.
reset role;
insert into public.fresh_ice_earned (user_id, change_id, at)
select pg_temp.u('a008'), c.id, now() - interval '20 days' from public.session_changes c where c.rink_id = 'kraken' order by c.id limit 2;
select pg_temp.act_as(pg_temp.u('d001'));
select public.suggest_change('add', 'tacoma-twin', null, 'adult', pg_temp.d(6), '19:00', '20:00'), public.suggest_change('add', 'tacoma-twin', null, 'adult', pg_temp.d(6), '20:00', '21:00');
do $$
declare
  ids uuid[];
  conf text[] := array['a002', 'a003'];
  i integer; w jsonb;
begin
  perform pg_temp.act_as(pg_temp.u('a008'));
  ids := array(select (x ->> 'id')::uuid from jsonb_array_elements(public.shared_week(pg_temp.d(6), pg_temp.d(6))) x
               where x ->> 'rink' = 'tacoma-twin' and x ->> 'kind' = 'adult' order by x ->> 'start');
  for i in 1..2 loop
    perform pg_temp.act_as(pg_temp.u('a008'));
    if not pg_temp.ok(public.suggest_change('cancel', null, ids[i])) then raise exception 'TEST FAILED: a8''s cancel %', i; end if;
    perform pg_temp.act_as(pg_temp.u(conf[i]));
    select x into w from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = ids[i]::text;
    if not pg_temp.ok(public.confirm_change((w ->> 'id')::bigint)) then raise exception 'TEST FAILED: the confirm of a8''s cancel %', i; end if;
    perform pg_temp.act_as(pg_temp.u('a008'));
    if (public.my_fresh_ice() ->> 'held')::int <> 3 then raise exception 'TEST FAILED: after change % a8 holds %', i, public.my_fresh_ice(); end if;
  end loop;
end;
$$;

-- ---------- Fresh Ice day: practice counts twice, the limit is 600 (exactly 300 raw makes 600; more stays 600) ----------
reset role;
insert into public.weekly_goals (user_id, from_week, goal) values
  (pg_temp.u('e001'), date_trunc('week', pg_temp.d(0))::date, 7), (pg_temp.u('e002'), date_trunc('week', pg_temp.d(0))::date, 7);
insert into public.fresh_ice_days (user_id, day) values (pg_temp.u('e001'), pg_temp.d(0));
do $$
declare who text;
begin
  foreach who in array array['e001', 'e002'] loop
    perform pg_temp.act_as(pg_temp.u(who));
    -- 140 + 140 + 20 = 300 XP.
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('fa', pg_temp.d(0), 120, now()), ('fb', pg_temp.d(0), 120, now()), ('fc', pg_temp.d(0), 0, now());
  end loop;
end;
$$;
create function pg_temp.today_xp(who text) returns integer language sql as $$
  select (public.progress_state(pg_temp.u(who), public.all_items(pg_temp.u(who))) ->> 'today')::int $$;
reset role;
do $$
begin
  if pg_temp.today_xp('e001') <> 600 then raise exception 'TEST FAILED: 300 XP of practice on a Fresh Ice day made %', pg_temp.today_xp('e001'); end if;
  if pg_temp.today_xp('e002') <> 300 then raise exception 'TEST FAILED: 300 XP on an ordinary day made %', pg_temp.today_xp('e002'); end if;
  if (public.progress_state(pg_temp.u('e001'), public.all_items(pg_temp.u('e001'))) ->> 'cap')::int <> 600 then raise exception 'TEST FAILED: the Fresh Ice cap'; end if;
end;
$$;
do $$
declare who text;
begin
  foreach who in array array['e001', 'e002'] loop
    perform pg_temp.act_as(pg_temp.u(who));
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('fd', pg_temp.d(0), 0, now());
  end loop;
end;
$$;
reset role;
do $$
begin
  if pg_temp.today_xp('e001') <> 600 then raise exception 'TEST FAILED: 320 XP on a Fresh Ice day made %, not the 600 limit', pg_temp.today_xp('e001'); end if;
  if pg_temp.today_xp('e002') <> 300 then raise exception 'TEST FAILED: 320 XP on an ordinary day made %', pg_temp.today_xp('e002'); end if;
end;
$$;

-- ---------- the off switch ----------
update public.kill_switches set enabled = false where name = 'shared_updates';
select pg_temp.act_as(pg_temp.u('a001'));
select public.pick_shared(current_setting('t.sid')::uuid, true);
do $$
declare r jsonb;
begin
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) ->> 'on')::boolean then raise exception 'TEST FAILED: my_ice says on with the switch off'; end if;
  r := public.suggest_change('add', 'kent', null, 'adult', pg_temp.d(5), '06:00', '07:00');
  if pg_temp.ok(r) or r ->> 'why' !~ 'switched off' then raise exception 'TEST FAILED: a suggestion with the switch off: %', r; end if;
  r := public.report_change(current_setting('t.m4')::bigint);
  if pg_temp.ok(r) then raise exception 'TEST FAILED: a report with the switch off: %', r; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('d001'));
do $$
declare r jsonb;
begin
  r := public.suggest_change('cancel', null, current_setting('t.sid')::uuid);
  if pg_temp.ok(r) then raise exception 'TEST FAILED: a coach''s change with the switch off: %', r; end if;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'shared_updates';

select 'audit 10: all phase 5 number checks passed' as result;
