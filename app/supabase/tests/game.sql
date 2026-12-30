-- Tries the rest of phase 3's game in a real Postgres (CI runs it after reports.sql): off-ice work, challenges, badges,
-- the inbox and the look a level unlocks. Every number is worked out by hand. Made-up emails and names only.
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

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000002a1', 'game.one@example.com'), ('00000000-0000-0000-0000-0000000002a2', 'game.two@example.com'), ('00000000-0000-0000-0000-0000000002a3', 'game.three@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000002a1', 'game_one', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-0000000002a2', 'game_two', '13-17', now()),
  ('00000000-0000-0000-0000-0000000002a3', 'game_three', '18+', now() - interval '20 days');

-- ---------- logging off-ice work: only through log_off_ice, inside its limits ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a1');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if (public.log_off_ice(t, 'juggling', 20) ->> 'ok')::boolean then raise exception 'TEST FAILED: an unknown kind was logged'; end if;
  if (public.log_off_ice(t - 5, 'stretching', 20) ->> 'ok')::boolean then raise exception 'TEST FAILED: off-ice 5 days ago was logged'; end if;
  if (public.log_off_ice(t + 2, 'stretching', 20) ->> 'ok')::boolean then raise exception 'TEST FAILED: off-ice 2 days ahead was logged'; end if;
  if (public.log_off_ice(t, 'strength', 0) ->> 'ok')::boolean then raise exception 'TEST FAILED: 0 minutes of strength was logged'; end if;
  if not (public.log_off_ice(t, 'stretching', 20) ->> 'ok')::boolean then raise exception 'TEST FAILED: a good off-ice log was refused'; end if;
  if not (public.log_off_ice(t - 1, 'rest', 0) ->> 'ok')::boolean then raise exception 'TEST FAILED: a rest day was refused'; end if;
  if (public.log_off_ice(t - 1, 'rest', 0) ->> 'ok')::boolean then raise exception 'TEST FAILED: two rest days on one day'; end if;
  for n in 1..5 loop perform public.log_off_ice(t, 'cardio', 10); end loop;
  if (public.log_off_ice(t, 'balance', 10) ->> 'ok')::boolean then raise exception 'TEST FAILED: a 7th log on one day'; end if;
  begin
    insert into public.office_logs (day, kind, minutes) values (t, 'jumps', 30);
    raise exception 'TEST FAILED: a skater wrote an off-ice log by hand';
  exception when insufficient_privilege then null;
  end;
end;
$$;
-- Start clean for the counting checks.
reset role;
delete from public.office_logs;

-- ---------- last week, off the ice only: the goal ring closes from one log a day and at most two rest days ----------
-- Monday: stretching and strength (one day, one count); Tuesday, Wednesday, Thursday: rest (only two count) = 3 of 3.
do $$
declare lw date := date_trunc('week', (now() at time zone 'America/Los_Angeles')::date)::date - 7;
begin
  insert into public.office_logs (user_id, day, kind, minutes) values
    ('00000000-0000-0000-0000-0000000002a1', lw, 'stretching', 20), ('00000000-0000-0000-0000-0000000002a1', lw, 'strength', 20),
    ('00000000-0000-0000-0000-0000000002a1', lw + 1, 'rest', 0), ('00000000-0000-0000-0000-0000000002a1', lw + 2, 'rest', 0),
    ('00000000-0000-0000-0000-0000000002a1', lw + 3, 'rest', 0);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a1');
