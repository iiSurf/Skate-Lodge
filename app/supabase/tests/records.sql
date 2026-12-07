-- Tries to break the records moved off the phone (0028) in a real Postgres: programs, starred calendar sessions, Choose
-- my ice, drills and settings. Made-up emails and names only.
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
  ('00000000-0000-0000-0000-0000000009a1', 'records.a@example.com'), ('00000000-0000-0000-0000-0000000009b1', 'records.b@example.com'),
  ('00000000-0000-0000-0000-0000000009c1', 'records.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000009a1', 'pia_plan', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000009b1', 'ned_nosy', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000009c1', 'pat_paused', '18+', now() - interval '2 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000009c1';

-- ---------- a skater keeps their own records ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000009a1');
do $$
begin
  insert into public.programs (id, name, kind, length_sec, event, event_date, path, elements, moments, updated_at) values
    ('p-1', 'Free skate', 'free', 100, 'Spring show', '2027-03-14', '[[10,20],[30.5,40]]',
     '[{"id":"e-1","name":"Toe loop","type":"jump","codes":["1T"],"skillId":"free-skate-1.toe-loop","x":30.5,"y":40,"at":12,"dur":3},
       {"id":"e-2","name":"Spiral","type":"move","codes":[],"skillId":"","x":null,"y":null,"at":null,"dur":4}]',
     '[{"id":"m-1","at":30,"text":"Big chord"}]', '2026-12-06T10:00:00Z');
  insert into public.ice_picks (keys, updated_at) values (array['kent|2026-12-08|06:00|07:00|freestyle'], now());
  insert into public.my_ice_choices (choices, updated_at) values (array['kent|freestyle', 'sprinker|public'], now());
  insert into public.skill_drills (skill_id, done, updated_at) values ('free-skate-1.toe-loop', '{0,2}', now());
  insert into public.phone_settings (look, ice_view, updated_at) values ('cabin', 'all', now());
  if (select count(*) from public.programs) <> 1 then raise exception 'TEST FAILED: my program was not kept'; end if;
  -- The later change of the same program replaces it whole.
  update public.programs set name = 'Free skate 2', updated_at = '2026-12-06T11:00:00Z' where id = 'p-1';
  if (select name from public.programs where id = 'p-1') <> 'Free skate 2' then raise exception 'TEST FAILED: a change was not kept'; end if;
  -- The account is the signed-in one, whatever the page says.
  begin
    insert into public.programs (user_id, id, name, kind, length_sec, updated_at)
      values ('00000000-0000-0000-0000-0000000009b1', 'p-x', 'Planted', 'free', 100, now());
    raise exception 'TEST FAILED: a program was written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- nobody else can read or change them ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000009b1');
do $$
begin
  if (select count(*) from public.programs) + (select count(*) from public.ice_picks) + (select count(*) from public.my_ice_choices)
     + (select count(*) from public.skill_drills) + (select count(*) from public.phone_settings) <> 0 then
    raise exception 'TEST FAILED: another skater could read someone''s records';
  end if;
  update public.programs set name = 'Hacked' where id = 'p-1';
  delete from public.ice_picks;
  delete from public.skill_drills;
end;
$$;
reset role;
do $$
begin
  if (select name from public.programs where id = 'p-1') <> 'Free skate 2' then raise exception 'TEST FAILED: another skater changed a program'; end if;
  if (select count(*) from public.ice_picks) <> 1 or (select count(*) from public.skill_drills) <> 1 then
    raise exception 'TEST FAILED: another skater deleted someone''s records';
  end if;
end;
$$;

-- Not before two-step sign-in, and not while the account is paused.
select pg_temp.act_as('00000000-0000-0000-0000-0000000009a1', 'aal1');
do $$
begin
  if (select count(*) from public.programs) <> 0 then raise exception 'TEST FAILED: programs read without two-step sign-in'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000009c1');
do $$
begin
  insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-z', 'Paused', 'free', 100, now());
  raise exception 'TEST FAILED: a paused account saved a program';
exception when insufficient_privilege then null;
end;
$$;

-- A visitor who isn't signed in: nothing at all.
reset role;
set role anon;
do $$
begin
  perform 1 from public.programs;
  raise exception 'TEST FAILED: a visitor read programs';
exception when insufficient_privilege then null;
end;
$$;
do $$
begin
  perform 1 from public.ice_picks;
  raise exception 'TEST FAILED: a visitor read starred sessions';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- only the shapes the planner makes ----------
