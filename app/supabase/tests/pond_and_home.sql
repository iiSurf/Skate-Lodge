-- Tries to break 0076 in a real Postgres: how a skater stands, which top Home shows, and what's been tried in Learn the app.
-- Made-up emails and names only.
\set ON_ERROR_STOP 1
\o /dev/null
begin;

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.refused(q text, what text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when check_violation or insufficient_privilege or not_null_violation or raise_exception then
    return;
  end;
  raise exception 'TEST FAILED: allowed: %', what;
end;
$$;

update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000076a1', 'pond.a@example.com'), ('00000000-0000-0000-0000-0000000076b1', 'pond.b@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000076a1', 'pia_pond', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000076b1', 'lou_lake', '13-17', now() - interval '2 days');

select pg_temp.act_as('00000000-0000-0000-0000-0000000076a1');
do $$
declare
  good jsonb := '{"toque":"#1f7a4f","jacket":"#f4f4f0","pants":"#c8402f","gloves":"#7b4fc8","skates":"#1b1d22","skin":"#c08a63","hair":"#3b2a20"}';
  s text;
  bad jsonb;
begin
  if (public.my_outfit() ->> 'stands')::boolean is distinct from true then raise exception 'TEST FAILED: the page isn''t told that a pose can be saved'; end if;
  -- Each of the eight, alone and with the rest of the look; nothing else.
  foreach s in array array['wave', 'hips', 'cheer', 'star', 'glide', 'spiral', 'layback', 'land'] loop
    if not (public.set_outfit(good || jsonb_build_object('look', jsonb_build_object('hair', 'curls', 'stand', s))) ->> 'ok')::boolean then raise exception 'TEST FAILED: % was refused', s; end if;
    if public.my_outfit() -> 'outfit' -> 'look' ->> 'stand' is distinct from s then raise exception 'TEST FAILED: % came back as something else', s; end if;
  end loop;
  foreach bad in array array['{"stand":"backflip"}', '{"stand":"Wave"}', '{"stand":["wave"]}', '{"stand":null}', '{"stand":"<b>wave</b>"}', '{"stand":1}', '{"stands":"wave"}']::jsonb[] loop
    if (public.set_outfit(good || jsonb_build_object('look', bad)) ->> 'ok')::boolean then raise exception 'TEST FAILED: kept %', bad; end if;
  end loop;
  if public.my_outfit() -> 'outfit' -> 'look' ->> 'stand' is distinct from 'land' then raise exception 'TEST FAILED: a refused pose changed the kept one'; end if;
end $$;

-- Which top, and what's been tried: only from the lists, in your own row.
insert into public.phone_settings (look, ice_view, updated_at) values ('aurora', 'mine', now());
update public.phone_settings set home_top = 'rink', learned = array['landed', 'here'];
update public.phone_settings set learned = array['landed', 'star', 'takeoff', 'friend', 'bake', 'dress', 'session', 'move', 'stamp', 'here'];
update public.phone_settings set home_top = 'pond', learned = null;
update public.phone_settings set learned = '{}';
update public.phone_settings set learned = array['bake'];
select pg_temp.refused($q$update public.phone_settings set home_top = 'forest'$q$, 'a top that isn''t ours');
select pg_temp.refused($q$update public.phone_settings set learned = array['bake', 'my address is']$q$, 'typed words as something tried');
select pg_temp.refused($q$update public.phone_settings set learned = array['bake', null]$q$, 'nothing as something tried');
select pg_temp.refused($q$update public.phone_settings set learned = array_fill('bake'::text, array[11])$q$, 'a list with no end');

-- Nobody else can read either, or change them.
select pg_temp.act_as('00000000-0000-0000-0000-0000000076b1');
do $$
declare n integer;
begin
  select count(*) into n from public.phone_settings;
  if n <> 0 then raise exception 'TEST FAILED: someone else''s settings can be read'; end if;
  update public.phone_settings set learned = null, home_top = 'rink';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST FAILED: someone else''s settings can be changed'; end if;
end $$;
select pg_temp.refused($q$insert into public.phone_settings (user_id, learned, updated_at) values ('00000000-0000-0000-0000-0000000076a1', array['bake'], now())$q$, 'settings for someone else');
select set_config('role', 'anon', false), set_config('request.jwt.claims', '', false);
select pg_temp.refused('select learned from public.phone_settings', 'a stranger reading settings');
select set_config('role', 'postgres', false);
reset role;
do $$ begin
  if (select learned from public.phone_settings where user_id = '00000000-0000-0000-0000-0000000076a1') <> array['bake'] then raise exception 'TEST FAILED: what was kept changed'; end if;
end $$;

-- Run again, it says yes and changes nothing.
\ir ../migrations/0076_pond_and_home.sql
do $$ begin
  if (select learned from public.phone_settings where user_id = '00000000-0000-0000-0000-0000000076a1') <> array['bake'] then raise exception 'TEST FAILED: a second run changed what was kept'; end if;
end $$;
rollback;
\o
\echo pond and home: all passed
