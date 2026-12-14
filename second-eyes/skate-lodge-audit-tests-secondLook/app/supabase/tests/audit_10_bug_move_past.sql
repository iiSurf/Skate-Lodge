-- Audit 10, BUG: a session that has already passed can be "moved" into the future.
-- 0018 refuses to cancel a session whose day has passed ("That session has already passed."), but suggest_change('move')
-- has no such check: any stamp holder can take yesterday's session (hidden from the week, its picks forgotten) and move it
-- up to 5 weeks ahead. That is a new session in all but name, and it skips 0018's "at most 6 new sessions a day at one rink
-- from skaters who aren't coaches" (that count only looks at action = 'add').
-- EXPECTED TO FAIL until a move of a passed session is refused like a cancel.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000001d0001', 'audit10.mp@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000001d0001', 'aud10_mp', '18+', now() - interval '3 days');
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values ('00000000-0000-0000-0000-0000001d0001', 'sprinker', current_date - 10, 2);
insert into public.stamp_second_days (user_id, rink_id) values ('00000000-0000-0000-0000-0000001d0001', 'sprinker');
-- Yesterday's session at Sprinker, as one confirmed earlier would be.
insert into public.shared_sessions (id, rink_id, kind, day, start_time, end_time)
values ('00000000-0000-0000-0000-0000001d5e55', 'sprinker', 'freestyle', pg_temp.d(-1), '18:00', '19:00');

select pg_temp.act_as('00000000-0000-0000-0000-0000001d0001');
do $$
declare c jsonb; m jsonb;
begin
  c := public.suggest_change('cancel', null, '00000000-0000-0000-0000-0000001d5e55');
  if (c ->> 'ok')::boolean then raise exception 'setup: cancelling a passed session was allowed: %', c; end if;
  m := public.suggest_change('move', null, '00000000-0000-0000-0000-0000001d5e55', 'freestyle', pg_temp.d(10), '18:00', '19:00');
  if (m ->> 'ok')::boolean then
    raise exception 'BUG: a session that passed yesterday was moved 10 days ahead (%), while cancelling it says "%"', m, c ->> 'why';
  end if;
end;
$$;

select 'audit 10 move past: passed' as result;
