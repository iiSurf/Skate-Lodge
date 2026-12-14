-- Sweep 12 BUG: one stamp holder turns down any waiting suggestion alone (shop suggestions need two, 0031).
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.u(n integer) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000c' || lpad(n::text, 4, '0'))::uuid $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.u(i), 'sw12.' || i || '@example.com' from generate_series(1, 30) i;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) select pg_temp.u(i), 'sw_' || substr('bcdfghjkmnpqrstvwxyz', 1 + (i % 20), 1) || substr('bcdfghjkmnpqrstvwxyz', 1 + (i / 3), 1) || 'z' || i, '18+', now() - interval '30 days' from generate_series(1, 26) i;
reset role;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select pg_temp.u(i), 'kent', current_date - 10, 2 from generate_series(1,3) i;
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
select pg_temp.act_as(pg_temp.u(1));
select public.suggest_change('add','kent',null,'freestyle',pg_temp.d(3),'18:00','19:00');
do $$ begin perform set_config('t.id', public.my_ice(pg_temp.d(0),pg_temp.d(6)) -> 'waiting' -> 0 ->> 'id', false); end $$;
select pg_temp.act_as(pg_temp.u(2));
do $$
begin
  perform public.report_change(current_setting('t.id')::bigint);
  reset role;
  if (select status from public.session_changes where id = current_setting('t.id')::bigint) = 'declined' then
    raise exception 'TEST FAILED: BUG one stamp holder alone declined another skater''s waiting suggestion';
  end if;
end;
$$;
select 'ok' as result;
