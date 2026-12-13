-- Tries to break aches and rest (0038) in a real Postgres: sore spots and planned rest days, health details that only
-- their own skater may read or change. Made-up emails and names only.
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
  ('00000000-0000-0000-0000-0000000ac0a1', 'aches.a@example.com'), ('00000000-0000-0000-0000-0000000ac0b1', 'aches.b@example.com'),
  ('00000000-0000-0000-0000-0000000ac0c1', 'aches.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000ac0a1', 'sore_sam', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000ac0b1', 'nosy_ned', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000ac0c1', 'halt_hal', '18+', now() - interval '2 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000ac0c1';

-- A good record, as the phone keeps it (js/practice/aches.js).
create function pg_temp.aches() returns jsonb language sql as $$
  select '[{"date":"2026-12-09","spot":"ankle","side":"both"},{"date":"2026-12-10","spot":"knee","side":"left"}]'::jsonb;
$$;
create function pg_temp.rest() returns jsonb language sql as $$
  select '["2026-12-13","2026-12-15"]'::jsonb;
$$;

-- ---------- a skater keeps their own ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000ac0a1');
do $$
begin
  insert into public.aches (aches, rest, updated_at) values (pg_temp.aches(), pg_temp.rest(), now());
  if (select jsonb_array_length(aches) from public.aches) <> 2 then raise exception 'TEST FAILED: my sore spots were not kept'; end if;
  -- A note removed and a rest day taken off: the later change wins whole.
  update public.aches set aches = pg_temp.aches() - 0, rest = '["2026-12-15"]', updated_at = now();
  if (select jsonb_array_length(aches) + jsonb_array_length(rest) from public.aches) <> 2 then raise exception 'TEST FAILED: a deletion was not kept'; end if;
  -- Never a time far ahead of the account's clock.
  update public.aches set updated_at = now() + interval '1 day';
  if (select updated_at from public.aches) > now() + interval '6 minutes' then raise exception 'TEST FAILED: a time from the future was kept'; end if;
  -- The account is the signed-in one, whatever the page says.
  begin
    insert into public.aches (user_id, aches, updated_at) values ('00000000-0000-0000-0000-0000000ac0b1', '[]', now());
    raise exception 'TEST FAILED: aches were written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- nobody else can read or change them ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000ac0b1');
do $$
begin
  if (select count(*) from public.aches) <> 0 then raise exception 'TEST FAILED: another skater could read someone''s aches'; end if;
  update public.aches set rest = '[]';
  delete from public.aches;
end;
$$;
reset role;
do $$
begin
  if (select rest from public.aches where user_id = '00000000-0000-0000-0000-0000000ac0a1') <> '["2026-12-15"]'::jsonb then
    raise exception 'TEST FAILED: another skater changed or deleted someone''s aches';
  end if;
end;
$$;

-- Not before two-step sign-in, and not while the account is paused.
select pg_temp.act_as('00000000-0000-0000-0000-0000000ac0a1', 'aal1');
do $$
begin
  if (select count(*) from public.aches) <> 0 then raise exception 'TEST FAILED: aches read without two-step sign-in'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000ac0c1');
do $$
begin
  insert into public.aches (rest, updated_at) values ('[]', now());
  raise exception 'TEST FAILED: a paused account saved aches';
exception when insufficient_privilege then null;
end;
$$;

-- A visitor who isn't signed in: nothing at all.
reset role;
set role anon;
do $$
begin
  perform 1 from public.aches;
  raise exception 'TEST FAILED: a visitor read aches';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- only the choices the phone offers ----------
reset role;
create function pg_temp.refused(sql text, why text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when check_violation or not_null_violation or invalid_text_representation then
    return;
  end;
  raise exception 'TEST FAILED: %', why;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000ac0a1');
do $$
declare
  a text := pg_temp.aches()::text;
  r text := pg_temp.rest()::text;
  sore text := 'update public.aches set aches = %L';
  rest text := 'update public.aches set rest = %L';
begin
  update public.aches set aches = pg_temp.aches(), rest = pg_temp.rest(), updated_at = now();
  perform pg_temp.refused(format(sore, replace(a, '"ankle"', '"elbow"')), 'a spot that isn''t on the menu');
  perform pg_temp.refused(format(sore, replace(a, '"ankle"', '"<b>ankle</b>"')), 'a spot with markup');
  perform pg_temp.refused(format(sore, replace(a, '"left"', '"sideways"')), 'a side that isn''t one of the three');
  perform pg_temp.refused(format(sore, replace(a, '"2026-12-09"', '"2026-02-31"')), 'a day that doesn''t exist');
  perform pg_temp.refused(format(sore, replace(a, '"2026-12-09"', '"1999-12-31"')), 'a day before 2000');
  perform pg_temp.refused(format(sore, replace(a, '"side": "both"', '"side": "both", "note": "it hurts"')), 'typed text in a note');
  perform pg_temp.refused(format(sore, replace(a, ', "side": "both"', '')), 'a note with no side');
  perform pg_temp.refused(format(sore, '{}'), 'notes that aren''t a list');
  perform pg_temp.refused(format(sore, '["ankle"]'), 'a note that isn''t an object');
  perform pg_temp.refused(format(sore, (select jsonb_agg(pg_temp.aches() -> 0) from generate_series(1, 501))::text), '501 notes');
  perform pg_temp.refused(format(rest, replace(r, '"2026-12-15"', '"2026-12-13"')), 'one rest day twice');
  perform pg_temp.refused(format(rest, replace(r, '"2026-12-15"', '"tomorrow"')), 'a rest day that isn''t a day');
  perform pg_temp.refused(format(rest, '[20261213]'), 'a rest day as a number');
  perform pg_temp.refused(format(rest, (select jsonb_agg(to_char(date '2026-01-01' + g, 'YYYY-MM-DD')) from generate_series(1, 201) g)::text), '201 rest days');
  perform pg_temp.refused('update public.aches set rest = null', 'no rest list at all');
end;
$$;
reset role;
do $$
begin
  if (select aches from public.aches where user_id = '00000000-0000-0000-0000-0000000ac0a1') <> pg_temp.aches()
     or (select rest from public.aches where user_id = '00000000-0000-0000-0000-0000000ac0a1') <> pg_temp.rest() then
    raise exception 'TEST FAILED: a refused change was kept';
  end if;
end;
$$;

-- ---------- deleted with the account ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000ac0a1';
do $$
begin
  if exists (select 1 from public.aches where user_id = '00000000-0000-0000-0000-0000000ac0a1') then
    raise exception 'TEST FAILED: aches outlived the account';
  end if;
end;
$$;
