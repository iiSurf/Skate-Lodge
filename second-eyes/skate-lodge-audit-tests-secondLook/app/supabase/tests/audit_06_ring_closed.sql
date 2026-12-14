-- Audit 06 (BUG): the kiss and cry says "That closed your weekly goal ring" for a session that didn't close it. my_progress
-- (0010) sets ring_closed for ANY eligible session in a week whose count equals the goal, though progress_state already
-- knows which unit closed it ("closers"); and the 30 XP is then not in that session's "added", so the copy ("30 of these
-- are for it") is wrong. Happens when a skater saves an earlier day's session after later ones (allowed within 2 days).
-- Expected to FAIL until fixed.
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
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006e1', 'audit06.ring@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000006e1', 'audit06_ring', '18+', now() - interval '30 days');

-- Last week: Monday, Tuesday and Wednesday sessions (goal 3), each reaching the server on its own day (made by hand).
select pg_temp.act_as('00000000-0000-0000-0000-0000000006e1');
do $$
declare lw date := date_trunc('week', (now() at time zone 'America/Los_Angeles')::date)::date - 7;
begin
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('mon', lw, 30, now()), ('tue', lw + 1, 30, now()), ('wed', lw + 2, 30, now());
end;
$$;
reset role;
set session_replication_role = replica;
update public.practice_sessions set first_synced_at = (date + time '12:00') at time zone 'America/Los_Angeles'
  where user_id = '00000000-0000-0000-0000-0000000006e1';
set session_replication_role = origin;

select pg_temp.act_as('00000000-0000-0000-0000-0000000006e1');
do $$
declare p jsonb := public.my_progress('mon');
begin
  if not (p #>> '{last_week,met}')::boolean then raise exception 'TEST FAILED (setup): last week not met: %', p -> 'last_week'; end if;
  -- Wednesday's session is the third: it closed the ring. Monday's did not.
  if (p #>> '{session,ring_closed}')::boolean then
    raise exception 'TEST FAILED: BUG: Monday''s session is told it closed the ring (added %, without the 30)', p #>> '{session,added}';
  end if;
end;
$$;
