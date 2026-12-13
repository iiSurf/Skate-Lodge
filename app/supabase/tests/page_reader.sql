-- Tries to break the Kraken reading's part of the database (0042) in a real Postgres: the page_reader switch is there and
-- off, the four Kraken sources are there with the new ways in, nothing else can claim them, visitors can't see the switch
-- or a source's address, and the job (service_role) can do exactly what server/kraken.js and the endpoint do.
\set ON_ERROR_STOP 1

reset role;
do $$
begin
  if (select enabled from public.kill_switches where name = 'page_reader') is distinct from false then
    raise exception 'TEST FAILED: the page_reader switch is missing or not off';
  end if;
  if (select count(*) from public.schedule_sources where rink_id = 'kraken' and approved and terms_checked = '2026-12-13'
      and id in ('kraken-freestyle-week', 'kraken-public-specials', 'kraken-public-calendar', 'kraken-freestyle-calendar')) <> 4 then
    raise exception 'TEST FAILED: the four Kraken sources are not all there';
  end if;
  if (select count(*) from public.schedule_sources where via = 'page') <> 2 or (select count(*) from public.schedule_sources where via = 'browser') <> 2 then
    raise exception 'TEST FAILED: the Kraken sources do not have their ways in';
  end if;
  if exists (select 1 from public.schedule_sources where rink_id = 'kraken' and url !~ '^https://www\.krakencommunityiceplex\.com/') then
    raise exception 'TEST FAILED: a Kraken source points off the rink''s site';
  end if;
end;
$$;

-- A way in that isn't on the list is refused.
do $$
begin
  begin
    insert into public.schedule_sources (id, rink_id, kind, via, url, label) values ('page-test-bad', 'kraken', 'mixed', 'scrape', 'https://example.com/', 'x');
    raise exception 'TEST FAILED: an unknown way in was accepted';
  exception when check_violation then null;
  end;
end;
$$;

-- Visitors: no switch, no address, no terms note.
set role anon;
do $$
begin
  begin
    perform 1 from public.kill_switches where name = 'page_reader';
    raise exception 'TEST FAILED: a visitor read the switch';
  exception when insufficient_privilege then null;
  end;
  begin
    perform url from public.schedule_sources where id = 'kraken-public-calendar';
    raise exception 'TEST FAILED: a visitor read a source''s address';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.kill_switches set enabled = true where name = 'page_reader';
    raise exception 'TEST FAILED: a visitor changed the switch';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.schedule_sources where rink_id = 'kraken') <> 4 then
    raise exception 'TEST FAILED: a visitor can''t see the Kraken sources'' labels';
  end if;
end;
$$;
reset role;

-- Signed-in skaters: the same.
set role authenticated;
do $$
begin
  begin
    perform 1 from public.kill_switches where name = 'page_reader';
    raise exception 'TEST FAILED: a skater read the switch';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.kill_switches set enabled = true where name = 'page_reader';
    raise exception 'TEST FAILED: a skater changed the switch';
  exception when insufficient_privilege then null;
  end;
  begin
    perform url from public.schedule_sources where id = 'kraken-public-calendar';
    raise exception 'TEST FAILED: a skater read a source''s address';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.source_checks set covered_to = current_date + 400 where source_id = 'kraken-public-calendar';
    raise exception 'TEST FAILED: a skater wrote a check';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- The job, as service_role: the switch, the sources, its claim, the sessions, the checks (what kraken.js and store.js do).
set role service_role;
select enabled from public.kill_switches where name = 'page_reader';
select id, rink_id, kind, via, calendar_id, url, label, approved, terms_checked from public.schedule_sources where approved;
select public.claim_job('kraken_calendar', interval '10 minutes');
select public.replace_source_sessions('kraken-freestyle-calendar', current_date,
  jsonb_build_array(jsonb_build_object('rink_id', 'kraken', 'date', current_date + 1, 'start_time', '06:00', 'end_time', '06:30', 'kind', 'freestyle', 'title', 'Aspire freestyle'),
                    jsonb_build_object('rink_id', 'kraken', 'date', current_date + 1, 'start_time', '06:00', 'end_time', '08:00', 'kind', 'other', 'title', 'Ice dance and testing')));
insert into public.source_checks (source_id, last_tried, last_ok, covered_from, covered_to, ok, sessions_found, message) values ('kraken-freestyle-calendar', now(), now(), current_date, current_date + 20, true, 2, '')
  on conflict (source_id) do update set source_id = excluded.source_id, last_tried = excluded.last_tried, last_ok = excluded.last_ok,
    covered_from = excluded.covered_from, covered_to = excluded.covered_to, ok = excluded.ok, sessions_found = excluded.sessions_found, message = excluded.message;
select last_ok, ok, covered_from, covered_to from public.source_checks where source_id = 'kraken-freestyle-calendar';
select rink_id, date, start_time, end_time, kind, title from public.sessions where source_id = 'kraken-freestyle-week' and date >= current_date order by date, start_time;
do $$
begin
  begin
    update public.source_checks set covered_from = current_date + 5, covered_to = current_date where source_id = 'kraken-freestyle-calendar';
    raise exception 'TEST FAILED: a backwards covered range was kept';
  exception when check_violation then null;
  end;
end;
$$;
do $$
begin
  begin
    update public.kill_switches set enabled = true where name = 'page_reader';
    raise exception 'TEST FAILED: the job could turn its own switch on';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

do $$
begin
  if (select count(*) from public.sessions where source_id = 'kraken-freestyle-calendar') <> 2 then raise exception 'TEST FAILED: the calendar''s sessions were not saved'; end if;
end;
$$;

-- Clean up, so later checks start as the migration left things.
delete from public.sessions where source_id = 'kraken-freestyle-calendar';
delete from public.source_checks where source_id = 'kraken-freestyle-calendar';
delete from public.job_runs where name = 'kraken_calendar';