reset role;
create function pg_temp.refused(sql text, why text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when check_violation or not_null_violation or invalid_text_representation or program_limit_exceeded then
    return;
  end;
  raise exception 'TEST FAILED: %', why;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000009a1');
do $$
declare
  ok_el text := '{"id":"e-1","name":"Toe loop","type":"jump","codes":["1T"],"skillId":"","x":1,"y":2,"at":3,"dur":3}';
  base text := $b$insert into public.programs (id, name, kind, length_sec, updated_at, path, elements, moments) values ('p-9', 'Bad', 'free', 100, now(), $b$;
begin
  perform pg_temp.refused(base || $q$'[[1,2]]', '[]', '[]')$q$, 'a path of one point');
  perform pg_temp.refused(base || $q$'[[1,2],[300,2]]', '[]', '[]')$q$, 'a point off the rink');
  perform pg_temp.refused(base || $q$'[[1,2],["1",2]]', '[]', '[]')$q$, 'a point as words');
  perform pg_temp.refused(base || $q$'[[1,2],[3,4,5]]', '[]', '[]')$q$, 'a point of three numbers');
  perform pg_temp.refused(base || $q$'{"a":1}', '[]', '[]')$q$, 'a path that isn''t a list');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '"jump"', '"dance"')), 'an element of an unknown type');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '"dur":3', '"dur":3,"script":"x"')), 'an element with an extra key');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '"Toe loop"', '""')), 'an element with no name');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '"Toe loop"', '"' || repeat('x', 61) || '"')), 'an element name of 61 characters');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '"y":2', '"y":null')), 'an element with x but no y');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '["1T"]', '["1T","2T","1A","1Lo"]')), 'four codes');
  perform pg_temp.refused(base || format($q$'[]', '[%s]', '[]')$q$, replace(ok_el, '"dur":3', '"dur":0')), 'an element lasting no time');
  perform pg_temp.refused(base || format($q$'[]', '[%s,%s]', '[]')$q$, ok_el, ok_el), 'two elements with one id');
  perform pg_temp.refused(base || $q$'[]', '[]', '[{"id":"m","at":700,"text":"Late"}]')$q$, 'a moment after the longest program');
  perform pg_temp.refused(base || $q$'[]', '[]', '[{"id":"m","at":7,"text":""}]')$q$, 'a moment with no words');
  perform pg_temp.refused(base || $q$'[]', '[]', '[{"id":"m","at":7,"text":"Hi","x":1}]')$q$, 'a moment with an extra key');
  perform pg_temp.refused($q$insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-9', 'Bad', 'tango', 100, now())$q$, 'an unknown kind');
  perform pg_temp.refused($q$insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-9', 'Bad', 'free', 900, now())$q$, 'a program of 15 minutes');
  perform pg_temp.refused($q$insert into public.programs (id, name, kind, length_sec, updated_at) values ('bad id!', 'Bad', 'free', 100, now())$q$, 'an id with spaces');
  perform pg_temp.refused($q$insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-9', E'Bad\nname', 'free', 100, now())$q$, 'a name with a line break');
  perform pg_temp.refused($q$insert into public.ice_picks (keys, updated_at) values (array['<script>'], now()) on conflict (user_id) do update set keys = excluded.keys$q$, 'a pick that isn''t a session');
  perform pg_temp.refused($q$update public.ice_picks set keys = array['kent|2026-12-08|25:00|07:00|freestyle']$q$, 'a pick at 25 o''clock');
  perform pg_temp.refused($q$update public.my_ice_choices set choices = array['kent|hockey']$q$, 'an unknown kind of ice');
  perform pg_temp.refused($q$update public.my_ice_choices set choices = array['kent|freestyle', null]$q$, 'an empty choice');
  perform pg_temp.refused($q$update public.ice_picks set keys = array[null]::text[]$q$, 'an empty pick');
  perform pg_temp.refused($q$update public.skill_drills set done = array[null]::smallint[]$q$, 'an empty drill number');
  perform pg_temp.refused($q$update public.skill_drills set done = '{1,1}'$q$, 'a drill ticked twice');
  perform pg_temp.refused($q$update public.skill_drills set done = '{40}'$q$, 'drill number 40');
  perform pg_temp.refused($q$update public.phone_settings set look = 'hotpink'$q$, 'a theme that isn''t ours');
  perform pg_temp.refused($q$update public.phone_settings set ice_view = 'everyone'$q$, 'an unknown ice view');
  if (select count(*) from public.programs) <> 1 then raise exception 'TEST FAILED: a refused program was kept'; end if;
  -- A clock set years ahead doesn't make a change win for years.
  update public.phone_settings set updated_at = '2090-01-01';
  if (select updated_at from public.phone_settings) > now() + interval '10 minutes' then raise exception 'TEST FAILED: a time far ahead was kept'; end if;
  -- No path, and every element unplaced: fine.
  insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-2', 'Short', 'short', 160, now());
  -- Ticking off every drill clears the list.
  update public.skill_drills set done = '{}';
end;
$$;

-- ---------- limits ----------
do $$
begin
  for i in 3..40 loop
    insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-' || i, 'Program ' || i, 'free', 100, now());
  end loop;
  begin
    insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-41', 'One too many', 'free', 100, now());
    raise exception 'TEST FAILED: a 41st program was kept';
  exception when program_limit_exceeded then null;
  end;
  -- Changing one already there is still fine at the limit.
  update public.programs set name = 'Still mine' where id = 'p-40';
end;
$$;

-- ---------- they go with the account ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000009a1';
do $$
begin
  if exists (select 1 from public.programs where user_id = '00000000-0000-0000-0000-0000000009a1')
     or exists (select 1 from public.ice_picks where user_id = '00000000-0000-0000-0000-0000000009a1')
     or exists (select 1 from public.skill_drills where user_id = '00000000-0000-0000-0000-0000000009a1')
     or exists (select 1 from public.phone_settings where user_id = '00000000-0000-0000-0000-0000000009a1') then
    raise exception 'TEST FAILED: records outlived the account';
  end if;
end;
$$;
