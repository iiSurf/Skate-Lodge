-- Audit 11: lock-screen alerts (0020). Made-up names only.
-- BUG: the daily push counter is capped by a check (n between 0 and 1000), but push_due keeps adding 1 for a skater who
-- is already over the 10-a-day cap. The 1001st count breaks the check, so push_due raises for everyone: nobody gets a
-- push, and the claims roll back (the same failure repeats on every ring for the rest of the day).
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.addr(n integer) returns text language sql as $$ select 'https://web.push.apple.com/AuditElevenQGuQyavXutnMH6b' || n $$;
create function pg_temp.p256() returns text language sql as $$ select 'B' || repeat('A', 86) $$;
create function pg_temp.auth() returns text language sql as $$ select repeat('Q', 22) $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001101', 'a11.x@example.com'), ('00000000-0000-0000-0000-000000001102', 'a11.y@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000001101', 'au_xia_axel', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000001102', 'au_yan_loop', '18+', now() - interval '20 days');

select pg_temp.act_as('00000000-0000-0000-0000-000000001101');
select public.save_phone(pg_temp.addr(1), pg_temp.p256(), pg_temp.auth());
select pg_temp.act_as('00000000-0000-0000-0000-000000001102');
select public.save_phone(pg_temp.addr(2), pg_temp.p256(), pg_temp.auth());

-- Passing: a skater can't learn whether someone else's address is saved.
do $$
begin
  if (public.phone_saved(pg_temp.addr(1)) ->> 'saved')::boolean then
    raise exception 'TEST FAILED: phone_saved told Y that X''s address is saved';
  end if;
end;
$$;
reset role;

-- Clear anything left unsent, then make one change both skaters hear about.
set role service_role;
select public.push_due();
reset role;
insert into public.session_changes (rink_id, action, kind, day, start_time, end_time, status)
values ((select min(id) from public.rinks), 'cancel', 'freestyle', public.la_today() + 1, '18:00', '19:00', 'live');
insert into public.schedule_alerts (user_id, change_id, what)
select u, (select max(id) from public.session_changes), 'live'
from unnest(array['00000000-0000-0000-0000-000000001101', '00000000-0000-0000-0000-000000001102']::uuid[]) u;

-- X has already been counted 1000 times today (long past the cap of 10; every flush with a new alert for X adds one).
insert into public.push_sends (user_id, day, n) values ('00000000-0000-0000-0000-000000001101', public.la_today(), 1000);

do $$
declare j jsonb;
begin
  perform set_config('role', 'service_role', false);
  begin
    j := public.push_due();
  exception when check_violation then
    reset role;
    raise exception 'BUG: TEST FAILED: push_due raised (%) because one skater''s day count passed 1000, so Y''s push never went and nothing was claimed', sqlerrm;
  end;
  reset role;
  if not exists (select 1 from jsonb_array_elements(j) x where x ->> 'endpoint' = pg_temp.addr(2)) then
    raise exception 'TEST FAILED: Y was not sent to: %', j;
  end if;
  if exists (select 1 from jsonb_array_elements(j) x where x ->> 'endpoint' = pg_temp.addr(1)) then
    raise exception 'TEST FAILED: X, over the cap, was sent to';
  end if;
end;
$$;

select 'all audit 11 push checks passed' as result;
