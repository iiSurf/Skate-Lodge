-- Tries to break your skates (0029) in a real Postgres: the record of pairs, boots and sharpenings, and the two new
-- fields on practice sessions. Made-up emails and names only.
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
  ('00000000-0000-0000-0000-000000000ba1', 'skates.a@example.com'), ('00000000-0000-0000-0000-000000000bb1', 'skates.b@example.com'),
  ('00000000-0000-0000-0000-000000000bc1', 'skates.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000ba1', 'sky_skates', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000bb1', 'nia_nosy', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000bc1', 'pip_paused', '18+', now() - interval '2 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-000000000bc1';

-- A good record, as the phone keeps it (js/skates/model.js).
create function pg_temp.pairs() returns jsonb language sql as $$
  select '[{"id":"p-1","kind":"classic","blades":"My blades","limitMin":1500,"since":{"at":"2026-12-01T12:00:00.000Z","day":"2026-12-01"},"startMin":390,"alerted":"","remindAt":0},
           {"id":"p-2","kind":"frame","blades":"","limitMin":1800,"since":{"at":"2026-12-02T12:00:00.000Z","day":"2026-12-02"},"startMin":0,"alerted":"2026-12-02T12:00:00.000Z","remindAt":2000}]'::jsonb;
$$;
create function pg_temp.boots() returns jsonb language sql as $$
  select '[{"id":"b-1","pairId":"p-1","name":"My boots","color":"navy","since":{"at":"2026-12-01T12:00:00.000Z","day":"2026-12-01"},"until":null,"startMin":6000,"from":"2024-10"},
           {"id":"b-0","pairId":"p-1","name":"","color":"white","since":{"at":"2025-01-01T12:00:00.000Z","day":"2025-01-01"},"until":{"at":"2026-12-01T12:00:00.000Z","day":"2026-12-01"},"startMin":0,"from":"2025-01"}]'::jsonb;
$$;
create function pg_temp.sharpenings() returns jsonb language sql as $$
  select '[{"id":"s-1","pairId":"p-1","at":"2026-12-04T12:00:00.000Z","day":"2026-12-04","min":1490,"shop":"Edge shop","hollow":"1/2"}]'::jsonb;
$$;

-- ---------- a skater keeps their own skates ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000ba1');
do $$
begin
  insert into public.skates (current_pair, pairs, boots, sharpenings, updated_at) values ('p-1', pg_temp.pairs(), pg_temp.boots(), pg_temp.sharpenings(), now());
  if (select jsonb_array_length(pairs) from public.skates) <> 2 then raise exception 'TEST FAILED: my skates were not kept'; end if;
  update public.skates set current_pair = 'p-2', updated_at = now();
  if (select current_pair from public.skates) <> 'p-2' then raise exception 'TEST FAILED: a change was not kept'; end if;
  -- A session keeps the pair it was skated in, and whether it was timed.
  insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id, timed) values ('t-1', '2026-12-05', 65, '', '2026-12-05T20:00:00Z', 'p-1', true);
  if not (select timed from public.practice_sessions where id = 't-1') then raise exception 'TEST FAILED: a timed session was not kept'; end if;
  -- The account is the signed-in one, whatever the page says.
  begin
    insert into public.skates (user_id, pairs, updated_at) values ('00000000-0000-0000-0000-000000000bb1', '[]', now());
    raise exception 'TEST FAILED: skates were written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- nobody else can read or change them ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000bb1');
do $$
begin
  if (select count(*) from public.skates) <> 0 then raise exception 'TEST FAILED: another skater could read someone''s skates'; end if;
  update public.skates set current_pair = 'p-1';
  delete from public.skates;
end;
$$;
reset role;
do $$
begin
  if (select current_pair from public.skates where user_id = '00000000-0000-0000-0000-000000000ba1') <> 'p-2' then
    raise exception 'TEST FAILED: another skater changed or deleted someone''s skates';
  end if;
end;
$$;

-- Not before two-step sign-in, and not while the account is paused.
select pg_temp.act_as('00000000-0000-0000-0000-000000000ba1', 'aal1');
do $$
begin
  if (select count(*) from public.skates) <> 0 then raise exception 'TEST FAILED: skates read without two-step sign-in'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000bc1');