do $$
declare p jsonb := public.my_progress();
begin
  if not (p #>> '{last_week,met}')::boolean or (p #>> '{last_week,off_ice}')::int <> 3 or (p #>> '{last_week,sessions}')::int <> 0 then
    raise exception 'TEST FAILED: last week''s ring from off-ice was %', p -> 'last_week';
  end if;
  if (p ->> 'total')::int <> 30 then raise exception 'TEST FAILED: the ring alone should give 30, gave %', p ->> 'total'; end if;
end;
$$;
-- Removing Monday's second log changes nothing: a day counts once.
reset role;
delete from public.office_logs where kind = 'strength';
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a1');
do $$
begin
  if not (public.my_progress() #>> '{last_week,met}')::boolean then raise exception 'TEST FAILED: removing a same-day log changed the ring'; end if;
end;
$$;

-- ---------- a challenge done last week: 25 XP on the day it was done ----------
reset role;
do $$
declare lw date := date_trunc('week', (now() at time zone 'America/Los_Angeles')::date)::date - 7;
declare c record;
begin
  select * into c from public.week_challenges('00000000-0000-0000-0000-0000000002a1', lw) limit 1;
  -- Every kind on Friday, Saturday and Sunday: both challenges are done whichever two the week has, on Saturday (with
  -- Monday's stretching, a 3-day challenge's third day is Saturday too).
  insert into public.office_logs (user_id, day, kind, minutes)
    select '00000000-0000-0000-0000-0000000002a1', lw + n, k, 15 from generate_series(4, 6) n, unnest(array['stretching', 'strength', 'jumps', 'balance', 'cardio']) k;
  if not exists (select 1 from public.challenge_items('00000000-0000-0000-0000-0000000002a1') i where i.ref = to_char(lw, 'YYYY-MM-DD') || ':' || c.code and i.xp = 25 and i.day = lw + 5) then
    raise exception 'TEST FAILED: the challenge % wasn''t done on day %', c.code, c.target;
  end if;
  if (select count(*) from public.week_challenges('00000000-0000-0000-0000-0000000002a1', lw)) <> 2 then raise exception 'TEST FAILED: a week doesn''t have 2 challenges'; end if;
  if (select count(*) from public.challenge_items('00000000-0000-0000-0000-0000000002a1')) <> 2 then raise exception 'TEST FAILED: both challenges should be done'; end if;
  -- Remember how many were done, for the totals below.
  perform set_config('test.challenges', (select count(*) from public.challenge_items('00000000-0000-0000-0000-0000000002a1'))::text, false);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a1');
do $$
declare p jsonb := public.my_challenges();
begin
  if jsonb_array_length(p) <> 2 or (p -> 0 ->> 'xp')::int <> 25 then raise exception 'TEST FAILED: this week''s challenges were %', p; end if;
  if (public.my_progress() ->> 'total')::int < 55 then raise exception 'TEST FAILED: the challenge''s 25 XP is missing'; end if;
end;
$$;

-- ---------- badges, the inbox, and marking it read ----------
insert into public.practice_sessions (id, date, minutes, saved_at, note) values ('g1', (now() at time zone 'America/Los_Angeles')::date, 0, now(), 'skated');
do $$
declare b jsonb := public.my_badges();
declare i jsonb;
begin
  if jsonb_array_length(b) <> 51 then raise exception 'TEST FAILED: % badges, not 51', jsonb_array_length(b); end if;
  if (select x ->> 'earned' from jsonb_array_elements(b) x where x ->> 'id' = 'first-session') is null then raise exception 'TEST FAILED: first session not earned'; end if;
  if (select (x ->> 'progress')::int from jsonb_array_elements(b) x where x ->> 'id' = 'sessions-5') <> 1 then raise exception 'TEST FAILED: sessions-5 progress'; end if;
  if (select x ->> 'earned' from jsonb_array_elements(b) x where x ->> 'id' = 'office-1') is null then raise exception 'TEST FAILED: off-ice badge not earned'; end if;
  i := public.my_inbox();
  if (i ->> 'unread')::int < 3 or not exists (select 1 from jsonb_array_elements(i -> 'items') x where x ->> 'key' = 'badge:first-session' and (x ->> 'new')::boolean) then
    raise exception 'TEST FAILED: the inbox was %', i;
  end if;
  -- Marking only what was shown leaves the rest new.
  perform public.mark_inbox_read(array['badge:first-session', 'not:a-real-key']);
  if (public.my_inbox() ->> 'unread')::int <> (i ->> 'unread')::int - 1 then raise exception 'TEST FAILED: marking one item marked %', (i ->> 'unread')::int - (public.my_inbox() ->> 'unread')::int; end if;
  if exists (select 1 from public.inbox_read where key = 'not:a-real-key') then raise exception 'TEST FAILED: a key the server didn''t list was kept'; end if;
  perform public.mark_inbox_read();
  if (public.my_inbox() ->> 'unread')::int <> 0 then raise exception 'TEST FAILED: mark read left something unread'; end if;
  -- A skater can read their own marks (for Download everything), never write them.
  if (select count(*) from public.inbox_read) = 0 then raise exception 'TEST FAILED: a skater can''t read their own read marks'; end if;
  begin
    insert into public.inbox_read (key) values ('badge:x');
    raise exception 'TEST FAILED: a skater wrote a read mark by hand';
  exception when insufficient_privilege then null;
  end;
  -- The replay's inner functions are not for skaters to call.
  begin perform public.progress_state('00000000-0000-0000-0000-0000000002a2', '{}'); raise exception 'TEST FAILED: progress_state was callable'; exception when insufficient_privilege then null; end;
  begin perform public.all_items('00000000-0000-0000-0000-0000000002a2'); raise exception 'TEST FAILED: all_items was callable'; exception when insufficient_privilege then null; end;
  begin perform public.inbox_items('00000000-0000-0000-0000-0000000002a2'); raise exception 'TEST FAILED: inbox_items was callable'; exception when insufficient_privilege then null; end;
  begin perform public.challenge_items('00000000-0000-0000-0000-0000000002a2'); raise exception 'TEST FAILED: challenge_items was callable'; exception when insufficient_privilege then null; end;
end;
$$;
-- Four more sessions today: 5 sessions (Getting regular) and a level. Today: 5 x 20 + this week's ring 30 = 130; last week:
-- ring 30 + 25 for each challenge done (1 or 2). Total 185 or 210: level 2 either way.
insert into public.practice_sessions (id, date, minutes, saved_at, note)
  select 'g' || n, (now() at time zone 'America/Los_Angeles')::date, 0, now(), 'skated' from generate_series(2, 5) n;
do $$
declare i jsonb := public.my_inbox();
declare p jsonb := public.my_progress();
begin
  if (p ->> 'total')::int <> 160 + 25 * current_setting('test.challenges')::int or (p ->> 'level')::int <> 2 or (p ->> 'into')::int <> (p ->> 'total')::int - 100 then
    raise exception 'TEST FAILED: total %, level %, into %', p ->> 'total', p ->> 'level', p ->> 'into';
  end if;
  if not exists (select 1 from jsonb_array_elements(i -> 'items') x where x ->> 'key' = 'badge:sessions-5' and (x ->> 'new')::boolean) then raise exception 'TEST FAILED: the new badge isn''t new in the inbox'; end if;
  if not exists (select 1 from jsonb_array_elements(i -> 'items') x where x ->> 'key' = 'level:2') then raise exception 'TEST FAILED: level 2 isn''t in the inbox'; end if;
  if exists (select 1 from jsonb_array_elements(i -> 'items') x where x ->> 'key' = 'badge:first-session' and (x ->> 'new')::boolean) then raise exception 'TEST FAILED: a read item came back as new'; end if;
end;
$$;

-- ---------- the look: only what the level has unlocked ----------
do $$
begin
  if not (public.set_look('#9fd3f5', null) ->> 'ok')::boolean then raise exception 'TEST FAILED: level 2''s colour was refused'; end if;
  if (public.set_look('#a33b72', null) ->> 'ok')::boolean then raise exception 'TEST FAILED: level 3''s colour at level 2'; end if;
  if (public.set_look(null, 'Edge seeker') ->> 'ok')::boolean then raise exception 'TEST FAILED: level 6''s title at level 2'; end if;
  if (public.set_look('#123456', null) ->> 'ok')::boolean then raise exception 'TEST FAILED: a colour that isn''t a reward'; end if;
  if (select avatar_colour from public.profiles where id = '00000000-0000-0000-0000-0000000002a1') <> '#9fd3f5' then raise exception 'TEST FAILED: the colour wasn''t kept'; end if;
  begin
    update public.profiles set title = 'Lodge legend';
    raise exception 'TEST FAILED: a skater set a title by hand';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- the ring never closes on rest alone; a new goal starts next week once the week has off-ice work ----------
reset role;
do $$
declare lw date := date_trunc('week', (now() at time zone 'America/Los_Angeles')::date)::date - 7;
begin
  insert into public.weekly_goals (user_id, from_week, goal) values ('00000000-0000-0000-0000-0000000002a3', lw, 2);
  insert into public.office_logs (user_id, day, kind, minutes) values
    ('00000000-0000-0000-0000-0000000002a3', lw, 'rest', 0), ('00000000-0000-0000-0000-0000000002a3', lw + 1, 'rest', 0);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a3');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
declare r jsonb;
begin
  if (public.my_progress() #>> '{last_week,met}')::boolean then raise exception 'TEST FAILED: a goal of 2 closed on two rest days'; end if;
  -- Off-ice work this week, then a new goal: it starts next week.
  if not (public.log_off_ice(t, 'rest', 0) ->> 'ok')::boolean then raise exception 'TEST FAILED: a rest day today was refused'; end if;
  r := public.set_weekly_goal(1);
  if (r ->> 'from_week')::date <> date_trunc('week', t)::date + 7 then raise exception 'TEST FAILED: a goal set after off-ice work this week started %', r ->> 'from_week'; end if;
end;
$$;
reset role;
insert into public.office_logs (user_id, day, kind, minutes) values ('00000000-0000-0000-0000-0000000002a3', date_trunc('week', (now() at time zone 'America/Los_Angeles')::date)::date - 5, 'strength', 20);
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a3');
do $$
begin
  if not (public.my_progress() #>> '{last_week,met}')::boolean then raise exception 'TEST FAILED: one strength day and one rest day didn''t close a goal of 2'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a2');
do $$
begin
  if (public.log_off_ice((now() at time zone 'America/Los_Angeles')::date - 1, 'stretching', 20) ->> 'ok')::boolean then raise exception 'TEST FAILED: off-ice from before the account was logged'; end if;
end;
$$;

-- ---------- another skater, a password-only sign-in, and a visitor: nothing ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a2');
do $$
begin
  if (select count(*) from public.office_logs) <> 0 then raise exception 'TEST FAILED: one skater sees another''s off-ice'; end if;
  if (public.my_inbox() ->> 'unread')::int <> 0 then raise exception 'TEST FAILED: a new skater''s inbox isn''t empty'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000002a1', 'aal1');
do $$
begin
  begin perform public.my_badges(); raise exception 'TEST FAILED: badges without two-step'; exception when insufficient_privilege then null; end;
  begin perform public.log_off_ice(current_date, 'cardio', 10); raise exception 'TEST FAILED: off-ice without two-step'; exception when insufficient_privilege then null; end;
  begin perform public.set_look(null, null); raise exception 'TEST FAILED: look without two-step'; exception when insufficient_privilege then null; end;
end;
$$;
reset role;
select pg_temp.act_as(null);
do $$
begin
  begin perform public.my_inbox(); raise exception 'TEST FAILED: a visitor read an inbox'; exception when insufficient_privilege then null; end;
  begin perform public.badges_for('00000000-0000-0000-0000-0000000002a1', '{}', '{}'); raise exception 'TEST FAILED: a visitor called badges_for'; exception when insufficient_privilege then null; end;
  if (select count(*) from public.level_rewards) <> 71 then raise exception 'TEST FAILED: level rewards aren''t public, or not 2 to 50'; end if;
end;
$$;

-- ---------- deleting the account takes it all ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000002a1';
do $$
begin
  if exists (select 1 from public.office_logs where user_id = '00000000-0000-0000-0000-0000000002a1') then raise exception 'TEST FAILED: off-ice stayed'; end if;
  if exists (select 1 from public.inbox_read where user_id = '00000000-0000-0000-0000-0000000002a1') then raise exception 'TEST FAILED: inbox_read stayed'; end if;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules: %', (select string_agg(table_name, ', ') from public.tables_without_rules()); end if;
end;
$$;

select 'all game checks passed' as result;
