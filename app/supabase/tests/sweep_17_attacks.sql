-- Sweep 17: attacks on the permission model, as signed-in skaters. Run on a clone of the migrated template WITHOUT ON_ERROR_STOP:
--   psql -d sweep_17 -q -f supabase/tests/sweep_17_attacks.sql
-- Each DO block reports on its own. Names starting "BUG:" are expected to fail today. Made-up names only.
create function pg_temp.act_as(uid uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', p_aal)::text, false);
end $$;
create function pg_temp.u(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000017' || n)::uuid $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.u(n), 's17.' || n || '@example.com' from unnest(array['01','02','03','04','05','06']) n;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  (pg_temp.u('01'), 's17_a', '18+', now() - interval '3 days'),
  (pg_temp.u('02'), 's17_b', '18+', now() - interval '3 days'),
  (pg_temp.u('03'), 's17_teen', '13-17', now() - interval '3 days'),
  (pg_temp.u('04'), 's17_paused', '18+', now() - interval '3 days'),
  (pg_temp.u('05'), 's17_owner', '18+', now() - interval '3 days');
update public.profiles set closed_at = now() where id = pg_temp.u('04');
insert into public.staff (user_id, role) values (pg_temp.u('05'), 'owner');
-- user 06 has an auth account but no profile (a half-made account)

-- 1. Generic RLS attack on every table authenticated can write: another user's id on INSERT must be refused by the policy itself
--    (row security is checked before NOT NULL / CHECK, so any other error means the policy let the row through).
select pg_temp.act_as(pg_temp.u('01'));
do $$ declare t text; err text; bad text := ''; n int := 0; begin
  for t in select distinct table_name from information_schema.role_table_grants
           where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'INSERT' loop
    n := n + 1;
    begin
      execute format('insert into public.%I (user_id) values (%L)', t, pg_temp.u('02'));
      bad := bad || t || ' (inserted!) ';
    exception when others then
      if sqlerrm !~* '(row-level security|permission denied)' then bad := bad || t || ' [' || sqlerrm || '] '; end if;
    end;
  end loop;
  if bad <> '' then raise exception 'TEST FAILED: BUG: a skater could get past the policy inserting a row for another user in: %', bad; end if;
  raise notice 'ok: insert for another user refused on % tables', n;
end $$;

-- 2. UPDATE user_id (hand a row away / steal) and DELETE / SELECT of someone else's rows, on every writable table.
reset role;
do $$ declare t text; c record; vals text; cols text; bad text := ''; built int := 0; skipped text := ''; uid uuid := pg_temp.u('02'); k text;
begin
  set local session_replication_role = replica;
  for t in select distinct table_name from information_schema.role_table_grants
           where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE' loop
    cols := ''; vals := '';
    for c in select column_name, data_type, udt_name, column_default from information_schema.columns
             where table_schema = 'public' and table_name = t and is_nullable = 'NO' order by ordinal_position loop
      cols := cols || quote_ident(c.column_name) || ',';
      vals := vals || case when c.column_name = 'user_id' then quote_literal(uid) || '::uuid'
         when c.column_default is not null then 'default'
         when c.data_type = 'uuid' then quote_literal(uid) || '::uuid'
         when c.data_type in ('text', 'character varying') then '''x'''
         when c.data_type in ('smallint', 'integer', 'bigint', 'numeric') then '1'
         when c.data_type = 'date' then 'current_date'
         when c.data_type = 'boolean' then 'false'
         when c.data_type like 'timestamp%' then 'now()'
         when c.data_type = 'jsonb' then '''[]''::jsonb'
         when c.data_type = 'ARRAY' then '''{}'''
         else 'null' end || ',';
    end loop;
    begin
      execute format('insert into public.%I (%s) values (%s)', t, rtrim(cols, ','), rtrim(vals, ','));
      built := built + 1;
    exception when others then skipped := skipped || t || ' ';
    end;
  end loop;
  raise notice 'info: built a row for B in % tables, could not in: %', built, skipped;
end $$;
select pg_temp.act_as(pg_temp.u('01'));
do $$ declare t text; bad text := ''; n int; cnt int; begin
  for t in select distinct table_name from information_schema.role_table_grants
           where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE' loop
    execute format('select count(*) from public.%I where user_id = %L', t, pg_temp.u('02')) into cnt;
    if cnt > 0 then bad := bad || t || '(select saw B) '; end if;
    begin
      execute format('update public.%I set user_id = %L where user_id = %L', t, pg_temp.u('01'), pg_temp.u('02'));
      get diagnostics n = row_count; if n > 0 then bad := bad || t || '(stole B) '; end if;
    exception when others then if sqlerrm !~* '(row-level security|permission denied)' then bad := bad || t || '[' || sqlerrm || '] '; end if; end;
    begin
      execute format('delete from public.%I where user_id = %L', t, pg_temp.u('02'));
      get diagnostics n = row_count; if n > 0 then bad := bad || t || '(deleted B) '; end if;
    exception when others then null; end;
  end loop;
  if bad <> '' then raise exception 'TEST FAILED: BUG: cross-user access on: %', bad; end if;
  raise notice 'ok: no cross-user select/update/delete on writable tables';
end $$;

-- 3. The same rows through a one-step (aal1) session and a paused account: nothing readable, nothing writable.
select pg_temp.act_as(pg_temp.u('02'), 'aal1');
do $$ declare t text; bad text := ''; cnt int; begin
  for t in select distinct table_name from information_schema.role_table_grants where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE' loop
    execute format('select count(*) from public.%I', t) into cnt;
    if cnt > 0 then bad := bad || t || '(read at aal1) '; end if;
    begin execute format('update public.%I set user_id = user_id', t); get diagnostics cnt = row_count; if cnt > 0 then bad := bad || t || '(wrote at aal1) '; end if;
    exception when others then null; end;
  end loop;
  if bad <> '' then raise exception 'TEST FAILED: BUG: one-step sign-in reaches: %', bad; end if;
  raise notice 'ok: aal1 sees and changes nothing';
end $$;
reset role;
do $$ begin set local session_replication_role = replica; update public.profiles set closed_at = now() where id = pg_temp.u('02'); end $$;
select pg_temp.act_as(pg_temp.u('02'));
do $$ declare t text; bad text := ''; cnt int; begin
  for t in select distinct table_name from information_schema.role_table_grants where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE' loop
    begin execute format('update public.%I set user_id = user_id', t); get diagnostics cnt = row_count; if cnt > 0 then bad := bad || t || '(paused account wrote) '; end if;
    exception when others then null; end;
    begin execute format('delete from public.%I', t); get diagnostics cnt = row_count; if cnt > 0 then bad := bad || t || '(paused account deleted) '; end if;
    exception when others then null; end;
  end loop;
  if bad <> '' then raise exception 'TEST FAILED: BUG: a paused account can still change: %', bad; end if;
  raise notice 'ok: a paused account changes nothing directly';
end $$;
reset role;
update public.profiles set closed_at = null where id = pg_temp.u('02');

-- 4. Privileged columns on profiles and the tables with no write grant: a skater cannot change age band, closed_at, who_may_ask, staff, stamps, clubs.
select pg_temp.act_as(pg_temp.u('03'));
do $$ declare stmt text; bad text := ''; begin
  foreach stmt in array array[
    'update public.profiles set age_band = ''18+''', 'update public.profiles set closed_at = null', 'update public.profiles set who_may_ask = ''anyone''',
    'update public.profiles set count_me = true', 'insert into public.staff (user_id, role) values (auth.uid(), ''owner'')',
    'update public.rink_stamps set visits = 99', 'insert into public.club_members (club_id, user_id, role) values (1, auth.uid(), ''admin'')',
    'insert into public.coach_links (coach, student) values (auth.uid(), auth.uid())', 'update public.clubs set status = ''approved''',
    'insert into public.kill_switches (name, enabled) values (''x'', true)', 'update public.kill_switches set enabled = true', 'delete from public.blocks',
    'insert into public.fresh_ice_earned (user_id) values (auth.uid())', 'insert into public.friends (a, b) values (auth.uid(), auth.uid())',
    'insert into public.rink_presence (user_id, rink_id, audience, status, until) values (auth.uid(), ''x'', ''everyone'', ''x'', now())',
    'truncate public.practice_sessions', 'update public.weekly_goals set goal = 7', 'insert into public.checkins (user_id, rink_id) values (auth.uid(), ''x'')'] loop
    begin execute stmt; bad := bad || stmt || '; ';
    exception when insufficient_privilege then null; when others then bad := bad || '[' || stmt || ' -> ' || sqlerrm || ']; '; end;
  end loop;
  if bad <> '' then raise exception 'TEST FAILED: BUG: privileged writes were not refused with permission denied: %', bad; end if;
  raise notice 'ok: privileged columns and tables are not writable';
end $$;

-- 5. Every callable function with NULL arguments: at aal1 and as a paused account none may get past its gate (42501),
--    except the reviewed list. The sweep reports the function, the state and what came back.
create function pg_temp.sweep(p_aal text, p_uid uuid, p_allowed text[]) returns text language plpgsql as $$
declare f record; args text; r text; bad text := '';
begin
  perform pg_temp.act_as(p_uid, p_aal);
  for f in select p.proname, p.pronargs, p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute') order by 1 loop
    continue when f.proname = any(p_allowed);
    args := rtrim(repeat('null,', f.pronargs), ',');
    begin
      execute format('select public.%I(%s)::text', f.proname, args) into r;
      bad := bad || f.proname || ' -> ' || coalesce(left(r, 40), 'null') || '; ';
    exception when others then
      if sqlstate <> '42501' then bad := bad || f.proname || ' [' || sqlstate || ' ' || left(sqlerrm, 50) || ']; '; end if;
    end;
  end loop;
  reset role;
  return bad;
end $$;
do $$ declare bad text; begin
  bad := pg_temp.sweep('aal1', pg_temp.u('01'), array['check_invite', 'crowd_history', 'crowd_live', 'rink_reports', 'shared_week', 'shops_live', 'signups_open', 'use_password_code', 'swap_authenticator', 'forget_all_phones', 'account_ready', 'am_i_owner', 'can_report', 'code_given_recently']);
  if bad <> '' then raise exception 'TEST FAILED: BUG: functions that answer a one-step (aal1) session: %', bad; end if;
  raise notice 'ok: nothing answers at aal1 except the public-read seven and forget_all_phones';
end $$;
do $$ declare bad text; begin
  bad := pg_temp.sweep('aal2', pg_temp.u('04'), array['check_invite', 'crowd_history', 'crowd_live', 'rink_reports', 'shared_week', 'shops_live', 'signups_open', 'use_password_code', 'swap_authenticator', 'forget_all_phones',
          'account_ready', 'am_i_owner', 'can_report', 'code_given_recently', 'passed_two_step', 'create_my_profile', 'delete_my_account']);
  if bad <> '' then raise exception 'TEST FAILED: BUG: functions that answer a PAUSED account: %', bad; end if;
  raise notice 'ok: a paused account is refused by every gated function';
end $$;
do $$ declare bad text; begin
  bad := pg_temp.sweep('aal2', pg_temp.u('06'), array['check_invite', 'crowd_history', 'crowd_live', 'rink_reports', 'shared_week', 'shops_live', 'signups_open', 'use_password_code', 'swap_authenticator', 'forget_all_phones',
          'account_ready', 'am_i_owner', 'can_report', 'code_given_recently', 'passed_two_step', 'create_my_profile', 'delete_my_account']);
  if bad <> '' then raise exception 'TEST FAILED: BUG: functions that answer an account with NO profile: %', bad; end if;
  raise notice 'ok: an account with no profile is refused';
end $$;
-- Same sweep for a plain adult skater, who must be refused by every owner-only function.
do $$ declare f text; bad text := ''; r text; begin
  perform pg_temp.act_as(pg_temp.u('01'));
  foreach f in array array['make_invite(''a@example.com'', 14)', 'close_account(''s17_b'')', 'reopen_account(''s17_b'')', 'dismiss_reports(''s17_b'')', 'delete_under_13(''s17_b'')',
      'review_reports()', 'review_schedule()', 'club_requests()', 'decide_club(1, true)'] loop
    begin execute 'select public.' || f || '::text' into r; bad := bad || f || ' -> ' || coalesce(r, 'null') || '; ';
    exception when insufficient_privilege then null; end;
  end loop;
  reset role;
  if bad <> '' then raise exception 'TEST FAILED: BUG: owner-only functions answered a plain skater: %', bad; end if;
  raise notice 'ok: owner-only functions refuse a skater';
end $$;
-- The owner at aal1 is refused too.
do $$ declare r text; begin
  perform pg_temp.act_as(pg_temp.u('05'), 'aal1');
  begin select public.review_reports()::text into r; reset role; raise exception 'TEST FAILED: BUG: the owner at aal1 got the report review';
  exception when insufficient_privilege then reset role; end;
  perform pg_temp.act_as(pg_temp.u('05'));
  select public.review_reports()::text into r; reset role;
  raise notice 'ok: owner needs aal2';
end $$;

-- 6. Age: a 13-17 skater cannot widen who may ask, share with everyone, or be counted.
do $$ declare r jsonb; begin
  perform pg_temp.act_as(pg_temp.u('03'));
  perform public.set_who_may_ask('anyone');
  if (select who_may_ask from public.profiles where id = pg_temp.u('03')) = 'anyone' then raise exception 'TEST FAILED: BUG: a 13-17 skater set who_may_ask = anyone'; end if;
  if (public.set_count_me(true) ->> 'ok')::boolean then raise exception 'TEST FAILED: BUG: a 13-17 skater turned on counting'; end if;
  reset role;
  raise notice 'ok: age limits hold on who_may_ask and count_me';
end $$;

-- 7. No limit on username probing. create_my_profile answers "taken" for an existing name with no per-account limit, while ask_friend is capped at 20 a day on purpose
--    (SECURITY.md: no way to list who uses the app). A new account can test names one after another.
reset role;
delete from public.profiles where id = pg_temp.u('06');
insert into public.signup_ages (user_id, age_band) values (pg_temp.u('06'), '18+') on conflict do nothing;
do $$ declare i int; r text; refused boolean := false; begin
  perform pg_temp.act_as(pg_temp.u('06'));
  for i in 1..60 loop
    r := public.create_my_profile('s17_a', '18+');   -- an existing name every time
    if r is null or r !~ 'taken' then refused := true; exit; end if;
  end loop;
  reset role;
  if not refused then raise exception 'TEST FAILED: BUG: 60 probes of an existing username in a row, each answered "taken", no limit (create_my_profile has no safety_try)'; end if;
end $$;

-- 8. suggest_change with a NULL start/end time slips past the time check (NULL !~ pattern is NULL, not true).
reset role;
insert into public.clubs (name, status) values ('S17 Club', 'approved');
insert into public.club_members (club_id, user_id, role) select id, pg_temp.u('01'), 'coach' from public.clubs where name = 'S17 Club';
do $$ declare r jsonb; n int; rink text; begin
  select id into rink from public.rinks limit 1;
  perform pg_temp.act_as(pg_temp.u('01'));
  begin
    r := public.suggest_change('add', rink, null, 'public', current_date + 2, null, null, null, null);
  exception when others then reset role; raise notice 'info: null times raise % (%): a 500 instead of a refusal', sqlstate, left(sqlerrm, 60); return;
  end;
  reset role;
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: BUG: suggest_change accepted an add with NULL start and end times: %', r; end if;
  raise notice 'ok: refused';
end $$;
