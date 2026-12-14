-- Sweep 08: a session made long ago with a far-future date can be moved back onto a day whose window has closed, and earns.
-- xp_items' window is checked against the OLD date in stamp_row_facts (0022), not the new one.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end; $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008a1', 'sw08.one@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000008a1', 'sw08_one', '18+', now() - interval '30 days');
-- Placeholders as the skater would have made them 10 days ago (first arrival 10 days ago), dated far ahead (earn nothing then).
set session_replication_role = replica;
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at) values
  ('00000000-0000-0000-0000-0000000008a1', 'placeholder', (now() at time zone 'America/Los_Angeles')::date + 30, 60, now() - interval '10 days', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000008a1', 'control', (now() at time zone 'America/Los_Angeles')::date - 9, 60, now() - interval '10 days', now() - interval '10 days');
set session_replication_role = default;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a1');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date;
begin
  -- Control: an honest session from 10 days ago, edited now, earns nothing.
  update public.practice_sessions set minutes = 61 where id = 'control';
  if (public.my_progress('control') #>> '{session,eligible}')::boolean then raise exception 'TEST FAILED (setup): control still eligible'; end if;
  -- The placeholder, moved to a day 9 days ago (the day after it first arrived) now, long after that day's window closed.
  update public.practice_sessions set date = t - 9 where id = 'placeholder';
  if (public.my_progress('placeholder') #>> '{session,eligible}')::boolean then
    raise exception 'TEST FAILED: BUG 08-a: a session first sent 10 days ago, with a far-future date, was moved to 9 days ago today and earned % XP', public.my_progress('placeholder') #>> '{session,xp}';
  end if;
end; $$;
select 'ok' as result;
