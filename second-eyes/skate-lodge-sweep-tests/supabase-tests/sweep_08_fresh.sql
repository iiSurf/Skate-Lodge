-- Sweep 08: Fresh Ice doubles "that day's practice" (ROADMAP phase 5); the code doubles everything on the day, e.g. a rink stamp.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end; $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008b1', 'sw08.two@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000008b1', 'sw08_two', '18+', now() - interval '3 days');
insert into public.rink_stamps (user_id, rink_id, first_visit) values ('00000000-0000-0000-0000-0000000008b1', 'kent', (now() at time zone 'America/Los_Angeles')::date);
insert into public.fresh_ice_days (user_id, day) values ('00000000-0000-0000-0000-0000000008b1', (now() at time zone 'America/Los_Angeles')::date);
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
begin
  if (public.my_progress() ->> 'total')::int <> 40 then
    raise exception 'TEST FAILED: BUG 08-b: a new rink stamp (40 XP, not practice) on a Fresh Ice day gave % XP', public.my_progress() ->> 'total';
  end if;
end; $$;
select 'ok' as result;
