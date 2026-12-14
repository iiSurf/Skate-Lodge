-- Audit 06 (BUG, low): a check-in older than 4 hours still gives a session x 1.5. stamp_row_facts (0007) looks at any
-- row in checkins, and rows are only swept at a check-in and every 10 minutes by pg_cron (none at all if it isn't
-- scheduled). ROADMAP Decided: "The x 1.5 for checking in stays tied to the check-in itself, kept about 4 hours";
-- can_report and report_session (0009) already filter at >= now() - 4 hours. Expected to FAIL until fixed.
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
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006f1', 'audit06.stale@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000006f1', 'audit06_stale', '18+', now() - interval '10 days');
-- A check-in at Kent 6 hours ago that the sweep hasn't reached yet.
insert into public.checkins (user_id, rink_id, at) values ('00000000-0000-0000-0000-0000000006f1', 'kent', now() - interval '6 hours');

select pg_temp.act_as('00000000-0000-0000-0000-0000000006f1');
do $$
declare d date := ((now() - interval '6 hours') at time zone 'America/Los_Angeles')::date;
begin
  -- The session is on the check-in's own day, so only its age matters.
  insert into public.practice_sessions (id, date, minutes, rink_id, saved_at) values ('stale', d, 30, 'kent', now());
end;
$$;
reset role;
do $$
begin
  if (select checked_in from public.practice_sessions where id = 'stale' and user_id = '00000000-0000-0000-0000-0000000006f1') then
    raise exception 'TEST FAILED: BUG: a check-in 6 hours old marked a new session as checked in (x 1.5)';
  end if;
end;
$$;
