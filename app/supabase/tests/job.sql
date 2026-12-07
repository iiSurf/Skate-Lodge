-- The schedule job, acting as the secret key's role (service_role), can do exactly what server/store.js does on its first
-- real run (2026-12-06 it couldn't: "permission denied for table kill_switches"). Run after every migration; the stand-in
-- database gives service_role no table rights of its own, as Supabase's projects here don't.
reset role;
insert into public.schedule_sources (id, rink_id, kind, via, url, label, approved, terms_checked)
values ('job-test', 'kent', 'public', 'ics', 'https://example.com/job-test.ics', 'Made-up test calendar', true, '2026-12-06');

set role service_role;
-- What the job reads first: its switch, its last run, the approved sources.
select enabled from public.kill_switches where name = 'schedule_job';
select last_started from public.job_runs where name = 'schedule_job';
select id, rink_id, kind, via, calendar_id, url, label, approved, terms_checked from public.schedule_sources where approved;
-- The fallback claim (PostgREST's upsert writes every column).
insert into public.job_runs (name, last_started) values ('job-test', now())
  on conflict (name) do update set name = excluded.name, last_started = excluded.last_started;
insert into public.job_runs (name, last_started) values ('job-test', now())
  on conflict (name) do update set name = excluded.name, last_started = excluded.last_started;
select public.claim_job('job-test-2', interval '10 minutes');
-- A source read: its sessions replaced, its check recorded (twice, so the update path runs).
select public.replace_source_sessions('job-test', current_date,
  jsonb_build_array(jsonb_build_object('rink_id', 'kent', 'date', current_date + 1, 'start_time', '12:00', 'end_time', '13:00', 'kind', 'collegiate', 'title', 'Collegiate')));
select public.replace_source_sessions('job-test', current_date, '[]'::jsonb);
insert into public.source_checks (source_id, last_tried, ok, sessions_found, message) values ('job-test', now(), true, 1, '')
  on conflict (source_id) do update set source_id = excluded.source_id, last_tried = excluded.last_tried, ok = excluded.ok,
    sessions_found = excluded.sessions_found, message = excluded.message;
insert into public.source_checks (source_id, last_tried, ok, sessions_found, message) values ('job-test', now(), false, null, 'x')
  on conflict (source_id) do update set source_id = excluded.source_id, last_tried = excluded.last_tried, ok = excluded.ok,
    sessions_found = excluded.sessions_found, message = excluded.message;
-- A rink withdrawing its yes.
select public.forget_source('job-test');
reset role;

do $$
begin
  if exists (select 1 from public.sessions where source_id = 'job-test') then raise exception 'TEST FAILED: the job''s sessions stayed after forget_source'; end if;
  if exists (select 1 from public.schedule_sources where id = 'job-test' and approved) then raise exception 'TEST FAILED: forget_source left the source on'; end if;
  if has_table_privilege('service_role', 'public.rinks', 'insert') then raise exception 'TEST FAILED: the job gained rights it doesn''t need'; end if;
end;
$$;
delete from public.job_runs where name in ('job-test', 'job-test-2');
delete from public.schedule_sources where id = 'job-test';
