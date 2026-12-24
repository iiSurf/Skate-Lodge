-- Tries to break punch cards and warm-ups (0040) in a real Postgres: a skater's own passes (with what they paid) and
-- their warm-up routines, which only they may read or change. Made-up emails and names only.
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
  ('00000000-0000-0000-0000-0000000c40a1', 'punch.a@example.com'), ('00000000-0000-0000-0000-0000000c40b1', 'punch.b@example.com'),
  ('00000000-0000-0000-0000-0000000c40c1', 'punch.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000c40a1', 'punch_pia', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000c40b1', 'peek_pete', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000c40c1', 'frozen_fay', '18+', now() - interval '2 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000c40c1';

-- Good records, as the phone keeps them (js/practice/punch.js, js/warmup/model.js). As text, jsonb puts shorter keys first
-- ({"id": ..., "kind": ..., "rink": ..., "used": ..., "price": ...}), which the replacements below rely on.
create function pg_temp.cards() returns jsonb language sql as $$
  select '[{"id":"card-1","rink":"kent","kind":"punch","punches":10,"used":8,"until":"","bought":"2026-11-01","price":12000},
           {"id":"card-2","rink":"sprinker","kind":"pass","punches":0,"used":0,"until":"2026-12-31","bought":"2026-12-01","price":null}]'::jsonb;
$$;
create function pg_temp.routines() returns jsonb language sql as $$
  select '[{"id":"r-1","name":"Before freestyle","kind":"warm","steps":[{"move":"jog","sec":60},{"move":"leg-swing-front","sec":30},{"move":"grapevine","sec":30}]}]'::jsonb;
$$;
create function pg_temp.done() returns jsonb language sql as $$
  select '[{"date":"2026-12-12","kind":"warm","routine":"b-warm-quick","sec":300},{"date":"2026-12-12","kind":"cool","routine":"r-1","sec":90}]'::jsonb;
$$;

-- ---------- a skater keeps their own ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000c40a1');
do $$
begin
  insert into public.punch_cards (cards, updated_at) values (pg_temp.cards(), now());
  insert into public.warmups (routines, done, updated_at) values (pg_temp.routines(), pg_temp.done(), now());
  if (select jsonb_array_length(cards) from public.punch_cards) <> 2 then raise exception 'TEST FAILED: my punch cards were not kept'; end if;
  if (select jsonb_array_length(routines) + jsonb_array_length(done) from public.warmups) <> 3 then raise exception 'TEST FAILED: my warm-ups were not kept'; end if;
  -- A card removed and a routine deleted: the later change wins whole.
  update public.punch_cards set cards = pg_temp.cards() - 1, updated_at = now();
  update public.warmups set routines = '[]', updated_at = now();
  if (select jsonb_array_length(cards) from public.punch_cards) <> 1 or (select jsonb_array_length(routines) from public.warmups) <> 0 then
    raise exception 'TEST FAILED: a deletion was not kept';
  end if;
  -- Never a time far ahead of the account's clock.
  update public.punch_cards set updated_at = now() + interval '1 day';
  update public.warmups set updated_at = now() + interval '1 day';
  if (select updated_at from public.punch_cards) > now() + interval '6 minutes' or (select updated_at from public.warmups) > now() + interval '6 minutes' then
    raise exception 'TEST FAILED: a time from the future was kept';
  end if;
  -- The account is the signed-in one, whatever the page says.
  begin
    insert into public.punch_cards (user_id, cards, updated_at) values ('00000000-0000-0000-0000-0000000c40b1', '[]', now());
    raise exception 'TEST FAILED: punch cards were written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.warmups (user_id, updated_at) values ('00000000-0000-0000-0000-0000000c40b1', now());
    raise exception 'TEST FAILED: warm-ups were written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- nobody else can read or change them ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c40b1');
do $$
begin
  if (select count(*) from public.punch_cards) + (select count(*) from public.warmups) <> 0 then
    raise exception 'TEST FAILED: another skater could read someone''s punch cards or warm-ups';
  end if;
  update public.punch_cards set cards = '[]';
  update public.warmups set done = '[]';
  delete from public.punch_cards;
  delete from public.warmups;
end;
$$;
reset role;
do $$
begin
  if (select jsonb_array_length(cards) from public.punch_cards where user_id = '00000000-0000-0000-0000-0000000c40a1') <> 1
     or (select jsonb_array_length(done) from public.warmups where user_id = '00000000-0000-0000-0000-0000000c40a1') <> 2 then
    raise exception 'TEST FAILED: another skater changed or deleted someone''s punch cards or warm-ups';
  end if;
end;
$$;

-- Not before two-step sign-in, and not while the account is paused.
select pg_temp.act_as('00000000-0000-0000-0000-0000000c40a1', 'aal1');
do $$
begin
  if (select count(*) from public.punch_cards) + (select count(*) from public.warmups) <> 0 then
    raise exception 'TEST FAILED: read without two-step sign-in';
  end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c40c1');
do $$
begin
  begin
    insert into public.punch_cards (cards, updated_at) values ('[]', now());
    raise exception 'TEST FAILED: a paused account saved punch cards';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.warmups (updated_at) values (now());
    raise exception 'TEST FAILED: a paused account saved warm-ups';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- A visitor who isn't signed in: nothing at all.
reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.punch_cards;
    raise exception 'TEST FAILED: a visitor read punch cards';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.warmups;
    raise exception 'TEST FAILED: a visitor read warm-ups';
  exception when insufficient_privilege then null;
  end;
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
select pg_temp.act_as('00000000-0000-0000-0000-0000000c40a1');
do $$
declare
  c text := pg_temp.cards()::text;
  r text := pg_temp.routines()::text;
  d text := pg_temp.done()::text;
  cards text := 'update public.punch_cards set cards = %L';
  rout text := 'update public.warmups set routines = %L';
  done text := 'update public.warmups set done = %L';
