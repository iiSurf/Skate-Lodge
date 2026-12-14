-- Audit 06: checks that PASS today, for behaviour with no test yet: the daily limit across many sessions and calls, the
-- level arithmetic at its edges, nobody earning for or reading another skater, and freezes across week boundaries.
-- Made-up emails and names only.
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
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000691', 'audit06.cap@example.com'),
  ('00000000-0000-0000-0000-000000000692', 'audit06.other@example.com'),
  ('00000000-0000-0000-0000-000000000693', 'audit06.freeze1@example.com'),
  ('00000000-0000-0000-0000-000000000694', 'audit06.freeze2@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000691', 'audit06_cap', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000692', 'audit06_other', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000693', 'audit06_fr1', '18+', now() - interval '35 days'),
  ('00000000-0000-0000-0000-000000000694', 'audit06_fr2', '18+', now() - interval '35 days');

-- ---------- the daily limit holds over many sessions sent one by one ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000691');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
  p jsonb;
begin
  for i in 1..5 loop
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('c' || i, t, 120, now());
    p := public.my_progress('c' || i);
    if (p ->> 'today')::int > 300 then raise exception 'TEST FAILED: today went past 300: %', p ->> 'today'; end if;
  end loop;
  -- 5 x 140 + the ring's 30, all today: 300. 300 XP is level 3 with 50 into it (100 + 150 spent), 200 needed.
  if (p ->> 'today')::int <> 300 or (p ->> 'total')::int <> 300 then raise exception 'TEST FAILED: today %, total %', p ->> 'today', p ->> 'total'; end if;
  if (p ->> 'level')::int <> 3 or (p ->> 'into')::int <> 50 or (p ->> 'need')::int <> 200 then raise exception 'TEST FAILED: level arithmetic %', p; end if;
  if (p #>> '{session,added}')::int <> 0 or not (p #>> '{session,capped}')::boolean then raise exception 'TEST FAILED: the fifth session at the limit gave %', p -> 'session'; end if;
end;
$$;

-- ---------- nobody earns for, or reads, another skater ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000692');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
begin
  begin
    insert into public.practice_sessions (user_id, id, date, minutes, saved_at) values ('00000000-0000-0000-0000-000000000691', 'gift', t, 60, now());
    raise exception 'TEST FAILED: a skater saved a session into another account';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.jump_results (user_id, id, jump, level, tried, outcome, saved_at) values ('00000000-0000-0000-0000-000000000691', 'gift', 'axel', 1, 1, 'landed', now());
    raise exception 'TEST FAILED: a skater saved a jump into another account';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.xp_items('00000000-0000-0000-0000-000000000691');
    raise exception 'TEST FAILED: xp_items was callable for another skater';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.badges_for('00000000-0000-0000-0000-000000000691', '{}', '{}');
    raise exception 'TEST FAILED: badges_for was callable';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.fresh_ice_days;
    raise exception 'TEST FAILED: fresh_ice_days was readable';
  exception when insufficient_privilege then null;
  end;
  if (public.my_progress() ->> 'total')::int <> 0 then raise exception 'TEST FAILED: another skater''s XP showed up'; end if;
  if exists (select 1 from public.practice_sessions) then raise exception 'TEST FAILED: another skater''s sessions were readable'; end if;
  if exists (select 1 from public.weekly_goals) or exists (select 1 from public.office_logs) then raise exception 'TEST FAILED: another skater''s goals or logs were readable'; end if;
end;
$$;

-- ---------- freezes across week boundaries (goal 1 a week, set by hand from the first week) ----------
reset role;
insert into public.weekly_goals (user_id, from_week, goal)
select u, date_trunc('week', (now() at time zone 'America/Los_Angeles')::date - 35)::date, 1
from unnest(array['00000000-0000-0000-0000-000000000693', '00000000-0000-0000-0000-000000000694']::uuid[]) u;
-- Skater 1: 4 and 3 weeks ago met, 2 weeks ago missed (a freeze), last week met: streak 3, 1 freeze left.
-- Skater 2: 4 weeks ago met, then three missed weeks: two freezes, then the streak ends.
set session_replication_role = replica;
do $$
declare w date := date_trunc('week', (now() at time zone 'America/Los_Angeles')::date)::date;
begin
  insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at) values
    ('00000000-0000-0000-0000-000000000693', 'w4', w - 28 + 2, 30, now(), ((w - 28 + 2) + time '12:00') at time zone 'America/Los_Angeles'),
    ('00000000-0000-0000-0000-000000000693', 'w3', w - 21 + 6, 30, now(), ((w - 21 + 6) + time '12:00') at time zone 'America/Los_Angeles'),
    ('00000000-0000-0000-0000-000000000693', 'w1', w - 7, 30, now(), ((w - 7) + time '12:00') at time zone 'America/Los_Angeles'),
    ('00000000-0000-0000-0000-000000000694', 'w4', w - 28 + 2, 30, now(), ((w - 28 + 2) + time '12:00') at time zone 'America/Los_Angeles');
end;
$$;
set session_replication_role = origin;
select pg_temp.act_as('00000000-0000-0000-0000-000000000693');
do $$
declare p jsonb := public.my_progress();
begin
  if (p ->> 'streak')::int <> 3 or (p ->> 'freezes')::int <> 1 then raise exception 'TEST FAILED: skater 1 streak %, freezes %', p ->> 'streak', p ->> 'freezes'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000694');
do $$
declare p jsonb := public.my_progress();
begin
  if (p ->> 'streak')::int <> 0 or (p ->> 'freezes')::int <> 0 then raise exception 'TEST FAILED: skater 2 streak %, freezes %', p ->> 'streak', p ->> 'freezes'; end if;
end;
$$;
reset role;
select 'audit_06_game_checks: all passed' as result;
