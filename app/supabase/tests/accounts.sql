-- Tries to break the accounts rules in a real Postgres (CI runs it after every migration and stub_supabase.sql).
-- Every check either passes quietly or stops the run with "TEST FAILED: ...". Made-up emails and names only.
\set ON_ERROR_STOP 1

-- Act as a signed-in user (or, with null, as a visitor with the public key).
-- aal: 'aal2' after two-step sign-in, 'aal1' with the password only. code_ago: seconds since the authenticator code was
-- given (null: not listed in the token's "amr").
create function pg_temp.act_as(uid uuid, aal text default 'aal2', code_ago integer default null) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object(
      'sub', uid, 'role', 'authenticated', 'aal', aal,
      'amr', case when code_ago is null then json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint - 60))
                  else json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint - 900),
                                        json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - code_ago)) end
    )::text, false);
  end if;
end;
$$;

-- A sign-up attempt as Supabase makes it: one row in auth.users. Returns the error message, or null if it went in.
create function pg_temp.try_signup(uid uuid, mail text, meta jsonb) returns text language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data) values (uid, mail, meta);
  return null;
exception when others then
  return sqlerrm;
end;
$$;

-- ---------- sign-ups switched off (as they start): an invite is needed ----------
do $$
declare msg text;
begin
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000001', 'stranger@example.com', '{"birth_year":"1990","birth_month":"1"}');
  if msg is null or msg !~ 'isn''t open yet' then raise exception 'TEST FAILED: with sign-ups off, a sign-up without an invite went in (%)', msg; end if;

  insert into public.invites (code, email) values ('AAAAAAAAAAA1', 'skater.one@example.com');
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000002', 'someone.else@example.com', '{"birth_year":"1990","birth_month":"1","invite":"AAAAAAAAAAA1"}');
  if msg is null then raise exception 'TEST FAILED: an invite worked for the wrong email'; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000003', 'skater.one@example.com', '{"birth_year":"1990","birth_month":"1","full_name":"Made Up"}');
  if msg is null then raise exception 'TEST FAILED: a sign-up with no invite code went in'; end if;
  if (select used_at from public.invites where code = 'AAAAAAAAAAA1') is not null then raise exception 'TEST FAILED: a refused sign-up used up the invite'; end if;

  -- The right invite and email: in, the invite used up, and no profile yet (that comes after two-step sign-in), whatever
  -- username or age the sign-up carried.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-00000000000a', 'skater.one@example.com', '{"birth_year":"1990","birth_month":"1","invite":"aaaaaaaaaaa1","username":"admin","age_band":"18+"}');
  if msg is not null then raise exception 'TEST FAILED: a good sign-up was refused: %', msg; end if;
  if (select used_by from public.invites where code = 'AAAAAAAAAAA1') <> '00000000-0000-0000-0000-00000000000a' then raise exception 'TEST FAILED: the invite was not used up'; end if;
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: a profile was made from the sign-up''s own words'; end if;

  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000005', 'skater.one@example.com', '{"birth_year":"1990","birth_month":"1","invite":"AAAAAAAAAAA1"}');
  if msg is null then raise exception 'TEST FAILED: an invite was used twice'; end if;

  insert into public.invites (code, email, expires_at) values ('CCCCCCCCCCC3', 'late@example.com', now() - interval '1 day');
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000006', 'late@example.com', '{"birth_year":"1990","birth_month":"1","invite":"CCCCCCCCCCC3"}');
  if msg is null then raise exception 'TEST FAILED: an expired invite worked'; end if;
end;
$$;

