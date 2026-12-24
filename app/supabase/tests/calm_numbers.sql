-- Tries to fill the memory with one small record (0067): a number that is short to send and very long to write out is refused
-- before anything measures it, and every number a phone can really work out still passes. Made-up names.
\set ON_ERROR_STOP 1

create function pg_temp.is(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'TEST FAILED: %', what; end if;
end;
$$;
do $$
declare
  v text;
  t record;
begin
  foreach v in array array['0e-16000', '[1, [0e-9000]]', '{"a": {"b": [1, 2, 1e-401]}}', '1e310', '-1e120000'] loop
    perform pg_temp.is(not public.calm_json(v::jsonb), 'refused: ' || v);
  end loop;
  foreach v in array array['null', '{}', '[]', '"0e-16000"', '0', '5e-324', '2.2250738585072014e-308', '-1.7976931348623157e308', '[[0.123456789012345678, null], {"n": 1.5e-7}]'] loop
    perform pg_temp.is(public.calm_json(v::jsonb), 'passes: ' || v);
  end loop;
  perform pg_temp.is(public.calm_json(null), 'nothing passes');
  -- Every table a skater's page may write a record like this into has the guard, today's and any added later.
  for t in select distinct c.oid, c.relname from pg_catalog.pg_class c join pg_catalog.pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.atttypid = 'jsonb'::regtype and a.attnum > 0 and not a.attisdropped
        and (has_any_column_privilege('authenticated', c.oid, 'insert') or has_any_column_privilege('authenticated', c.oid, 'update')) loop
    perform pg_temp.is(exists (select 1 from pg_catalog.pg_trigger g where g.tgrelid = t.oid and g.tgname = 'a_json_calm' and g.tgenabled = 'O'), t.relname || ' has the guard');
    -- It goes first, or the row would be measured or read before it.
    perform pg_temp.is((select min(g.tgname::text collate "C") from pg_catalog.pg_trigger g where g.tgrelid = t.oid and not g.tgisinternal and (g.tgtype & 2) = 2 and (g.tgtype & 1) = 1) = 'a_json_calm', t.relname || '''s guard goes first');
  end loop;
end;
$$;

-- For real, as a signed-in skater: 200 of them in a plan, 1.6 KB to send and 3 MB written out.
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000006701', 'calm@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values ('00000000-0000-0000-0000-000000006701', 'calm_skater', '18+');
do $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000006701", "role": "authenticated", "aal": "aal2"}', false);
  begin
    insert into public.aches (user_id, aches, rest) values ('00000000-0000-0000-0000-000000006701', (select jsonb_agg('0e-16000'::jsonb) from generate_series(1, 200)), '[]');
    raise exception 'TEST FAILED: a record of very long numbers went in';
  exception when numeric_value_out_of_range then null;
  end;
end;
$$;
reset role;
do $$
begin
  perform pg_temp.is(public.clean_points(jsonb_build_object('w', 9, 'h', 16, 'fps', 30, 'from', 0, 'frames', (select jsonb_agg(jsonb_build_array(jsonb_build_array('0e-16000'::jsonb, 0.5))) from generate_series(1, 100)))) is null, 'a skeleton of very long numbers is refused');
  perform pg_temp.is(public.clean_points('{"w": 9, "h": 16, "fps": 30, "from": 0, "frames": [[[0.5, 0.25, 0.9]], null]}') is not null, 'a real one passes');
end;
$$;
delete from auth.users where email = 'calm@example.com';
\echo 'calm_numbers: ok'
