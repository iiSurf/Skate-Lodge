-- Audit 06 (BUG): a weekly goal can still be lowered mid-week to close this week's ring. set_weekly_goal (0010) starts a new
-- goal this week only when the week has no session and no off-ice log "yet", but a skater may delete their own off-ice logs
-- (and sessions), so: delete this week's logs, lower the goal, log again. The comment in 0010 says this is what the rule
-- prevents ("a goal can't be lowered on Sunday to close this week's ring"). Expected to FAIL until fixed.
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
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006d1', 'audit06.goal@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000006d1', 'audit06_goal', '18+', now() - interval '20 days');

select pg_temp.act_as('00000000-0000-0000-0000-0000000006d1');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
  r jsonb;
begin
  -- One off-ice log this week, goal 3 (the default): the ring is open.
  if not (public.log_off_ice(t, 'stretching', 20) ->> 'ok')::boolean then raise exception 'TEST FAILED (setup): log refused'; end if;
  -- The honest way: lowering the goal now starts next week.
  r := public.set_weekly_goal(1);
  if (r ->> 'from_week')::date = date_trunc('week', t)::date then raise exception 'TEST FAILED (setup): the goal started this week at once'; end if;
end;
$$;
-- The way round: delete the log (allowed), lower the goal, log again.
delete from public.office_logs;
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
  r jsonb;
  p jsonb;
begin
  r := public.set_weekly_goal(1);
  perform public.log_off_ice(t, 'stretching', 20);
  p := public.my_progress();
  if (p #>> '{week,goal}')::int <> 3 or (p #>> '{week,met}')::boolean then
    raise exception 'TEST FAILED: BUG: deleting this week''s log let the goal drop to % this week (started %), ring met: %',
      p #>> '{week,goal}', r ->> 'from_week', p #>> '{week,met}';
  end if;
end;
$$;