-- ---------- sign-ups switched on: an email is all it takes ----------
update public.kill_switches set enabled = true where name = 'signups';
do $$
declare msg text;
begin
  insert into public.invites (code, email) values ('DDDDDDDDDDD4', 'invited@example.com');
  msg := pg_temp.try_signup('00000000-0000-0000-0000-00000000000b', 'skater.two@example.com', '{"birth_year":"1990","birth_month":"1","invite":"DDDDDDDDDDD4"}');
  if msg is not null then raise exception 'TEST FAILED: with sign-ups on, a good sign-up was refused: %', msg; end if;
  if (select used_at from public.invites where code = 'DDDDDDDDDDD4') is not null then raise exception 'TEST FAILED: someone else''s invite was used up'; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-00000000000c', 'skater.three@example.com', '{"birth_year":"1990","birth_month":"1"}');
  if msg is not null then raise exception 'TEST FAILED: with sign-ups on, a plain sign-up was refused: %', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000007', null, '{"birth_year":"1990","birth_month":"1"}');
  if msg is null or msg !~ 'need an email' then raise exception 'TEST FAILED: an account with no email went in (%)', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000008', '', '{"birth_year":"1990","birth_month":"1"}');
  if msg is null then raise exception 'TEST FAILED: an account with an empty email went in'; end if;
end;
$$;
update public.kill_switches set enabled = false where name = 'signups';

-- The owner is added by hand, as BUILD.md says.
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'owner');

-- ---------- choosing a username and age, after two-step sign-in ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1');
do $$
begin
  perform public.create_my_profile('ice_fan', '18+');
  raise exception 'TEST FAILED: a profile was made without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
do $$
declare msg text;
begin
  msg := public.create_my_profile('c0ach_amy', '18+');
  if msg is null or msg !~ 'reserved for Skate Lodge' then raise exception 'TEST FAILED: a staff look-alike name was allowed (%)', msg; end if;
  msg := public.create_my_profile('skatelodge_help', '18+');
  if msg is null then raise exception 'TEST FAILED: a "skatelodge" name was allowed'; end if;
  msg := public.create_my_profile('Bad Name!', '18+');
  if msg is null then raise exception 'TEST FAILED: a name with spaces was allowed'; end if;
  msg := public.create_my_profile(repeat('x', 100000), '18+');
  if msg is null or msg !~ '3 to 20' then raise exception 'TEST FAILED: a very long name wasn''t stopped at its shape (%)', msg; end if;
  -- The age comes from the sign-up (0011): whatever the page sends is ignored.
  msg := public.create_my_profile('ice_fan', '12');
  if msg is not null then raise exception 'TEST FAILED: a good profile was refused: %', msg; end if;
  if (select age_band from public.profiles where username = 'ice_fan') <> '18+' then raise exception 'TEST FAILED: the page''s age answer was used'; end if;
  msg := public.create_my_profile('ice_fan_2', '14-17');
  if msg is null or msg !~ 'already chosen' then raise exception 'TEST FAILED: a profile was made twice (%)', msg; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$
declare msg text;
begin
  msg := public.create_my_profile('1ce_fan', '14-17');
  if msg is null or msg !~ 'looks just like' then raise exception 'TEST FAILED: a look-alike of a taken name was allowed (%)', msg; end if;
  msg := public.create_my_profile('storm_spin', '14-17');
  if msg is not null then raise exception 'TEST FAILED: the second skater was refused: %', msg; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$
declare msg text;
begin
  -- "rn" reads as "m", and 8 as b.
  msg := public.create_my_profile('storrn_spin', '18+');
  if msg is null or msg !~ 'looks just like' then raise exception 'TEST FAILED: "rn" for "m" got past the look-alike check (%)', msg; end if;
  msg := public.create_my_profile('4dm1n_8ob', '18+');
  if msg is null or msg !~ 'reserved for Skate Lodge' then raise exception 'TEST FAILED: "4dm1n" was allowed (%)', msg; end if;
end;
$$;
-- A blocked word doesn't refuse innocent names through the letter pairs ("porn" is not "pom"), and still catches digits.
reset role;
do $$
begin
  if public.username_problem('pompom_fan') is not null then raise exception 'TEST FAILED: an innocent name was refused (%)', public.username_problem('pompom_fan'); end if;
  if public.username_problem('sh1t_skates') is null then raise exception 'TEST FAILED: a blocked word with a look-alike digit got through'; end if;
end;
$$;

