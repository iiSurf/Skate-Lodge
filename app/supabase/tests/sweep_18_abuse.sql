-- Sweep 18 (abuse, rate limits, resource use). Each DO block reports on its own; run WITHOUT ON_ERROR_STOP so every
-- "BUG:" block shows. Blocks named BUG fail today. Made-up data only. Takes about a minute.
\set ON_ERROR_STOP 0

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  end if;
end; $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000018001', 'sw18.big@example.com'), ('00000000-0000-0000-0000-000000018002', 'sw18.friend@example.com'),
  ('00000000-0000-0000-0000-000000018003', 'sw18.coach@example.com'), ('00000000-0000-0000-0000-000000018004', 'sw18.victim@example.com'),
  ('00000000-0000-0000-0000-000000018005', 'sw18.filler@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000018001', 'sw18_big', '18+', now() - interval '700 days'),
  ('00000000-0000-0000-0000-000000018002', 'sw18_friend', '18+', now() - interval '700 days'),
  ('00000000-0000-0000-0000-000000018003', 'sw18_coach', '18+', now() - interval '700 days'),
  ('00000000-0000-0000-0000-000000018004', 'sw18_victim', '18+', now() - interval '700 days'),
  ('00000000-0000-0000-0000-000000018005', 'sw18_filler', '18+', now() - interval '700 days');

-- Maximum history for the friend: 5000 sessions (1000-char notes, 4 on each of the last 28 days' worth), 20000 entries, 2000 jumps.
set session_replication_role = replica;
insert into public.practice_sessions (user_id, id, date, minutes, rink_id, rink_name, note, saved_at, before_account, first_synced_at, checked_in)
select '00000000-0000-0000-0000-000000018002', 's' || g, public.la_today() - 1 - (g % 27), 60, 'kent', 'Kent', repeat('n', 1000), now(), false, now(), false from generate_series(1, 5000) g;
insert into public.practice_entries (user_id, session_id, position, skill_id, landed, stars)
select '00000000-0000-0000-0000-000000018002', 's' || g, p, 'skill-' || ((g * 4 + p) % 124), 1, 3 from generate_series(1, 5000) g, generate_series(0, 3) p;
insert into public.jump_results (user_id, id, jump, level, tried, outcome, filmed_at, saved_at, first_synced_at)
select '00000000-0000-0000-0000-000000018002', 'j' || g, 'waltz', 1, 1, 'landed', now() - (g % 600 || ' days')::interval, now(), now() - (g % 600 || ' days')::interval from generate_series(1, 2000) g;
-- A filler account sitting 2000 entries under the cap, for the trigger-cost block.
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at) select '00000000-0000-0000-0000-000000018005', 'f' || g, public.la_today(), 10, now(), now() from generate_series(1, 5000) g;
insert into public.practice_entries (user_id, session_id, position, skill_id, landed) select '00000000-0000-0000-0000-000000018005', 'f' || g, p, 'skill-' || ((g * 4 + p) % 124), 1 from generate_series(1, 4500) g, generate_series(0, 3) p;
insert into public.friends (a, b) values ('00000000-0000-0000-0000-000000018001', '00000000-0000-0000-0000-000000018002');
reset session_replication_role;
insert into public.clubs (name, status, asked_by) values ('Sweep18 Club', 'approved', '00000000-0000-0000-0000-000000018003');
insert into public.club_members (club_id, user_id, role)
  select c.id, u.id, u.r from (select id from public.clubs where name = 'Sweep18 Club') c, (values ('00000000-0000-0000-0000-000000018003'::uuid, 'coach'), ('00000000-0000-0000-0000-000000018002'::uuid, 'skater')) u(id, r);
insert into public.coach_links (coach, student, club_id) select '00000000-0000-0000-0000-000000018003', '00000000-0000-0000-0000-000000018002', id from public.clubs where name = 'Sweep18 Club';
insert into public.coach_shares (student, coach, sessions, skills, landed, homework, notes) values ('00000000-0000-0000-0000-000000018002', '00000000-0000-0000-0000-000000018003', true, true, true, true, true);
analyze;

-- PASSING: one my_progress call on the maximum allowed history stays under a second.
select pg_temp.act_as('00000000-0000-0000-0000-000000018002');
do $$ declare t timestamptz := clock_timestamp(); begin
  perform public.my_progress(null);
  if clock_timestamp() - t > interval '1 second' then raise exception 'TEST FAILED: my_progress took % on maximum history', clock_timestamp() - t; end if;
  raise notice 'ok: my_progress with maximum history took %', clock_timestamp() - t;
