-- Tries to break the check-in and passport rules in a real Postgres (CI runs it after accounts.sql).
-- Every check either passes quietly or stops the run with "TEST FAILED: ...". Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  end if;
end;
$$;

-- Four made-up skaters: three with a profile (the fourth is for CI's "several at once" test), one who hasn't chosen a
-- username yet.
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'stamp.one@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'stamp.two@example.com'),
  ('00000000-0000-0000-0000-0000000000f3', 'stamp.three@example.com'),
  ('00000000-0000-0000-0000-0000000000f4', 'stamp.four@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values
  ('00000000-0000-0000-0000-0000000000f1', 'stamp_one', '18+'),
  ('00000000-0000-0000-0000-0000000000f2', 'stamp_two', '14-17'),
  ('00000000-0000-0000-0000-0000000000f4', 'stamp_four', '18+');

-- ---------- what is kept: no coordinates, anywhere ----------
do $$
begin
  if (select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'checkins') <> 'at,reported_at,rink_id,user_id' then
    raise exception 'TEST FAILED: a check-in keeps more than the rink and its times';
  end if;
  if (select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'rink_stamps') <> 'first_visit,rink_id,user_id,visits' then
    raise exception 'TEST FAILED: a stamp keeps more than the rink, the first visit and a count';
  end if;
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'check_in' and p.pronargs <> 1) then
    raise exception 'TEST FAILED: check_in takes more than the rink';
  end if;
end;
$$;

-- ---------- who may check in ----------
reset role;
select pg_temp.act_as(null);
do $$
begin
  begin
    perform public.check_in('kent');
    raise exception 'TEST FAILED: a visitor checked in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.rink_stamps;
    raise exception 'TEST FAILED: a visitor could read stamps';
  exception when insufficient_privilege then null;
  end;
  if not exists (select 1 from public.rinks where id = 'kent' and lat is not null) then raise exception 'TEST FAILED: the rinks have no places'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1', 'aal1');
do $$
begin
  perform public.check_in('kent');
  raise exception 'TEST FAILED: a check-in without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f3');
do $$
begin
  perform public.check_in('kent');
  raise exception 'TEST FAILED: a check-in by an account with no username yet';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- the first skater checks in ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
do $$
declare r jsonb;
begin
  r := public.check_in('no-such-rink');
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a check-in at a rink not on the list: %', r; end if;

  r := public.check_in('kent');
  if not (r ->> 'ok')::boolean or not (r ->> 'new_stamp')::boolean or (r ->> 'visits')::int <> 1 then raise exception 'TEST FAILED: the first check-in gave %', r; end if;
  if (r ->> 'first_visit')::date <> (now() at time zone 'America/Los_Angeles')::date then raise exception 'TEST FAILED: the first visit isn''t today at the rink: %', r; end if;

  -- Again within 45 minutes (the same session): nothing more.
  r := public.check_in('kent');
  if not (r ->> 'again')::boolean or (r ->> 'visits')::int <> 1 then raise exception 'TEST FAILED: checking in twice for one session counted twice: %', r; end if;

  if (select count(*) from public.rink_stamps) <> 1 then raise exception 'TEST FAILED: a skater doesn''t see their own stamp'; end if;
  begin
    perform 1 from public.checkins;
    raise exception 'TEST FAILED: a skater could read check-ins';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.rink_stamps (rink_id, first_visit, visits) values ('bremerton', '2026-01-01', 50);
    raise exception 'TEST FAILED: a skater wrote a stamp by hand';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.rink_stamps set visits = 99;
    raise exception 'TEST FAILED: a skater changed a stamp''s count';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.rink_stamps;
    raise exception 'TEST FAILED: a skater deleted a stamp by hand';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.forget_old_checkins();
    raise exception 'TEST FAILED: a skater ran the clean-up';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- the second skater sees none of it, and can't be at two far-apart rinks at once ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
