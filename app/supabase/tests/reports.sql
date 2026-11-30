-- Tries to break the session report rules in a real Postgres (CI runs it after xp.sql). Made-up emails and names only.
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

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid, 'report' || n || '@example.com' from generate_series(1, 7) n;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) select ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid, 'reporter_' || n, '18+' from generate_series(1, 7) n;

-- ---------- what is kept: no skater in a report ----------
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'session_reports' and column_name in ('user_id', 'at', 'created_at', 'session_id')) then
    raise exception 'TEST FAILED: a report keeps who or exactly when';
  end if;
end;
$$;

-- ---------- the first skater: not checked in, then checked in ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000101');
insert into public.practice_sessions (id, date, minutes, rink_id, saved_at) values ('early', (now() at time zone 'America/Los_Angeles')::date, 60, 'kent', now());
do $$
declare r jsonb;
begin
  if public.can_report('kent') then raise exception 'TEST FAILED: can report without checking in'; end if;
  r := public.report_session('early', 'quiet', 'fresh');
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a report without a check-in was kept'; end if;
  r := public.check_in('kent');
  if not public.can_report('kent') then raise exception 'TEST FAILED: can''t report after checking in'; end if;
  if public.can_report('bremerton') then raise exception 'TEST FAILED: can report at another rink'; end if;
end;
$$;
-- The session saved after checking in (it reaches the server marked as checked in).
insert into public.practice_sessions (id, date, minutes, rink_id, saved_at) values ('s1', (now() at time zone 'America/Los_Angeles')::date, 60, 'kent', now());
do $$
declare r jsonb;
declare p jsonb;
begin
  r := public.report_session('s1', 'noisy', 'fresh');
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: an answer outside the choices was kept'; end if;
  p := public.my_progress('s1');
  r := public.report_session('s1', 'quiet', 'fresh');
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a good report was refused: %', r; end if;
  if (public.my_progress('s1') #>> '{session,xp}')::int <> (p #>> '{session,xp}')::int + 5 then raise exception 'TEST FAILED: a report didn''t add 5 XP'; end if;
  r := public.report_session('s1', 'packed', 'rough');
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: one check-in reported twice'; end if;
  if public.can_report('kent') then raise exception 'TEST FAILED: can report again on the same check-in'; end if;
  begin
    perform 1 from public.session_reports;
    raise exception 'TEST FAILED: a skater could read the reports themselves';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- six more skaters report the same slot; a label shows from 5 reports and 60% ----------
reset role;
do $$
declare uid uuid;
begin
  for n in 2..4 loop
    uid := ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid;
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
    perform public.check_in('kent');
    insert into public.practice_sessions (id, date, minutes, rink_id, saved_at) values ('s', (now() at time zone 'America/Los_Angeles')::date, 60, 'kent', now());
    if not (public.report_session('s', 'quiet', 'fine') ->> 'ok')::boolean then raise exception 'TEST FAILED: report % refused', n; end if;
    perform set_config('role', 'postgres', false);
  end loop;
end;
$$;
reset role;
select pg_temp.act_as(null);
do $$
begin
  if exists (select 1 from public.rink_reports()) then raise exception 'TEST FAILED: a summary showed from 4 reports'; end if;
end;
$$;
reset role;
do $$
declare uid uuid;
begin
  for n in 5..7 loop
    uid := ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid;
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
    perform public.check_in('kent');
    insert into public.practice_sessions (id, date, minutes, rink_id, saved_at) values ('s', (now() at time zone 'America/Los_Angeles')::date, 60, 'kent', now());
    if not (public.report_session('s', case when n = 7 then 'packed' else 'quiet' end, 'rough') ->> 'ok')::boolean then raise exception 'TEST FAILED: report % refused', n; end if;
    perform set_config('role', 'postgres', false);
  end loop;
end;
$$;
-- 7 reports: 6 quiet of 7 (86%) is "quiet"; ice is 1 fresh, 3 fine, 3 rough: none reaches 60%, so no ice label.
reset role;
select pg_temp.act_as(null);
do $$
declare r record;
begin
  select * into r from public.rink_reports();
  if not found or r.rink_id <> 'kent' or r.reports <> 7 or r.busy is distinct from 'quiet' or r.ice is not null then
    raise exception 'TEST FAILED: the summary was %', r;
  end if;
  begin
    perform 1 from public.session_reports;
    raise exception 'TEST FAILED: a visitor could read the reports';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- deleting a session or an account leaves the anonymous reports, and nothing that points at the skater ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-000000000101';
do $$
begin
  if exists (select 1 from public.reported_sessions where user_id = '00000000-0000-0000-0000-000000000101') then raise exception 'TEST FAILED: reported sessions stayed'; end if;
  if (select count(*) from public.session_reports) <> 7 then raise exception 'TEST FAILED: anonymous reports changed'; end if;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules: %', (select string_agg(table_name, ', ') from public.tables_without_rules()); end if;
end;
$$;

select 'all report checks passed' as result;
