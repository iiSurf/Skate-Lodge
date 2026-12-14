-- Audit 09: the outfit check (0016_outfit.sql) with an empty object. Made-up emails and names only.
-- BUG: outfit_ok('{}') is NULL (array_agg over no keys is NULL), and a CHECK or an "if not ..." treats NULL as a pass,
-- so an empty outfit is saved, though "the database keeps only colours from the sets".
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000009a1', 'audit09.a@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000009a1', 'audit_nine', '18+', now() - interval '2 days');

-- Passing: outfit_ok answers a plain true or false, never NULL, for shapes that are not an outfit.
do $$
begin
  if public.outfit_ok('"x"') is distinct from false then raise exception 'TEST FAILED: a bare string'; end if;
  if public.outfit_ok('[1]') is distinct from false then raise exception 'TEST FAILED: a list'; end if;
end;
$$;

-- BUG: an empty object.
do $$
begin
  if public.outfit_ok('{}') is distinct from false then
    raise exception 'BUG: outfit_ok(''{}'') is % (should be false)', coalesce(public.outfit_ok('{}')::text, 'NULL');
  end if;
end;
$$;

select pg_temp.act_as('00000000-0000-0000-0000-0000000009a1');
do $$
begin
  if (public.set_outfit('{}') ->> 'ok')::boolean then
    raise exception 'BUG: set_outfit(''{}'') was taken; my_outfit now gives %', public.my_outfit();
  end if;
end;
$$;

reset role;
do $$
begin
  begin
    update public.profiles set outfit = '{}' where username = 'audit_nine';
    raise exception 'BUG: the table''s check took an empty outfit';
  exception when check_violation then null;
  end;
end;
$$;
