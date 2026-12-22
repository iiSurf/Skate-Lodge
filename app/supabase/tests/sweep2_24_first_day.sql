-- Sweep 2, slice 24: the first-day record (0045) from outside: a visitor, a skater before two-step sign-in, odd levels,
-- and deletion with the account. Expected to pass (no BUG here). Made-up emails and names only.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000024fd01', 'sw24.a@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-00000024fd01', 'sw_fd_ann', '13-17', now() - interval '1 day');

-- A visitor reads and writes nothing.
set role anon;
do $$
begin
  begin
    perform count(*) from public.first_day;
    raise exception 'TEST FAILED: a visitor could read first_day';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- Before two-step sign-in: nothing kept.
select pg_temp.act_as('00000000-0000-0000-0000-00000024fd01', 'aal1');
do $$
begin
  begin
    insert into public.first_day (seen, updated_at) values (true, now());
    raise exception 'TEST FAILED: kept before two-step sign-in';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- Odd levels are refused, a long or multi-line one too; a plain one is kept.
select pg_temp.act_as('00000000-0000-0000-0000-00000024fd01');
do $$
declare bad text;
begin
  foreach bad in array array[E'lts-basic/basic-1\n', 'LTS/basic', 'a/b/c', '/b', 'a/', repeat('a', 41) || '/b', '<b>/x', 'a b/c'] loop
    begin
      insert into public.first_day (seen, level, updated_at) values (true, bad, now());
      raise exception 'TEST FAILED: odd level kept: %', bad;
    exception when check_violation then null;
    end;
  end loop;
  insert into public.first_day (seen, level, updated_at) values (true, 'lts-basic/basic-1', now());
  begin
    update public.first_day set updated_at = '1999-12-31';
    raise exception 'TEST FAILED: a time before 2000 was kept';
  exception when check_violation then null;
  end;
end;
$$;
reset role;

-- Deleted with the account.
delete from auth.users where id = '00000000-0000-0000-0000-00000024fd01';
do $$
begin
  if exists (select 1 from public.first_day where user_id = '00000000-0000-0000-0000-00000024fd01') then
    raise exception 'TEST FAILED: the first-day record outlived the account';
  end if;
end;
$$;
select 'sweep2_24 ok';
