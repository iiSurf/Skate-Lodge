-- Tries the XP rules in a real Postgres (CI runs it after passport.sql). Every number below is worked out by hand from the
-- rules the owner approved (ROADMAP.md, Decided, 2026-11-29). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  end if;
end;
$$;

-- Two made-up skaters; the first made their account 10 days ago.
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'xp.one@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'xp.two@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'xp_one', '18+', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000000a2', 'xp_two', '18+', now());
-- A check-in at Kent, as check_in would leave it.
insert into public.checkins (user_id, rink_id) values ('00000000-0000-0000-0000-0000000000a1', 'kent');

-- ---------- the first skater's sessions ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
begin
  -- From before the account: history only. The phone's own "checked in" and "first synced" are overwritten.
  insert into public.practice_sessions (id, date, minutes, saved_at, checked_in, first_synced_at) values ('old', t - 20, 60, now() - interval '20 days', true, '2000-01-01');
  insert into public.practice_entries (session_id, position, skill_id, landed, stars) values ('old', 0, 'pre-free-skate.waltz-jump', 1, 0);
  insert into public.practice_entries (session_id, position, skill_id, stars) values ('old', 1, 'pre-free-skate.spin', 3);
  -- Today: 60 minutes; the waltz jump 3 of 5 against a target of 3 of 5 (met; not a first, it landed before); the spin at
  -- 4 stars against a target of 4 (met; a personal best over 3; newly Solid).
  -- 20 + 60 + 2 x 5 + 2 x 10 + 10 + 25 = 145.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('today1', t, 60, now());
  insert into public.practice_entries (session_id, position, skill_id, landed, fell, target_landed, target_of) values ('today1', 0, 'pre-free-skate.waltz-jump', 3, 2, 3, 5);
  insert into public.practice_entries (session_id, position, skill_id, stars, target_stars) values ('today1', 1, 'pre-free-skate.spin', 4, 4);
  -- Today at Kent, checked in: (20 + 30) x 1.5 = 75.
  insert into public.practice_sessions (id, date, minutes, rink_id, saved_at) values ('here', t, 30, 'kent', now());
  -- Today, claiming a check-in at Bremerton that never happened: 20 + 10 = 30, not x 1.5.
  insert into public.practice_sessions (id, date, minutes, rink_id, saved_at, checked_in) values ('cheat', t, 10, 'bremerton', now(), true);
  -- Today again: 20 + 60 = 80. With the goal ring (30) the day comes to 360, past the 300 limit.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('more', t, 60, now());
  -- Five days ago, typed in only now: earns nothing.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('late', t - 5, 60, now());
  -- Dated three days ahead: earns nothing.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('ahead', t + 3, 60, now());
  -- Jump Lab, yesterday: a first landed salchow (5 + 50) and another (5) = 60.
  insert into public.jump_results (id, jump, level, tried, outcome, saved_at, filmed_at) values
    ('j1', 'salchow', 1, 1, 'landed', now(), now() - interval '1 day'),
    ('j2', 'salchow', 1, 1, 'landed', now(), now() - interval '1 day' + interval '1 minute');
end;
$$;

reset role;
do $$
begin
  if (select first_synced_at from public.practice_sessions where id = 'old') < now() - interval '1 minute' then raise exception 'TEST FAILED: the phone set first_synced_at'; end if;
  if (select checked_in from public.practice_sessions where id = 'cheat') then raise exception 'TEST FAILED: the phone set checked_in'; end if;
  if not (select checked_in from public.practice_sessions where id = 'here') then raise exception 'TEST FAILED: a session at the rink checked in at wasn''t marked'; end if;
  if (select checked_in from public.practice_sessions where id = 'old') then raise exception 'TEST FAILED: an old session was marked checked in'; end if;
