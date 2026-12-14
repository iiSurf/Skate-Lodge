-- Sweep 12 BUG: undoing a cancel (or a move) puts the old slot back even when another session now fills it, so the week shows two identical sessions.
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
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (pg_temp.u(1), 'kent', current_date - 10, 2);
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
insert into public.clubs (name, status) values ('Sweep12 FSC', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.u(20), 'coach' from public.clubs c where c.name = 'Sweep12 FSC';
select pg_temp.act_as(pg_temp.u(20));
select public.suggest_change('add','kent',null,'freestyle',pg_temp.d(3),'18:00','19:00');
do $$ begin perform set_config('t.sid',(select x->>'id' from jsonb_array_elements(public.shared_week(pg_temp.d(3),pg_temp.d(3))) x limit 1),false); end $$;
select public.suggest_change('cancel',null,current_setting('t.sid')::uuid);
do $$ begin perform set_config('t.cancel', public.my_ice(pg_temp.d(0),pg_temp.d(6)) -> 'recent' -> current_setting('t.sid') ->> 'id', false); end $$;
select public.suggest_change('add','kent',null,'freestyle',pg_temp.d(3),'18:00','19:00');
select public.undo_change(current_setting('t.cancel')::bigint);
do $$
declare n integer;
begin
  select count(*) into n from jsonb_array_elements(public.shared_week(pg_temp.d(3),pg_temp.d(3))) x
    where x ->> 'rink' = 'kent' and x ->> 'start' = '18:00' and x ->> 'kind' = 'freestyle' and not (x ->> 'cancelled')::boolean;
  if n <> 1 then raise exception 'TEST FAILED: BUG undo of a cancel left % identical live sessions at kent 18:00 (should refuse or keep one)', n; end if;
end;
$$;
select 'ok' as result;
