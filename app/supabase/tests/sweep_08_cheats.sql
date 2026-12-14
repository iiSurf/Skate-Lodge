-- Sweep 08: passing checks for cheats: daily ceiling over many sessions, other skaters' XP, reading check-ins, two rinks at once.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end; $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008c1', 'sw08.c1@example.com'), ('00000000-0000-0000-0000-0000000008c2', 'sw08.c2@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
 ('00000000-0000-0000-0000-0000000008c1', 'sw08_c1', '18+', now() - interval '5 days'), ('00000000-0000-0000-0000-0000000008c2', 'sw08_c2', '18+', now() - interval '5 days');
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
do $$
declare t date := (now() at time zone 'America/Los_Angeles')::date; r jsonb; n int;
begin
  for n in 1..60 loop
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('m' || n, t, 120, now());
  end loop;
  -- 4 days spread (back-dated 2 days, tomorrow): each day capped at 300.
  for n in 1..20 loop
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('y' || n, t - 2, 120, now());
  end loop;
  r := public.my_progress();
  if (r ->> 'today')::int <> 300 then raise exception 'TEST FAILED: daily ceiling, today %', r ->> 'today'; end if;
  if (r ->> 'total')::int > 600 then raise exception 'TEST FAILED: two days over the ceiling: %', r ->> 'total'; end if;
  -- someone else's XP
  begin perform public.xp_items('00000000-0000-0000-0000-0000000008c2'); raise exception 'TEST FAILED: xp_items callable';
  exception when insufficient_privilege then null; end;
  -- reading check-ins / stamps of others
  select count(*) into n from public.rink_stamps; if n <> 0 then raise exception 'TEST FAILED: saw stamps'; end if;
  begin perform count(*) from public.checkins; raise exception 'TEST FAILED: read checkins';
  exception when insufficient_privilege then null; end;
  -- two rinks far apart at once
  perform public.check_in('kent');
  r := public.check_in('everett');
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: two far rinks at once'; end if;
  -- goal lowered mid-week starts next week
  r := public.set_weekly_goal(1);
  if (r ->> 'from_week')::date <= date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date then raise exception 'TEST FAILED: lower goal started now'; end if;
end; $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c2');
do $$ begin
  if (public.my_progress() ->> 'total')::int <> 0 then raise exception 'TEST FAILED: other skater has XP'; end if;
end; $$;
select 'ok' as result;
