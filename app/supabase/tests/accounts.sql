-- Tries to break the accounts rules in a real Postgres (CI runs it after the migrations and stub_supabase.sql).
-- Every check either passes quietly or stops the run with "TEST FAILED: ...". Made-up emails and names only.
\set ON_ERROR_STOP 1

-- Act as a signed-in user (or, with null, as a visitor with the public key).
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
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

do $$
declare msg text;
begin
  -- No invite at all: refused.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000001', 'stranger@example.com', '{"username":"stranger","age_band":"18+"}');
  if msg is null or msg !~ 'invite only' then raise exception 'TEST FAILED: a sign-up without an invite went in (%)', msg; end if;

  -- An invite for a different email: refused.
  insert into public.invites (code, email) values ('AAAAAAAAAAA1', 'skater.one@example.com');
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000002', 'someone.else@example.com', '{"invite":"AAAAAAAAAAA1","username":"someone","age_band":"18+"}');
  if msg is null then raise exception 'TEST FAILED: an invite worked for the wrong email'; end if;

  -- A Google-style sign-up (no invite in it) for an invited email: refused.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000003', 'skater.one@example.com', '{"full_name":"Made Up"}');
  if msg is null then raise exception 'TEST FAILED: a sign-up with no invite code went in'; end if;

  -- Reserved, look-alike and blocked names, and a bad age answer: refused, and the invite stays unused.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000004', 'skater.one@example.com', '{"invite":"AAAAAAAAAAA1","username":"c0ach_amy","age_band":"18+"}');
  if msg is null or msg !~ 'kept for Skate Lodge' then raise exception 'TEST FAILED: a staff look-alike name went in (%)', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000004', 'skater.one@example.com', '{"invite":"AAAAAAAAAAA1","username":"skatelodge_help","age_band":"18+"}');
  if msg is null then raise exception 'TEST FAILED: a "skatelodge" name went in'; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000004', 'skater.one@example.com', '{"invite":"AAAAAAAAAAA1","username":"Bad Name!","age_band":"18+"}');
  if msg is null then raise exception 'TEST FAILED: a name with spaces went in'; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000004', 'skater.one@example.com', '{"invite":"AAAAAAAAAAA1","username":"ice_fan","age_band":"12"}');
  if msg is null then raise exception 'TEST FAILED: an age answer outside the two choices went in'; end if;
  if (select used_at from public.invites where code = 'AAAAAAAAAAA1') is not null then raise exception 'TEST FAILED: a refused sign-up used up the invite'; end if;

  -- The right invite, email, name and age: in, with a profile, and the invite used up.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-00000000000a', 'skater.one@example.com', '{"invite":"aaaaaaaaaaa1","username":"ice_fan","age_band":"18+"}');
  if msg is not null then raise exception 'TEST FAILED: a good sign-up was refused: %', msg; end if;
  if not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a' and username = 'ice_fan' and age_band = '18+') then
    raise exception 'TEST FAILED: no profile was made';
  end if;
  if (select used_by from public.invites where code = 'AAAAAAAAAAA1') <> '00000000-0000-0000-0000-00000000000a' then raise exception 'TEST FAILED: the invite was not used up'; end if;

  -- The same invite again: refused.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000005', 'skater.one@example.com', '{"invite":"AAAAAAAAAAA1","username":"ice_fan2","age_band":"18+"}');
  if msg is null then raise exception 'TEST FAILED: an invite was used twice'; end if;

  -- A second skater, 14 to 17, with a name that looks like the first one's: refused; then a different name works.
  insert into public.invites (code, email) values ('BBBBBBBBBBB2', 'skater.two@example.com');
  msg := pg_temp.try_signup('00000000-0000-0000-0000-00000000000b', 'skater.two@example.com', '{"invite":"BBBBBBBBBBB2","username":"1ce_fan","age_band":"14-17"}');
  if msg is null or msg !~ 'looks just like' then raise exception 'TEST FAILED: a look-alike of a taken name went in (%)', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-00000000000b', 'skater.two@example.com', '{"invite":"BBBBBBBBBBB2","username":"spin_queen","age_band":"14-17"}');
  if msg is not null then raise exception 'TEST FAILED: the second skater was refused: %', msg; end if;

  -- An invite that has run out: refused.
  insert into public.invites (code, email, expires_at) values ('CCCCCCCCCCC3', 'late@example.com', now() - interval '1 day');
  msg := pg_temp.try_signup('00000000-0000-0000-0000-000000000006', 'late@example.com', '{"invite":"CCCCCCCCCCC3","username":"late_one","age_band":"18+"}');
  if msg is null then raise exception 'TEST FAILED: an expired invite worked'; end if;
end;
$$;

-- The owner is added by hand, as BUILD.md says.
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'owner');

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
  -- The sign-up page's check works for a visitor, and says only what an invite holder knows.
  msg := public.check_signup('NOPE00000000', 'who@example.com', 'anyone');
  if msg !~ 'doesn''t match' then raise exception 'TEST FAILED: check_signup said %', msg; end if;
end;
$$;

-- ---------- as the first skater ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.practice_sessions (id, date, minutes, rink_id, rink_name, note, saved_at) values ('s1', '2026-11-29', 60, 'kent', 'Kent Valley Ice Centre', 'made up', now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell, target_landed, target_of) values ('s1', 0, 'pre-free-skate.waltz-jump', 3, 1, 3, 5);
insert into public.jump_results (id, jump, level, tried, outcome, saved_at, turns_low, turns_high) values ('j1', 'salchow', 1, 1, 'landed', now(), 1, 1.5);
insert into public.practice_plans (booked_min, items) values (60, '[]');
do $$
declare msg text;
begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'TEST FAILED: a skater sees other profiles'; end if;
  -- Writing a row for someone else: refused.
  begin
    insert into public.practice_sessions (user_id, id, date, minutes, saved_at) values ('00000000-0000-0000-0000-00000000000b', 'x', '2026-11-29', 10, now());
    raise exception 'TEST FAILED: a skater wrote a session for another skater';
  exception when insufficient_privilege then null;
  end;
  if not public.am_i_owner() then raise exception 'TEST FAILED: the owner isn''t seen as the owner'; end if;
  -- The owner can make an invite.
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

-- ---------- deleting an account takes everything with it ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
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
end;
$$;

select 'all account checks passed' as result;
