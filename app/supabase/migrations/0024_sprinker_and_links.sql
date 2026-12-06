-- Every rink said its calendar is public and Skate Lodge is free to read it (the owner, 2026-12-06).
-- Sprinker's county calendar has an iCalendar feed, which the reader can read like any calendar file. Its address is the one the
-- owner copied from the county's page. The county's server refused a program's download on 2026-12-06 (403), so this source
-- fails quietly until the county lets the reader in. Tacoma Twin Rinks' link now goes to its calendar.
insert into public.schedule_sources (id, rink_id, kind, via, calendar_id, url, label, approved, terms_checked, terms_note)
values ('sprinker-ice', 'sprinker', 'public', 'ics', null, 'https://www.piercecountywa.gov/common/modules/iCalendar/iCalendar.aspx?catID=142&feed=calendar', 'Sprinker''s ice rink calendar', true, '2026-12-06', 'Pierce County said its calendar is public and free to read (to the owner, 2026-12-06). The feed address is the one the owner copied from the county''s "Subscribe to iCalendar" link. On 2026-12-06 the county''s server refused a plain download from a program (403), so until the county lets the reader in, this source fails quietly and Sprinker stays a link. The reader never pretends to be a browser to get past that.')
on conflict (id) do update set url = excluded.url, approved = excluded.approved, terms_checked = excluded.terms_checked, terms_note = excluded.terms_note;
update public.rinks set schedule_page = 'https://tacomatwinrinks.leagueapps.com/calendar' where id = 'tacoma-twin';