do $$
begin
  insert into public.skates (pairs, updated_at) values ('[]', now());
  raise exception 'TEST FAILED: a paused account saved skates';
exception when insufficient_privilege then null;
end;
$$;

-- A visitor who isn't signed in: nothing at all.
reset role;
set role anon;
do $$
begin
  perform 1 from public.skates;
  raise exception 'TEST FAILED: a visitor read skates';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- only the shapes the phone makes ----------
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
select pg_temp.act_as('00000000-0000-0000-0000-000000000ba1');
do $$
declare
  p text := pg_temp.pairs()::text;
  b text := pg_temp.boots()::text;
  s text := pg_temp.sharpenings()::text;
  pairs text := 'update public.skates set pairs = %L';
  boots text := 'update public.skates set boots = %L';
  sharp text := 'update public.skates set sharpenings = %L';
begin
  perform pg_temp.refused(format(pairs, replace(p, '"classic"', '"gold"')), 'a blade kind that isn''t one of the two');
  perform pg_temp.refused(format(pairs, replace(p, '"limitMin": 1500', '"limitMin": 60')), 'a limit of one hour');
  perform pg_temp.refused(format(pairs, replace(p, '"limitMin": 1500', '"limitMin": 1500.5')), 'a limit that isn''t whole minutes');
  perform pg_temp.refused(format(pairs, replace(p, '"startMin": 390', '"startMin": "390"')), 'minutes as words');
  perform pg_temp.refused(format(pairs, replace(p, '"My blades"', to_jsonb(repeat('x', 41))::text)), 'a blade name of 41 letters');
  perform pg_temp.refused(format(pairs, replace(p, '"My blades"', '"a\u0007b"')), 'a blade name with a control character');
  perform pg_temp.refused(format(pairs, replace(p, '"remindAt": 0', '"remindAt": 0, "rink": "kent"')), 'a pair with an extra key (a rink)');
  perform pg_temp.refused(format(pairs, replace(p, '"day": "2026-12-01"', '"day": "2026-02-31"')), 'a day that doesn''t exist');
  perform pg_temp.refused(format(pairs, replace(p, '"2026-12-01T12:00:00.000Z"', '"soon"')), 'a time that isn''t a time');
  perform pg_temp.refused(format(pairs, replace(p, '"p-2"', '"p-1"')), 'two pairs with one id');
  perform pg_temp.refused(format(pairs, replace(p, '"p-1"', '"<b>"')), 'an id with markup');
  perform pg_temp.refused(format(pairs, (select jsonb_agg(pg_temp.pairs() -> 0 || jsonb_build_object('id', 'x-' || g)) from generate_series(1, 11) g)::text), 'eleven pairs');
  perform pg_temp.refused(format(pairs, '{}'), 'pairs that aren''t a list');
  perform pg_temp.refused(format(pairs, '[{}]'), 'an empty pair');
  perform pg_temp.refused(format(boots, replace(b, '"navy"', '"plaid"')), 'a boot colour that isn''t one of the few');
  perform pg_temp.refused(format(boots, replace(b, '"2024-10"', '"2024-13"')), 'a month that doesn''t exist');
  perform pg_temp.refused(format(boots, replace(b, '"startMin": 6000', '"startMin": 9000000')), 'more boot time than the limit');
  perform pg_temp.refused(format(boots, replace(b, '"until": null', '"until": "yesterday"')), 'an end that isn''t a moment');
  perform pg_temp.refused(format(sharp, replace(s, '"1/2"', '"2 inches"')), 'a hollow that isn''t on the list');
  perform pg_temp.refused(format(sharp, replace(s, '"Edge shop"', to_jsonb(repeat('x', 61))::text)), 'a shop name of 61 letters');
  perform pg_temp.refused(format(sharp, replace(s, '"min": 1490', '"min": -1')), 'less than no time');
  perform pg_temp.refused($q$update public.skates set current_pair = 'p 1'$q$, 'a pair id with a space');
  perform pg_temp.refused($q$update public.practice_sessions set skates_id = '../x' where id = 't-1'$q$, 'a session''s pair id that isn''t an id');
end;
$$;
reset role;
do $$
begin
  if (select pairs from public.skates where user_id = '00000000-0000-0000-0000-000000000ba1') <> pg_temp.pairs() then
    raise exception 'TEST FAILED: a refused change was kept';
  end if;
end;
$$;