end;
$$;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
do $$
declare p jsonb;
begin
  p := public.my_progress('today1');
  if (p #>> '{session,xp}')::int <> 145 or not (p #>> '{session,eligible}')::boolean then raise exception 'TEST FAILED: today1 gave %', p -> 'session'; end if;
  if (p #>> '{session,parts,pbs}')::int <> 1 or (p #>> '{session,parts,solids}')::int <> 1 or (p #>> '{session,parts,firsts}')::int <> 0 or (p #>> '{session,parts,targets}')::int <> 2 then
    raise exception 'TEST FAILED: today1''s parts were %', p #> '{session,parts}';
  end if;
  p := public.my_progress('here');
  if (p #>> '{session,xp}')::int <> 75 then raise exception 'TEST FAILED: a checked-in session gave %', p -> 'session'; end if;
  p := public.my_progress('cheat');
  if (p #>> '{session,xp}')::int <> 30 then raise exception 'TEST FAILED: a claimed check-in counted: %', p -> 'session'; end if;
  p := public.my_progress('old');
  if (p #>> '{session,eligible}')::boolean or (p #>> '{session,counted}')::int <> 0 then raise exception 'TEST FAILED: a session from before the account earned: %', p -> 'session'; end if;
  p := public.my_progress('late');
  if (p #>> '{session,eligible}')::boolean then raise exception 'TEST FAILED: a session typed in 5 days later earned'; end if;
  p := public.my_progress('ahead');
  if (p #>> '{session,eligible}')::boolean then raise exception 'TEST FAILED: a session dated ahead earned'; end if;
  -- The day: 145 + 75 + 30 + 80 + the ring's 30 = 360, so 300 count, and "more" counts 80 - 60 = 20.
  p := public.my_progress('more');
  if (p ->> 'today')::int <> 300 then raise exception 'TEST FAILED: today counted % (the limit is 300)', p ->> 'today'; end if;
  if not (p #>> '{session,capped}')::boolean or (p #>> '{session,counted}')::int <> 20 or not (p #>> '{session,ring_closed}')::boolean then raise exception 'TEST FAILED: "more" gave %', p -> 'session'; end if;
  -- Total: today 300 + yesterday's Jump Lab 60 = 360: level 1 (100), level 2 (150), so level 3 with 110 of 200.
  if (p ->> 'total')::int <> 360 or (p ->> 'level')::int <> 3 or (p ->> 'into')::int <> 110 or (p ->> 'need')::int <> 200 then
    raise exception 'TEST FAILED: total %, level %, % of %', p ->> 'total', p ->> 'level', p ->> 'into', p ->> 'need';
  end if;
  if (p #>> '{week,sessions}')::int <> 4 or not (p #>> '{week,met}')::boolean or (p ->> 'streak')::int < 1 or (p ->> 'freezes')::int <> 2 then
    raise exception 'TEST FAILED: the week was %, streak %, freezes %', p -> 'week', p ->> 'streak', p ->> 'freezes';
  end if;
  -- The goal ring is the skater's own, from 1 to 7.
  begin
    insert into public.skater_settings (weekly_goal) values (9);
    raise exception 'TEST FAILED: a goal of 9 sessions a week was kept';
  exception when check_violation then null;
  end;
  insert into public.skater_settings (weekly_goal) values (5);
  p := public.my_progress();
  if (p ->> 'goal')::int <> 5 or (p #>> '{week,met}')::boolean then raise exception 'TEST FAILED: a goal of 5 gave %', p -> 'week'; end if;
  begin
    perform public.xp_items('00000000-0000-0000-0000-0000000000a2');
    raise exception 'TEST FAILED: a skater could work out someone else''s XP';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- the second skater sees none of it ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
do $$
declare p jsonb;
begin
  p := public.my_progress('today1');
  if (p ->> 'total')::int <> 0 or p -> 'session' <> 'null'::jsonb then raise exception 'TEST FAILED: one skater saw another''s XP: %', p; end if;
  if (select count(*) from public.skater_settings) <> 0 then raise exception 'TEST FAILED: one skater saw another''s goal'; end if;
end;
$$;

-- ---------- without two-step sign-in, or as a visitor: nothing ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal1');
do $$
begin
  perform public.my_progress();
  raise exception 'TEST FAILED: XP without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as(null);
do $$
begin
  perform public.my_progress();
  raise exception 'TEST FAILED: a visitor asked for XP';
exception when insufficient_privilege then null;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules: %', (select string_agg(table_name, ', ') from public.tables_without_rules()); end if;
end;
$$;

select 'all XP checks passed' as result;