begin
  update public.punch_cards set cards = pg_temp.cards(), updated_at = now();
  update public.warmups set routines = pg_temp.routines(), done = pg_temp.done(), updated_at = now();
  perform pg_temp.refused(format(cards, replace(c, '"used": 8', '"used": 11')), 'more punches used than the card has');
  perform pg_temp.refused(format(cards, replace(c, '"used": 8', '"used": -1')), 'a negative punch count');
  perform pg_temp.refused(format(cards, replace(c, '"punches": 10', '"punches": 101')), 'a card of 101 punches');
  perform pg_temp.refused(format(cards, replace(c, '"punches": 10', '"punches": 10.5')), 'half a punch');
  perform pg_temp.refused(format(cards, replace(c, '"until": "2026-12-31"', '"until": ""')), 'a pass with no last day');
  perform pg_temp.refused(format(cards, replace(c, '"punches": 0}', '"punches": 5}')), 'a pass with punches');
  perform pg_temp.refused(format(cards, replace(c, '"kind": "pass"', '"kind": "voucher"')), 'a kind that isn''t on the menu');
  perform pg_temp.refused(format(cards, replace(c, '"rink": "kent"', '"rink": "<b>Kent</b>"')), 'a rink that isn''t an id');
  perform pg_temp.refused(format(cards, replace(c, '"bought": "2026-11-01"', '"bought": "2026-02-31"')), 'a day that doesn''t exist');
  perform pg_temp.refused(format(cards, replace(c, '"price": 12000', '"price": 1000001')), 'a price past $10,000');
  perform pg_temp.refused(format(cards, replace(c, '"price": 12000', '"price": 120.5')), 'a price in parts of a cent');
  perform pg_temp.refused(format(cards, replace(c, '"price": 12000', '"price": "120"')), 'a price as text');
  perform pg_temp.refused(format(cards, replace(c, '"price": 12000', '"price": 12000, "note": "front desk"')), 'typed text on a card');
  perform pg_temp.refused(format(cards, replace(c, '"card-2"', '"card-1"')), 'one card twice');
  perform pg_temp.refused(format(cards, (select jsonb_agg(jsonb_set(pg_temp.cards() -> 0, '{id}', to_jsonb('c' || g))) from generate_series(1, 31) g)::text), '31 cards');
  perform pg_temp.refused('update public.punch_cards set cards = null', 'no card list at all');
  perform pg_temp.refused(format(rout, replace(r, '"jog"', '"backflip"')), 'a move that isn''t on the list');
  perform pg_temp.refused(format(rout, replace(r, '"sec": 60', '"sec": 61')), 'seconds that aren''t on the list');
  perform pg_temp.refused(format(rout, replace(r, '"kind": "warm"', '"kind": "hot"')), 'a kind that isn''t warm or cool');
  perform pg_temp.refused(format(rout, replace(r, '"r-1"', '"b-warm-quick"')), 'a routine taking a built-in id');
  perform pg_temp.refused(format(rout, replace(r, 'Before freestyle', repeat('x', 41))), 'a name over 40 characters');
  perform pg_temp.refused(format(rout, replace(r, 'Before freestyle', 'Before\nfreestyle')), 'a name with a control character');
  perform pg_temp.refused(format(rout, replace(r, 'Before freestyle', ' Before freestyle')), 'a name with a space at the start');
  perform pg_temp.refused(format(rout, jsonb_build_array(jsonb_set(pg_temp.routines() -> 0, '{steps}', '[]'))::text), 'a routine with no steps');
  perform pg_temp.refused(format(rout, replace(r, '"move": "jog"}', '"move": "jog", "how": "fast"}')), 'typed text on a step');
  perform pg_temp.refused(format(rout, jsonb_build_array(jsonb_set(pg_temp.routines() -> 0, '{steps}', (select jsonb_agg('{"move":"jog","sec":15}'::jsonb) from generate_series(1, 21))))::text), '21 steps');
  perform pg_temp.refused(format(rout, (select jsonb_agg(jsonb_set(pg_temp.routines() -> 0, '{id}', to_jsonb('r' || g))) from generate_series(1, 21) g)::text), '21 routines');
  perform pg_temp.refused(format(done, replace(d, '"sec": 300', '"sec": 3601')), 'a routine finished in over an hour');
  perform pg_temp.refused(format(done, replace(d, '"sec": 300', '"sec": 0')), 'a routine finished in no time');
  perform pg_temp.refused(format(done, replace(d, '"2026-12-12"', '"yesterday"')), 'a finished day that isn''t a day');
  perform pg_temp.refused(format(done, (select jsonb_agg(pg_temp.done() -> 0) from generate_series(1, 1001))::text), '1,001 finished routines');
end;
$$;
reset role;
do $$
begin
  if (select cards from public.punch_cards where user_id = '00000000-0000-0000-0000-0000000c40a1') <> pg_temp.cards()
     or (select routines from public.warmups where user_id = '00000000-0000-0000-0000-0000000c40a1') <> pg_temp.routines()
     or (select done from public.warmups where user_id = '00000000-0000-0000-0000-0000000c40a1') <> pg_temp.done() then
    raise exception 'TEST FAILED: a refused change was kept';
  end if;
end;
$$;

-- ---------- deleted with the account ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000c40a1';
do $$
begin
  if exists (select 1 from public.punch_cards where user_id = '00000000-0000-0000-0000-0000000c40a1')
     or exists (select 1 from public.warmups where user_id = '00000000-0000-0000-0000-0000000c40a1') then
    raise exception 'TEST FAILED: punch cards or warm-ups outlived the account';
  end if;
end;
$$;
