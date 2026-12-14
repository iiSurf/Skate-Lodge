-- Checks the fixes from the security review of phase 5 (0018) in a real Postgres. CI runs it after ice.sql. Made-up names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
-- The session under test, as the week shows it (day 3 also holds ice.sql's sessions).
create function pg_temp.it() returns jsonb language sql as $$
  select x from jsonb_array_elements(public.shared_week(pg_temp.d(3), pg_temp.d(3))) x where x ->> 'id' = current_setting('t.sid') $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000911', 'fix.p@example.com'), ('00000000-0000-0000-0000-000000000912', 'fix.q@example.com'),
  ('00000000-0000-0000-0000-000000000913', 'fix.r@example.com'), ('00000000-0000-0000-0000-000000000914', 'fix.k@example.com'),
  ('00000000-0000-0000-0000-000000000915', 'fix.s1@example.com'), ('00000000-0000-0000-0000-000000000916', 'fix.s2@example.com'),
  ('00000000-0000-0000-0000-000000000917', 'fix.s3@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000911', 'fx_pia_pivot', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000912', 'fx_quin_quad', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000913', 'fx_rae_rocker', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000914', 'fx_kit_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000915', 'fx_sol_spiral', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000916', 'fx_sky_spread', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000917', 'fx_sam_sitspin', '18+', now() - interval '3 days');
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select u::uuid, 'kraken', current_date - 10, 2 from unnest(array[
  '00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000912', '00000000-0000-0000-0000-000000000913']) u;
-- A stamp counts for schedule changes only with a second day and a first visit a week ago (0019).
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
insert into public.clubs (name, status) values ('Fix Test FSC', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, '00000000-0000-0000-0000-000000000914', 'coach' from public.clubs c where c.name = 'Fix Test FSC';

-- A session at Kraken, 6 to 7 pm in three days: P adds it, Q confirms.
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
select public.suggest_change('add', 'kraken', null, 'freestyle', pg_temp.d(3), '18:00', '19:00');
select pg_temp.act_as('00000000-0000-0000-0000-000000000912');
do $$
declare w jsonb := public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting';
declare r jsonb;
begin
  select x into r from jsonb_array_elements(w) x where x ->> 'rink' = 'kraken';
  if not (public.confirm_change((r ->> 'id')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: Q''s confirm'; end if;
  perform set_config('t.sid', (select x ->> 'id' from jsonb_array_elements(public.shared_week(pg_temp.d(3), pg_temp.d(3))) x where x ->> 'rink' = 'kraken'), false);
end;
$$;

-- ---------- 1. "It reached N skaters" only counts skaters who count themselves, and only from 3 ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000915');
select public.pick_shared(current_setting('t.sid')::uuid, true), public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000916');
select public.pick_shared(current_setting('t.sid')::uuid, true), public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000917');
select public.pick_shared(current_setting('t.sid')::uuid, true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000914');
do $$
declare k jsonb;
begin
  if not (public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(3), '19:00', '20:00') ->> 'live')::boolean then
    raise exception 'TEST FAILED: the coach''s move';
  end if;
  perform set_config('t.x', public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'recent' -> current_setting('t.sid') ->> 'id', false);
  select x into k from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'key' = 'kept:' || current_setting('t.x');
  if k is null then raise exception 'TEST FAILED: the coach wasn''t told: %', public.my_inbox(); end if;
  if k ->> 'detail' ~ 'reached' then raise exception 'TEST FAILED: a reach under 3 (or of skaters not counting themselves) was shown: %', k; end if;
  -- A coach's own change isn't a Rink Keeper change: nobody else confirmed it.
  if exists (select 1 from jsonb_array_elements(public.my_badges()) b where b ->> 'id' = 'keeper-1' and b ->> 'earned' is not null) then
    raise exception 'TEST FAILED: Rink Keeper for a change nobody else confirmed';
  end if;
end;
$$;

-- ---------- 2. counts never count the one asking, and only today onwards ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000917');
select public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000915');
do $$
begin
  -- S1, S2, S3 counted: S1 sees 2 others, so nothing.
  if public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ? current_setting('t.sid') then raise exception 'TEST FAILED: my own pick made a count of 3'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000913');
select public.pick_shared(current_setting('t.sid')::uuid, true), public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000915');
do $$
begin
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ->> current_setting('t.sid'))::int <> 3 then raise exception 'TEST FAILED: S1''s count of others: %', public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts'; end if;
  if public.my_ice(pg_temp.d(-30), pg_temp.d(-1)) -> 'counts' <> '{}'::jsonb then raise exception 'TEST FAILED: counts for past days'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
do $$
begin
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ->> current_setting('t.sid'))::int <> 4 then raise exception 'TEST FAILED: P''s count: %', public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts'; end if;
end;
$$;

-- ---------- 3. an undo turns down what was waiting on the undone version ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(3), '20:00', '21:00');
select pg_temp.act_as('00000000-0000-0000-0000-000000000914');
do $$
begin
  if not (public.undo_change(current_setting('t.x')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: the coach''s undo'; end if;
end;
$$;
reset role;
do $$
begin
  if (select ended_by from public.session_changes where id = current_setting('t.x')::bigint) <> '00000000-0000-0000-0000-000000000914' then
    raise exception 'TEST FAILED: who undid it wasn''t kept';
  end if;
  if exists (select 1 from public.session_changes where session_id = current_setting('t.sid')::uuid and status = 'waiting') then
    raise exception 'TEST FAILED: P''s suggestion still waits after the undo';
  end if;
  perform set_config('t.back', public.when_words(pg_temp.d(3), '18:00', '19:00'), false);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000915');
do $$
declare i jsonb;
begin
  if pg_temp.it() ->> 'start' <> '18:00' then raise exception 'TEST FAILED: the undo'; end if;
  -- 4. "Back as it was" says the time it went back to.
  select x into i from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'key' = 'ice:undone:' || current_setting('t.x');
  if i is null or position(current_setting('t.back') in i ->> 'detail') = 0 then raise exception 'TEST FAILED: the undo alert said %, not %', i, current_setting('t.back'); end if;
end;
$$;

-- ---------- 5. turning a suggestion down is kept and counted ----------
-- It takes two skaters with the stamp, or one coach or club admin (the owner, 2026-12-13: "Two skaters"; 0047). Before
-- 0047 one stamp holder turned it down alone, which this section tested.
select pg_temp.act_as('00000000-0000-0000-0000-000000000912');
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(3), '17:00', '18:00');
select pg_temp.act_as('00000000-0000-0000-0000-000000000913');
do $$
declare r jsonb;
begin
  select x into r from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  if (public.report_change((r ->> 'id')::bigint) ->> 'done') <> 'counted' then raise exception 'TEST FAILED: one skater alone turned it down'; end if;
  perform set_config('t.declined', r ->> 'id', false);
end;
$$;
reset role;
do $$
begin
  if (select status from public.session_changes where id = current_setting('t.declined')::bigint) <> 'waiting' then
    raise exception 'TEST FAILED: one skater''s "this is wrong" ended a waiting suggestion';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
do $$
begin
  if (public.report_change(current_setting('t.declined')::bigint) ->> 'done') <> 'declined' then raise exception 'TEST FAILED: two skaters didn''t turn it down'; end if;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.change_reports where change_id = current_setting('t.declined')::bigint and user_id = '00000000-0000-0000-0000-000000000913') then
    raise exception 'TEST FAILED: turning a suggestion down left no record';
  end if;
  if (select status from public.session_changes where id = current_setting('t.declined')::bigint) <> 'declined' then
    raise exception 'TEST FAILED: the turned-down suggestion isn''t declined';
  end if;
end;
$$;
-- A coach turns one down alone.
select pg_temp.act_as('00000000-0000-0000-0000-000000000912');
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(3), '16:00', '17:00');
select pg_temp.act_as('00000000-0000-0000-0000-000000000914');
do $$
declare r jsonb;
begin
  select x into r from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  if r is null then raise exception 'TEST FAILED: the second suggestion isn''t waiting'; end if;
  if (public.report_change((r ->> 'id')::bigint) ->> 'done') <> 'declined' then raise exception 'TEST FAILED: a coach alone couldn''t turn it down'; end if;
end;
$$;

-- ---------- 6. a suggestion waits at most 3 days ----------
reset role;
insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, before, by_user, created_at)
select 'kraken', s.id, 'cancel', s.kind, s.day, s.start_time, s.end_time, public.session_json(s), '00000000-0000-0000-0000-000000000912', now() - interval '4 days'
from public.shared_sessions s where s.id = current_setting('t.sid')::uuid;
select pg_temp.act_as('00000000-0000-0000-0000-000000000915');
do $$
begin
  if (pg_temp.it() ->> 'waiting')::boolean then raise exception 'TEST FAILED: a 4-day-old suggestion still says "may have changed"'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