-- ---------- as a visitor with the public key ----------
reset role;
select pg_temp.act_as(null);
do $$
declare msg text;
begin
  begin
    perform 1 from public.profiles;
    raise exception 'TEST FAILED: a visitor could read profiles';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.invites;
    raise exception 'TEST FAILED: a visitor could read invites';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.make_invite('x@example.com');
    raise exception 'TEST FAILED: a visitor could make an invite';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_my_profile('visitor', '18+');
    raise exception 'TEST FAILED: a visitor could make a profile';
  exception when insufficient_privilege then null;
  end;
  -- Strangers can no longer test usernames.
  begin
    perform public.username_problem('anyone');
    raise exception 'TEST FAILED: a visitor could test usernames';
  exception when insufficient_privilege then null;
  end;
  -- The invite check says only what an invite holder knows.
  msg := public.check_invite('NOPE00000000', 'who@example.com');
  if msg !~ 'doesn''t match' then raise exception 'TEST FAILED: check_invite said %', msg; end if;
end;
$$;

-- ---------- as the first skater ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.practice_sessions (id, date, minutes, rink_id, rink_name, note, saved_at, synced_at) values ('s1', '2026-11-29', 60, 'kent', 'Kent Valley Ice Centre', 'made up', now(), '2001-01-01');
insert into public.practice_entries (session_id, position, skill_id, landed, fell, target_landed, target_of) values ('s1', 0, 'pre-free-skate.waltz-jump', 3, 1, 3, 5);
insert into public.jump_results (id, jump, level, tried, outcome, saved_at, turns_low, turns_high) values ('j1', 'salchow', 1, 1, 'landed', now(), 1, 1.5);
insert into public.practice_plans (booked_min, items) values (60, '[]');
do $$
declare msg text;
begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'TEST FAILED: a skater sees other profiles'; end if;
  if (select synced_at from public.practice_sessions where id = 's1') < now() - interval '1 minute' then raise exception 'TEST FAILED: the phone set synced_at'; end if;
  begin
    insert into public.practice_sessions (user_id, id, date, minutes, saved_at) values ('00000000-0000-0000-0000-00000000000b', 'x', '2026-11-29', 10, now());
    raise exception 'TEST FAILED: a skater wrote a session for another skater';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('far', '2200-01-01', 10, now());
    raise exception 'TEST FAILED: a session dated 2200 was kept';
  exception when check_violation then null;
  end;
  begin
    update public.practice_plans set items = (select jsonb_agg(repeat('x', 1000)) from generate_series(1, 20));
    raise exception 'TEST FAILED: a 20 KB plan was kept';
  exception when check_violation then null;
  end;
  if not public.am_i_owner() then raise exception 'TEST FAILED: the owner isn''t seen as the owner'; end if;
  msg := public.make_invite('Friend@Example.com', 7);
  if msg !~ '^[A-F0-9]{12}$' then raise exception 'TEST FAILED: make_invite gave %', msg; end if;
end;
$$;

-- ---------- as the second skater ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$
declare n integer;
begin
  select count(*) into n from public.practice_sessions;
  if n <> 0 then raise exception 'TEST FAILED: one skater sees another''s sessions'; end if;
  select count(*) into n from public.practice_entries;
  if n <> 0 then raise exception 'TEST FAILED: one skater sees another''s entries'; end if;
  select count(*) into n from public.jump_results;
  if n <> 0 then raise exception 'TEST FAILED: one skater sees another''s jumps'; end if;
  update public.practice_sessions set note = 'changed' where id = 's1';
  delete from public.jump_results where id = 'j1';
  if public.am_i_owner() then raise exception 'TEST FAILED: a skater is seen as the owner'; end if;
  begin
    perform public.make_invite('x@example.com');
    raise exception 'TEST FAILED: a skater who is not the owner made an invite';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- back as the owner of the database: nothing was changed by the second skater ----------