end $$;

-- BUG: a friend's profile (friend_profile) runs the friend's whole-history XP work on every call, with no limit.
-- One skater can call it as often as they like against a friend with maximum history (about 0.3 s of database time each).
select pg_temp.act_as('00000000-0000-0000-0000-000000018001');
do $$ declare t timestamptz := clock_timestamp(); r jsonb; refused boolean := false; begin
  for i in 1..30 loop
    r := public.friend_profile('sw18_friend');
    if r ->> 'ok' is distinct from 'true' then refused := true; exit; end if;
  end loop;
  if not refused then
    raise exception 'TEST FAILED: BUG: friend_profile answered 30 calls in a row (% in total) with no limit, each one working through the friend''s whole history', clock_timestamp() - t;
  end if;
end $$;

-- BUG: same for the coach: coach_view has no limit and its answer grows with the student's notes: with notes shared, a student
-- with 5000 sessions in 28 days makes the coach's answer several megabytes.
select pg_temp.act_as('00000000-0000-0000-0000-000000018003');
do $$ declare n integer; begin
  n := length(public.coach_view('sw18_friend')::text);
  if n > 1000000 then raise exception 'TEST FAILED: BUG: coach_view answered % bytes for one student (the coach''s phone must hold and draw it)', n; end if;
end $$;

-- BUG: the cap check on practice_entries counts the whole account for every new row (under_the_limit, 0021), so one request
-- with 500 new rows on an account 500 under the cap holds the database for seconds (and a bigger batch for the statement timeout).
select pg_temp.act_as('00000000-0000-0000-0000-000000018005');
do $$ declare t timestamptz := clock_timestamp(); begin
  delete from public.practice_entries where session_id in (select 'f' || g from generate_series(1, 500) g);
  t := clock_timestamp();
  insert into public.practice_entries (session_id, position, skill_id, landed) select 'f' || g, p, 'skill-' || ((g * 4 + p) % 124), 1 from generate_series(1, 500) g, generate_series(0, 3) p;
  if clock_timestamp() - t > interval '1 second' then
    raise exception 'TEST FAILED: BUG: inserting 2000 entries into an account near its cap took % in one statement', clock_timestamp() - t;
  end if;
end $$;

-- BUG: pending friend requests to one skater are unbounded and my_friends returns every one (no LIMIT).
reset role;
do $$ begin
  set session_replication_role = replica;
  insert into auth.users (id, email) select ('00000000-0000-0001-0000-' || lpad(g::text, 12, '0'))::uuid, 'sw18.flood' || g || '@example.com' from generate_series(1, 3000) g;
  insert into public.profiles (id, username, age_band) select ('00000000-0000-0001-0000-' || lpad(g::text, 12, '0'))::uuid, 'flood_' || g, '18+' from generate_series(1, 3000) g;
  insert into public.friend_requests (from_id, to_id) select ('00000000-0000-0001-0000-' || lpad(g::text, 12, '0'))::uuid, '00000000-0000-0000-0000-000000018004' from generate_series(1, 3000) g;
  reset session_replication_role;
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-000000018004');
do $$ declare n integer; begin
  n := jsonb_array_length(public.my_friends() -> 'asked_me');
  if n > 200 then raise exception 'TEST FAILED: BUG: my_friends returns all % pending requests (no cap on requests a skater can receive, none expire)', n; end if;
end $$;

-- BUG: anonymous check_invite has no limit: 3000 guesses in one go are all answered (invite codes are 48 bits, so this is
-- only a cost issue, but nothing slows a loop, and every call is a database read).
select pg_temp.act_as(null);
do $$ declare ans text; n integer := 0; begin
  for i in 1..3000 loop ans := public.check_invite('GUESS' || i, 'x@example.com'); n := n + 1; end loop;
  if n = 3000 then raise exception 'TEST FAILED: BUG: anonymous check_invite answered % guesses with no limit', n; end if;
end $$;

-- BUG: the daily-limit table gets a row per skater per kind per day, kept only while that skater calls again or the job
-- runs (tidy_logs). safety_try is skater-only: anon cannot call it (PASSING check below).
select pg_temp.act_as(null);
do $$ begin
  begin perform public.safety_try('ask', 1); raise exception 'TEST FAILED: anon ran safety_try';
  exception when insufficient_privilege then null; end;
end $$;