do $$
begin
  -- The old one doesn't block a new suggestion.
  if not (public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(3), '18:30', '19:30') ->> 'ok')::boolean then
    raise exception 'TEST FAILED: an expired suggestion blocked a new one';
  end if;
end;
$$;

-- ---------- 7. the 300-pick limit holds ----------
reset role;
insert into public.shared_sessions (rink_id, kind, day, start_time, end_time)
select 'kraken', 'public', pg_temp.d(10 + i / 20), make_time(6 + i % 20 / 2, (i % 2) * 30, 0), make_time(6 + i % 20 / 2, (i % 2) * 30, 0) + interval '30 minutes'
from generate_series(0, 300) i;
insert into public.shared_picks (user_id, session_id)
select '00000000-0000-0000-0000-000000000916', s.id from public.shared_sessions s where s.rink_id = 'kraken' and s.kind = 'public' order by s.day, s.start_time limit 299;
select pg_temp.act_as('00000000-0000-0000-0000-000000000916');
do $$
declare last uuid;
begin
  -- S2 has 300 (299 and the first session); one more is refused.
  select (x ->> 'id')::uuid into last from jsonb_array_elements(public.shared_week(pg_temp.d(25), pg_temp.d(25))) x order by x ->> 'start' desc limit 1;
  if last is null then raise exception 'TEST FAILED: no session to pick on day 25'; end if;
  if (public.pick_shared(last, true) ->> 'ok')::boolean then raise exception 'TEST FAILED: a 301st pick'; end if;
end;
$$;

-- ---------- 8. reports follow the off switch ----------
reset role;
update public.kill_switches set enabled = false where name = 'shared_updates';
select pg_temp.act_as('00000000-0000-0000-0000-000000000913');
do $$
declare r jsonb;
begin
  select x into r from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x where x ->> 'session' = current_setting('t.sid');
  if r is null then raise exception 'TEST FAILED: P''s new suggestion isn''t waiting'; end if;
  if (public.report_change((r ->> 'id')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a report with the switch off'; end if;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'shared_updates';

-- The helpers stay off limits.
select pg_temp.act_as('00000000-0000-0000-0000-000000000914');
do $$
begin
  begin
    perform public.forget_old_picks();
    raise exception 'TEST FAILED: a skater ran the clean-up';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.revert_change(1, 'undone', auth.uid());
    raise exception 'TEST FAILED: a skater called revert_change';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select 'all ice fix checks passed' as result;
