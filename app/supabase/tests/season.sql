-- Tries to break the season sheet's part of the database (0041) in a real Postgres: the month a skater's season starts,
-- kept in their own settings row, and my_season, which answers with the signed-in skater's own XP and nobody else's.
-- Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c41a1', 'season.a@example.com'), ('00000000-0000-0000-0000-0000000c41b1', 'season.b@example.com'),
  ('00000000-0000-0000-0000-0000000c41c1', 'season.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000c41a1', 'season_sia', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000c41b1', 'snoop_sol', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000c41c1', 'shut_sue', '18+', now() - interval '2 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000c41c1';

-- ---------- the start month: 1 to 12, or none ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000c41a1');
do $$
begin
  insert into public.phone_settings (look, season_month, updated_at) values ('cabin', 9, now());
  if (select season_month from public.phone_settings) <> 9 then raise exception 'TEST FAILED: my season month was not kept'; end if;
  update public.phone_settings set season_month = 1, updated_at = now();
  update public.phone_settings set season_month = 12, updated_at = now();
  update public.phone_settings set season_month = null, updated_at = now();
  if (select season_month from public.phone_settings) is not null then raise exception 'TEST FAILED: none (July) was not kept'; end if;
  begin
    update public.phone_settings set season_month = 0;
    raise exception 'TEST FAILED: month 0 was kept';
  exception when check_violation then null;
  end;
  begin
    update public.phone_settings set season_month = 13;
    raise exception 'TEST FAILED: month 13 was kept';
  exception when check_violation then null;
  end;
  update public.phone_settings set season_month = 7, updated_at = now();
end;
$$;

-- Nobody else reads or changes it.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c41b1');
do $$
begin
  if (select count(*) from public.phone_settings) <> 0 then raise exception 'TEST FAILED: another skater could read someone''s settings'; end if;
  update public.phone_settings set season_month = 3;
end;
$$;
reset role;
do $$
begin
  if (select season_month from public.phone_settings where user_id = '00000000-0000-0000-0000-0000000c41a1') <> 7 then
    raise exception 'TEST FAILED: another skater changed someone''s season month';
  end if;
end;
$$;

-- ---------- my_season: my own XP, before and during a season ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000c41a1');
do $$
declare
  s jsonb;
begin
  s := public.my_season((now() at time zone 'America/Los_Angeles')::date - 30, (now() at time zone 'America/Los_Angeles')::date);
  if (s ->> 'before')::int <> 0 or (s ->> 'gained')::int <> 0 or jsonb_array_length(s -> 'rings') <> 0 then
    raise exception 'TEST FAILED: XP from nothing: %', s;
  end if;
end;
$$;
insert into public.practice_sessions (id, date, minutes, saved_at) values ('season-1', (now() at time zone 'America/Los_Angeles')::date, 30, now());
do $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  total int := (public.my_progress() ->> 'total')::int;
  s jsonb := public.my_season(today - 30, today);
  later jsonb := public.my_season(today + 1, today + 300);
begin
  if total <= 0 or (s ->> 'gained')::int <> total or (s ->> 'before')::int <> 0 then
    raise exception 'TEST FAILED: the season''s XP doesn''t match the kiss and cry''s (%): %', total, s;
  end if;
  if (later ->> 'before')::int <> total or (later ->> 'gained')::int <> 0 then
    raise exception 'TEST FAILED: XP before a later season: %', later;
  end if;
  begin
    perform public.my_season(today - 400, today);
    raise exception 'TEST FAILED: a range over a year was answered';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.my_season(today, today - 1);
    raise exception 'TEST FAILED: a range ending before it starts was answered';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- Someone else asking gets their own (nothing), never the first skater's.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c41b1');
do $$
declare s jsonb := public.my_season((now() at time zone 'America/Los_Angeles')::date - 30, (now() at time zone 'America/Los_Angeles')::date);
begin
  if (s ->> 'gained')::int <> 0 then raise exception 'TEST FAILED: my_season answered with someone else''s XP: %', s; end if;
end;
$$;

-- Not before two-step sign-in, not while paused, and never for a visitor.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c41a1', 'aal1');
do $$
begin
  perform public.my_season(current_date - 30, current_date);
  raise exception 'TEST FAILED: my_season answered without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c41c1');
do $$
begin
  perform public.my_season(current_date - 30, current_date);
  raise exception 'TEST FAILED: my_season answered a paused account';
exception when insufficient_privilege then null;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.my_season(date, date)', 'execute') then
    raise exception 'TEST FAILED: a visitor may call my_season';
  end if;
end;
$$;

-- Deleted with the account.
delete from auth.users where id = '00000000-0000-0000-0000-0000000c41a1';
do $$
begin
  if exists (select 1 from public.phone_settings where user_id = '00000000-0000-0000-0000-0000000c41a1') then
    raise exception 'TEST FAILED: the season month outlived the account';
  end if;
end;
$$;
reset role;
