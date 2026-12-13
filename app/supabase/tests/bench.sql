-- Tries to break the skate bench's boot work and notes on fit (0037) in a real Postgres: two more lists on the skates
-- record, the skater's own only, in the shapes and limits the phone keeps. Made-up emails and names only.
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
  ('00000000-0000-0000-0000-000000000be1', 'bench.a@example.com'), ('00000000-0000-0000-0000-000000000be2', 'bench.b@example.com'),
  ('00000000-0000-0000-0000-000000000be3', 'bench.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000be1', 'bo_bench', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000be2', 'ned_bench', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000be3', 'pam_paused', '18+', now() - interval '2 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-000000000be3';

-- Good lists, as the phone keeps them (js/skates/model.js).
create function pg_temp.work() returns jsonb language sql as $$
  select '[{"id":"w-1","pairId":"p-1","bootId":"b-1","kind":"heat","side":"both","day":"2026-11-02","who":"Edge shop","at":"2026-12-10T12:00:00.000Z"},
           {"id":"w-2","pairId":"p-1","bootId":"","kind":"punch","side":"left","day":"2026-12-05","who":"","at":"2026-12-10T12:00:00.000Z"}]'::jsonb;
$$;
create function pg_temp.notes() returns jsonb language sql as $$
  select '[{"id":"n-1","pairId":"p-1","bootId":"b-1","day":"2026-12-08","text":"Left heel lifts a little.","at":"2026-12-08T12:00:00.000Z"}]'::jsonb;
$$;

-- ---------- a skater keeps their own ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000be1');
do $$
begin
  insert into public.skates (pairs, updated_at) values ('[]', now());
  if (select boot_work from public.skates) <> '[]'::jsonb or (select fit_notes from public.skates) <> '[]'::jsonb then
    raise exception 'TEST FAILED: a new record did not start with empty lists';
  end if;
  update public.skates set boot_work = pg_temp.work(), fit_notes = pg_temp.notes(), updated_at = now();
  if (select jsonb_array_length(boot_work) from public.skates) <> 2 then raise exception 'TEST FAILED: boot work was not kept'; end if;
  if (select fit_notes -> 0 ->> 'text' from public.skates) <> 'Left heel lifts a little.' then raise exception 'TEST FAILED: a note was not kept'; end if;
  -- A change that leaves the lists out (an older page) leaves them as they are.
  update public.skates set pairs = '[]', updated_at = now();
  if (select jsonb_array_length(boot_work) from public.skates) <> 2 then raise exception 'TEST FAILED: an older page''s change emptied boot work'; end if;
end;
$$;

-- ---------- nobody else can read or change them ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000be2');
do $$
begin
  if (select count(*) from public.skates) <> 0 then raise exception 'TEST FAILED: another skater could read someone''s notes'; end if;
  update public.skates set fit_notes = '[]';
  update public.skates set boot_work = '[]' where user_id = '00000000-0000-0000-0000-000000000be1';
end;
$$;
reset role;
do $$
begin
  if (select fit_notes from public.skates where user_id = '00000000-0000-0000-0000-000000000be1') <> pg_temp.notes() then
    raise exception 'TEST FAILED: another skater changed someone''s notes';
  end if;
end;
$$;

-- Not before two-step sign-in, and not while the account is paused.
select pg_temp.act_as('00000000-0000-0000-0000-000000000be1', 'aal1');
do $$
begin
  if (select count(*) from public.skates) <> 0 then raise exception 'TEST FAILED: notes read without two-step sign-in'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000be3');
do $$
begin
  insert into public.skates (fit_notes, updated_at) values (pg_temp.notes(), now());
  raise exception 'TEST FAILED: a paused account saved notes';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- only the shapes and limits the phone makes ----------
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
select pg_temp.act_as('00000000-0000-0000-0000-000000000be1');
do $$
declare
  w text := pg_temp.work()::text;
  n text := pg_temp.notes()::text;
  work text := 'update public.skates set boot_work = %L';
  notes text := 'update public.skates set fit_notes = %L';
  one jsonb := pg_temp.work() -> 0;
  note jsonb := pg_temp.notes() -> 0;
