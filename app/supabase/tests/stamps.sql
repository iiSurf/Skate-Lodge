-- Checks how strong a stamp must be to change a rink's schedule (0019) in a real Postgres: a second day at that rink and
-- a first visit at least 7 days ago. CI runs it after ice_fixes.sql. Made-up names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.adds(uid uuid) returns boolean language plpgsql as $$
begin
  perform pg_temp.act_as(uid);
  return (public.suggest_change('add', 'everett', null, 'freestyle', pg_temp.d(4), '10:00', '11:00') ->> 'ok')::boolean;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000921', 'st.new@example.com'), ('00000000-0000-0000-0000-000000000922', 'st.week@example.com'),
  ('00000000-0000-0000-0000-000000000923', 'st.young@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000921', 'st_nia_new', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000922', 'st_wes_week', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000923', 'st_yan_young', '18+', now() - interval '20 days');
-- N: first visit today. W: first visit 10 days ago. Y: first visit 3 days ago. One visit each so far.
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values
  ('00000000-0000-0000-0000-000000000921', 'everett', pg_temp.d(0), 1),
  ('00000000-0000-0000-0000-000000000922', 'everett', pg_temp.d(-10), 1),
  ('00000000-0000-0000-0000-000000000923', 'everett', pg_temp.d(-3), 1);

-- 1. One visit is not enough, even 10 days old.
do $$
begin
  if pg_temp.adds('00000000-0000-0000-0000-000000000922') then raise exception 'TEST FAILED: a stamp with one day changed a schedule'; end if;
  if not (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'soon') ? 'everett' then raise exception 'TEST FAILED: a stamp that doesn''t count yet isn''t under soon'; end if;
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'rinks') ? 'everett' then raise exception 'TEST FAILED: a stamp that doesn''t count is offered'; end if;
end;
$$;
reset role;

-- 2. Another visit on the first day marks nothing; a visit on a later day marks the second day.
update public.rink_stamps set visits = visits + 1 where rink_id = 'everett' and user_id in (
  '00000000-0000-0000-0000-000000000921', '00000000-0000-0000-0000-000000000922', '00000000-0000-0000-0000-000000000923');
do $$
begin
  if exists (select 1 from public.stamp_second_days where user_id = '00000000-0000-0000-0000-000000000921') then
    raise exception 'TEST FAILED: two check-ins on the first day counted as two days';
  end if;
  if (select count(*) from public.stamp_second_days where rink_id = 'everett' and user_id in (
      '00000000-0000-0000-0000-000000000922', '00000000-0000-0000-0000-000000000923')) <> 2 then
    raise exception 'TEST FAILED: a visit on a later day wasn''t marked';
  end if;
  if (select string_agg(column_name, ',' order by column_name) from information_schema.columns
      where table_schema = 'public' and table_name = 'stamp_second_days') <> 'rink_id,user_id' then
    raise exception 'TEST FAILED: the second-day table holds more than who and where';
  end if;
end;
$$;

-- 3. Two days and a week: W may change the schedule. Two days but only 3 days old: Y may not. N: still no.
do $$
begin
  if not pg_temp.adds('00000000-0000-0000-0000-000000000922') then raise exception 'TEST FAILED: a stamp with two days, a week old, was refused'; end if;
  if not (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'rinks') ? 'everett' then raise exception 'TEST FAILED: a stamp that counts isn''t offered'; end if;
  if pg_temp.adds('00000000-0000-0000-0000-000000000923') then raise exception 'TEST FAILED: a 3-day-old stamp changed a schedule'; end if;
  if pg_temp.adds('00000000-0000-0000-0000-000000000921') then raise exception 'TEST FAILED: a new stamp changed a schedule'; end if;
end;
$$;

-- 4. Nobody signed in can read the second days or ask the helpers.
do $$
begin
  perform pg_temp.act_as('00000000-0000-0000-0000-000000000922');
  begin
    perform 1 from public.stamp_second_days;
    raise exception 'TEST FAILED: a skater read the second-day table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.stamp_counts('00000000-0000-0000-0000-000000000921', 'everett');
    raise exception 'TEST FAILED: a skater asked about another skater''s stamp';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- 5. A stamp removed takes its second day with it.
delete from public.rink_stamps where user_id = '00000000-0000-0000-0000-000000000922' and rink_id = 'everett';
do $$
begin
  if exists (select 1 from public.stamp_second_days where user_id = '00000000-0000-0000-0000-000000000922') then
    raise exception 'TEST FAILED: a second day outlived its stamp';
  end if;
end;
$$;

select 'all stamp strength checks passed' as result;
