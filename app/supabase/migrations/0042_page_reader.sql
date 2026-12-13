-- Reading the Kraken Community Iceplex's schedule (ROADMAP.md, the Kraken terms note, 2026-12-13: the rink gave full read
-- permission in writing, by email to the owner, and "accept the yes as a yes" covers the calendars DaySmart fills in on
-- the rink's own pages; the plan in LOG.md the same day).
--
-- 1. Two new ways a source is read: 'page', a rink's plain page opened by our server's page reader (server/kraken.js,
--    run by the calendar job), and 'browser', a calendar page opened in a real browser by the GitHub workflow
--    kraken-calendar.yml, whose rows reach /api/kraken-calendar. Neither has a calendar_id.
-- 2. The page_reader switch, OFF here. While it is off the calendar job opens no rink page and the endpoint saves nothing
--    (and tells the workflow not to visit). The owner turns it on in each project when ready:
--      update public.kill_switches set enabled = true where name = 'page_reader';
-- 3. The four Kraken sources, approved with the day of the written yes. Their addresses must match server/kraken.js
--    exactly or the code refuses them. Sessions are saved through replace_source_sessions like any calendar's, and
--    forget_source turns a source off and forgets its sessions if the rink ever withdraws its yes.
--
-- No new rights: the job already reads kill_switches and schedule_sources, and writes sessions, checks and job_runs
-- (0026). Visitors still read only a source's id, rink, kind, label and approved (0001).

-- 4. The days a browser calendar's last good save showed, so the matching page source fills only the days after them
--    (server/kraken.js). Public like the rest of a check. Written only by the job, whose rights on source_checks (0026)
--    already cover new columns.
alter table public.source_checks add column covered_from date, add column covered_to date,
  add constraint source_checks_covered check (covered_from is null and covered_to is null or covered_from <= covered_to);

alter table public.schedule_sources drop constraint if exists schedule_sources_via_check;
alter table public.schedule_sources add constraint schedule_sources_via_check check (via in ('ics', 'google', 'page', 'browser'));

insert into public.kill_switches (name, enabled, note) values ('page_reader', false, 'On: the calendar job reads the Kraken rink''s plain pages, and /api/kraken-calendar saves what the browser job read. Off until the owner turns it on.')
on conflict (name) do nothing;

insert into public.schedule_sources (id, rink_id, kind, via, calendar_id, url, label, approved, terms_checked, terms_note) values
  ('kraken-freestyle-week', 'kraken', 'mixed', 'page', null,
   'https://www.krakencommunityiceplex.com/skating/figure-skating/freestyle-classes/',
   'Kraken''s weekly freestyle times', true, '2026-12-13',
   'Kraken Community Iceplex gave full read permission in writing, by email to the owner (2026-12-13). The weekly freestyle times on its Freestyle & Classes page, laid out on the season''s days (its season calendar, read by hand 2026-12-13). Steps aside while the freestyle calendar is read.'),
  ('kraken-public-specials', 'kraken', 'mixed', 'page', null,
   'https://www.krakencommunityiceplex.com/skating/public-skating/',
   'Kraken''s special skates', true, '2026-12-13',
   'Kraken Community Iceplex gave full read permission in writing, by email to the owner (2026-12-13). The dated special skates on its Public Skating page (sensory-friendly, themed and adult skates). Steps aside while the public calendar is read.'),
  ('kraken-public-calendar', 'kraken', 'mixed', 'browser', null,
   'https://www.krakencommunityiceplex.com/public-drop-in-calendar/',
   'Kraken''s public and drop-in calendar', true, '2026-12-13',
   'Kraken Community Iceplex gave full read permission in writing, by email to the owner (2026-12-13), covering the calendars DaySmart fills in on its own pages (the owner: "accept the yes as a yes"). Read in a real browser by the GitHub workflow kraken-calendar.yml, as a visitor would.'),
  ('kraken-freestyle-calendar', 'kraken', 'mixed', 'browser', null,
   'https://www.krakencommunityiceplex.com/freestyle-calendar/',
   'Kraken''s freestyle calendar', true, '2026-12-13',
   'Kraken Community Iceplex gave full read permission in writing, by email to the owner (2026-12-13), covering the calendars DaySmart fills in on its own pages (the owner: "accept the yes as a yes"). Read in a real browser by the GitHub workflow kraken-calendar.yml, as a visitor would.')
-- A source that already exists is left as it is: running this again never turns back on a source that forget_source
-- turned off (the review, 2026-12-13).
on conflict (id) do nothing;