begin
  perform pg_temp.refused(format(work, replace(w, '"heat"', '"baked"')), 'boot work that isn''t heat-moulded or punched out');
  perform pg_temp.refused(format(work, replace(w, '"left"', '"middle"')), 'a boot that isn''t left, right or both');
  perform pg_temp.refused(format(work, replace(w, '"2026-11-02"', '"2026-02-30"')), 'a day that doesn''t exist');
  perform pg_temp.refused(format(work, replace(w, '"Edge shop"', to_jsonb(repeat('x', 61))::text)), 'who did it in 61 letters');
  perform pg_temp.refused(format(work, replace(w, '"Edge shop"', '"a\u0007b"')), 'who did it with a control character');
  perform pg_temp.refused(format(work, replace(w, '"bootId": "b-1"', '"bootId": "<b>"')), 'a boots id with markup');
  perform pg_temp.refused(format(work, replace(w, '"who": ""', '"who": "", "rink": "kent"')), 'boot work with an extra key (a rink)');
  perform pg_temp.refused(format(work, replace(w, '"w-2"', '"w-1"')), 'two pieces of boot work with one id');
  perform pg_temp.refused(format(work, '{}'), 'boot work that isn''t a list');
  perform pg_temp.refused(format(work, (select jsonb_agg(one || jsonb_build_object('id', 'w-' || g)) from generate_series(1, 21) g)::text), '21 pieces of boot work on one pair');
  perform pg_temp.refused(format(work, (select jsonb_agg(one || jsonb_build_object('id', 'w-' || g, 'pairId', 'p-' || (g % 4))) from generate_series(1, 61) g)::text), '61 pieces of boot work in all');
  perform pg_temp.refused(format(notes, replace(n, '"Left heel lifts a little."', to_jsonb(repeat('x', 281))::text)), 'a note of 281 letters');
  perform pg_temp.refused(format(notes, replace(n, '"Left heel lifts a little."', '""')), 'an empty note');
  perform pg_temp.refused(format(notes, replace(n, '"Left heel lifts a little."', '"   "')), 'a note of only spaces');
  perform pg_temp.refused(format(notes, replace(n, '"Left heel lifts a little."', '"line\nbreak"')), 'a note with a line break');
  perform pg_temp.refused(format(notes, replace(n, '"text"', '"shared": true, "text"')), 'a note with an extra key');
  perform pg_temp.refused(format(notes, replace(n, '"2026-12-08T12:00:00.000Z"', '"soon"')), 'a time that isn''t a time');
  perform pg_temp.refused(format(notes, (select jsonb_agg(note || jsonb_build_object('id', 'n-' || g)) from generate_series(1, 31) g)::text), '31 notes on one pair');
  perform pg_temp.refused(format(notes, (select jsonb_agg(note || jsonb_build_object('id', 'n-' || g, 'pairId', 'p-' || (g % 5))) from generate_series(1, 101) g)::text), '101 notes in all');
end;
$$;

-- The limits themselves are fine: 280 letters, 30 notes on one pair, 20 pieces of boot work on one pair.
do $$
begin
  update public.skates set fit_notes = (select jsonb_agg((pg_temp.notes() -> 0) || jsonb_build_object('id', 'n-' || g, 'text', repeat('é', 280))) from generate_series(1, 30) g);
  update public.skates set boot_work = (select jsonb_agg((pg_temp.work() -> 0) || jsonb_build_object('id', 'w-' || g)) from generate_series(1, 20) g);
  if (select jsonb_array_length(fit_notes) + jsonb_array_length(boot_work) from public.skates) <> 50 then raise exception 'TEST FAILED: the limits refused what they allow'; end if;
  update public.skates set fit_notes = pg_temp.notes(), boot_work = pg_temp.work();
end;
$$;

-- ---------- deleted with the account ----------
reset role;
do $$
begin
  delete from auth.users where id = '00000000-0000-0000-0000-000000000be1';
  if exists (select 1 from public.skates where user_id = '00000000-0000-0000-0000-000000000be1') then
    raise exception 'TEST FAILED: notes stayed after the account was deleted';
  end if;
end;
$$;