do $$
declare r jsonb;
begin
  if (select count(*) from public.rink_stamps) <> 0 then raise exception 'TEST FAILED: one skater sees another''s stamps'; end if;
  r := public.check_in('kent');
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: %', r; end if;
  r := public.check_in('everett');
  if (r ->> 'ok')::boolean or r ->> 'why' !~ 'too recently' then raise exception 'TEST FAILED: Kent then Everett at the same moment was allowed: %', r; end if;
end;
$$;

-- ---------- a back-to-back session 50 minutes later counts (the owner, 2026-11-29) ----------
reset role;
update public.checkins set at = now() - interval '50 minutes' where user_id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
do $$
declare r jsonb;
begin
  r := public.check_in('kent');
  if (r ->> 'again')::boolean or (r ->> 'visits')::int <> 2 then raise exception 'TEST FAILED: a back-to-back session didn''t count: %', r; end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.checkins where user_id = '00000000-0000-0000-0000-0000000000f1') <> 1 then raise exception 'TEST FAILED: more than the latest check-in per rink was kept'; end if;
end;
$$;

-- ---------- 5 hours later: the old check-in is forgotten, and a new visit counts ----------
reset role;
update public.checkins set at = now() - interval '5 hours' where user_id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
do $$
declare r jsonb;
begin
  r := public.check_in('kent');
  if (r ->> 'again')::boolean or (r ->> 'new_stamp')::boolean or (r ->> 'visits')::int <> 3 then raise exception 'TEST FAILED: a visit 5 hours later gave %', r; end if;
end;
$$;
-- At most 3 different rinks in 4 hours (spread out in time, so that travelling between them is possible).
reset role;
update public.checkins set at = now() - interval '3 hours' where user_id = '00000000-0000-0000-0000-0000000000f1' and rink_id = 'kent';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
do $$
declare r jsonb;
begin
  r := public.check_in('bremerton');
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a second rink 3 hours later was refused: %', r; end if;
end;
$$;
reset role;
update public.checkins set at = now() - interval '2 hours' where user_id = '00000000-0000-0000-0000-0000000000f1' and rink_id = 'bremerton';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
do $$
declare r jsonb;
begin
  r := public.check_in('kraken');
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a third rink 2 hours later was refused: %', r; end if;
end;
$$;
reset role;
update public.checkins set at = now() - interval '1 hour' where user_id = '00000000-0000-0000-0000-0000000000f1' and rink_id = 'kraken';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
do $$
declare r jsonb;
begin
  r := public.check_in('bellevue');
  if (r ->> 'ok')::boolean or r ->> 'why' !~ '3 rinks' then raise exception 'TEST FAILED: a fourth rink in 4 hours was allowed: %', r; end if;
  -- Another session at a rink already checked in at is always fine.
  r := public.check_in('kraken');
  if not (r ->> 'ok')::boolean or (r ->> 'again')::boolean or (r ->> 'visits')::int <> 2 then raise exception 'TEST FAILED: another session at a rink already on the list was refused: %', r; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.checkins where at < now() - interval '4 hours') then raise exception 'TEST FAILED: a check-in older than 4 hours was kept'; end if;
  if (select count(*) from public.checkins where user_id = '00000000-0000-0000-0000-0000000000f1') <> 3 then raise exception 'TEST FAILED: the wrong check-ins were kept'; end if;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules: %', (select string_agg(table_name, ', ') from public.tables_without_rules()); end if;
end;
$$;

-- ---------- deleting the account takes the stamps and check-ins with it ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f1';
do $$
begin
  if exists (select 1 from public.rink_stamps where user_id = '00000000-0000-0000-0000-0000000000f1') then raise exception 'TEST FAILED: stamps stayed'; end if;
  if exists (select 1 from public.checkins where user_id = '00000000-0000-0000-0000-0000000000f1') then raise exception 'TEST FAILED: check-ins stayed'; end if;
end;
$$;

select 'all passport checks passed' as result;
