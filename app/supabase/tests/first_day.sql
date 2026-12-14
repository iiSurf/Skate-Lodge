-- Tries to break the first-day setup's record (0045) in a real Postgres: whether the setup was shown, "Not now" on
-- Home's card, and the level last picked, which only the skater may read or change. Made-up emails and names only.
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
  ('00000000-0000-0000-0000-0000000c45a1', 'first.a@example.com'), ('00000000-0000-0000-0000-0000000c45b1', 'first.b@example.com'),
  ('00000000-0000-0000-0000-0000000c45c1', 'first.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000c45a1', 'new_nell', '13-17', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000c45b1', 'nosy_nico', '18+', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000c45c1', 'paused_pam', '18+', now() - interval '1 day');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000c45c1';

-- ---------- a skater keeps their own ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000c45a1');
do $$
begin
  insert into public.first_day (seen, level, updated_at) values (true, 'lts-freeskate/pre-free-skate', now());
  if (select count(*) from public.first_day where seen and not not_now and level = 'lts-freeskate/pre-free-skate') <> 1 then
    raise exception 'TEST FAILED: my first-day record was not kept';
  end if;
  update public.first_day set not_now = true, level = null, updated_at = now();
  if (select count(*) from public.first_day where not_now and level is null) <> 1 then raise exception 'TEST FAILED: a change was not kept'; end if;
  -- Never a time far ahead of the account's clock.
  update public.first_day set updated_at = now() + interval '1 day';
  if (select updated_at from public.first_day) > now() + interval '6 minutes' then raise exception 'TEST FAILED: a time from the future was kept'; end if;
  -- The account is the signed-in one, whatever the page says.
  begin
    insert into public.first_day (user_id, seen, updated_at) values ('00000000-0000-0000-0000-0000000c45b1', true, now());
    raise exception 'TEST FAILED: a first-day record was written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
  -- One record an account.
  begin
    insert into public.first_day (seen, updated_at) values (true, now());
    raise exception 'TEST FAILED: a second first-day record was kept';
  exception when unique_violation then null;
  end;
end;
$$;

-- ---------- nobody else can read or change it ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c45b1');
do $$
begin
  if (select count(*) from public.first_day) <> 0 then raise exception 'TEST FAILED: another skater could read someone''s first-day record'; end if;
  update public.first_day set seen = false, not_now = false;
  delete from public.first_day;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.first_day where user_id = '00000000-0000-0000-0000-0000000c45a1' and seen and not_now) <> 1 then
    raise exception 'TEST FAILED: another skater changed or deleted someone''s first-day record';
  end if;
end;
$$;

-- Not before two-step sign-in, and not while the account is paused.
select pg_temp.act_as('00000000-0000-0000-0000-0000000c45a1', 'aal1');
do $$
begin
  if (select count(*) from public.first_day) <> 0 then raise exception 'TEST FAILED: read without two-step sign-in'; end if;
  begin
    update public.first_day set not_now = false;
    if exists (select 1 from public.first_day) then raise exception 'TEST FAILED: changed without two-step sign-in'; end if;
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.first_day where user_id = '00000000-0000-0000-0000-0000000c45a1' and not_now) <> 1 then
    raise exception 'TEST FAILED: changed without two-step sign-in';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000c45c1');
do $$
begin
  begin
    insert into public.first_day (seen, updated_at) values (true, now());
    raise exception 'TEST FAILED: a paused account saved a first-day record';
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
    perform 1 from public.first_day;
    raise exception 'TEST FAILED: a visitor read a first-day record';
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
select pg_temp.act_as('00000000-0000-0000-0000-0000000c45a1');
do $$
begin
  update public.first_day set level = 'lts-basic/basic-6', updated_at = now();
  perform pg_temp.refused($q$update public.first_day set level = 'Pre-Free Skate'$q$, 'a level that is typed words, not a key');
  perform pg_temp.refused($q$update public.first_day set level = '<b>lts</b>/x'$q$, 'a level with markup in it');
  perform pg_temp.refused($q$update public.first_day set level = 'lts-basic/basic-6/extra'$q$, 'a level with an extra part');
  perform pg_temp.refused(format('update public.first_day set level = %L', 'lts-basic/' || repeat('x', 41)), 'a level over 40 characters a part');
  perform pg_temp.refused($q$update public.first_day set level = ''$q$, 'an empty level');
  perform pg_temp.refused('update public.first_day set seen = null', 'no answer for seen');
  perform pg_temp.refused('update public.first_day set not_now = null', 'no answer for not now');
  perform pg_temp.refused($q$update public.first_day set updated_at = '1999-01-01'$q$, 'a time before 2000');
end;
$$;
reset role;
do $$
begin
  if (select level from public.first_day where user_id = '00000000-0000-0000-0000-0000000c45a1') <> 'lts-basic/basic-6' then
    raise exception 'TEST FAILED: a refused change was kept';
  end if;
end;
$$;

-- ---------- deleted with the account ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000c45a1';
do $$
begin
  if exists (select 1 from public.first_day where user_id = '00000000-0000-0000-0000-0000000c45a1') then
    raise exception 'TEST FAILED: the first-day record outlived the account';
  end if;
end;
$$;