reset role;
do $$
begin
  if (select note from public.practice_sessions where id = 's1') <> 'made up' then raise exception 'TEST FAILED: another skater changed a session'; end if;
  if not exists (select 1 from public.jump_results where id = 'j1') then raise exception 'TEST FAILED: another skater deleted a jump'; end if;
  if not exists (select 1 from public.invites where email = 'friend@example.com' and made_by = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: the owner''s invite wasn''t saved'; end if;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules: %', (select string_agg(table_name, ', ') from public.tables_without_rules()); end if;
end;
$$;

-- ---------- with the password only (no two-step code yet): nothing in the account ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1');
do $$
declare n integer;
begin
  select count(*) into n from public.practice_sessions;
  if n <> 0 then raise exception 'TEST FAILED: sessions were readable without two-step sign-in'; end if;
  select count(*) into n from public.profiles;
  if n <> 0 then raise exception 'TEST FAILED: the profile was readable without two-step sign-in'; end if;
  if public.am_i_owner() then raise exception 'TEST FAILED: owner without two-step sign-in'; end if;
  begin
    insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('j9', 'loop', 1, 1, 'fell', now());
    raise exception 'TEST FAILED: a jump was saved without two-step sign-in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.make_invite('x@example.com');
    raise exception 'TEST FAILED: an invite was made without two-step sign-in';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- two-step sign-in but no username chosen yet: nothing in the account ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$
begin
  insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('j9', 'loop', 1, 1, 'fell', now());
  raise exception 'TEST FAILED: a jump was saved by an account with no profile';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- skeleton points, and how much one account can keep ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.jump_results (id, jump, level, tried, outcome, saved_at, points)
  values ('j2', 'toe-loop', 1, 1, 'landed', now(), '{"w":1080,"h":1920,"fps":60,"from":0,"frames":[[[0.5,0.5,1]],null]}');
do $$
begin
  if (select points from public.jump_results where id = 'j2') is null then raise exception 'TEST FAILED: skeleton points weren''t kept'; end if;
  begin
    insert into public.jump_results (id, jump, level, tried, outcome, saved_at, points)
      values ('j3', 'toe-loop', 1, 1, 'landed', now(), jsonb_build_object('frames', (select jsonb_agg(null::integer) from generate_series(1, 600))));
    raise exception 'TEST FAILED: 600 frames of points were kept';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.jump_results (id, jump, level, tried, outcome, saved_at)
  select 'many-' || n, 'waltz', 1, 1, 'landed', now() from generate_series(1, 2000) n;
do $$
begin
  begin
    insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('one-too-many', 'waltz', 1, 1, 'landed', now());
    raise exception 'TEST FAILED: a 2,001st Jump Lab result was kept';
  exception when program_limit_exceeded then null;
  end;
  -- Changing one that's already there still works at the limit.
  insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('many-1', 'waltz', 1, 1, 'fell', now())
    on conflict (user_id, id) do update set outcome = excluded.outcome;
  if (select outcome from public.jump_results where id = 'many-1') <> 'fell' then raise exception 'TEST FAILED: a result couldn''t be changed at the limit'; end if;
end;
$$;

-- ---------- deleting an account: the code again, just before ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
do $$
begin
  perform public.delete_my_account();
  raise exception 'TEST FAILED: an account was deleted with no recent code';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2', 600);
do $$
begin
  perform public.delete_my_account();
  raise exception 'TEST FAILED: an account was deleted with a code from 10 minutes ago';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1', 10);
do $$
begin
  perform public.delete_my_account();
  raise exception 'TEST FAILED: an account was deleted without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2', 10);
select public.delete_my_account();
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: the account was not deleted'; end if;
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: the profile stayed'; end if;
  if exists (select 1 from public.practice_sessions where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: sessions stayed'; end if;
  if exists (select 1 from public.practice_entries where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: entries stayed'; end if;
  if exists (select 1 from public.jump_results where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: jumps stayed'; end if;
  if exists (select 1 from public.staff where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'TEST FAILED: the staff row stayed'; end if;
  if not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000b') then raise exception 'TEST FAILED: another account went too'; end if;
end;
$$;

select 'all account checks passed' as result;
