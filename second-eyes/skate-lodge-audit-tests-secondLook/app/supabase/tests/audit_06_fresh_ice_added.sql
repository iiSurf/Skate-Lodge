-- Audit 06 (BUG): on a Fresh Ice day the kiss and cry is told the wrong "added". 0017 doubles a Fresh Ice day's XP (up to
-- 600, ROADMAP Decided, phase 5's numbers) inside progress_state, but my_progress (0010, never updated) still works out a
-- session's "added" and "capped" with 300 and without the doubling. Expected to FAIL until fixed.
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
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006c1', 'audit06.fresh@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000006c1', 'audit06_fresh', '18+', now() - interval '10 days');
-- Today is a Fresh Ice day (as use_fresh_ice would leave it).
insert into public.fresh_ice_days (user_id, day) values ('00000000-0000-0000-0000-0000000006c1', (now() at time zone 'America/Los_Angeles')::date);

select pg_temp.act_as('00000000-0000-0000-0000-0000000006c1');
-- Two sessions today, 120 minutes each: 140 XP each, 280 together, doubled 560 (under 600).
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
begin
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('f1', t, 120, now());
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('f2', t, 120, now());
end;
$$;
do $$
declare p jsonb := public.my_progress('f2');
begin
  if (p ->> 'today')::int <> 560 or (p ->> 'cap')::int <> 600 then raise exception 'TEST FAILED (setup): today % cap %', p ->> 'today', p ->> 'cap'; end if;
  if (p #>> '{session,added}')::int <> 280 then
    raise exception 'TEST FAILED: BUG: on a Fresh Ice day the session added % to the total, not 280 (today went 280 -> 560)', p #>> '{session,added}';
  end if;
end;
$$;
