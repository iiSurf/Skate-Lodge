-- Four more themes a skater can pick (the owner, 2026-12-03, design/ten-looks.html; built 2026-12-12): Pixel, Rink lines,
-- Candy and Neon. The account keeps the theme a skater picked (0028, phone_settings.look), and only from a fixed list, so the
-- list grows by four. Still a choice, never typed. Must be in a project before the app that offers the four reaches it:
-- until then, a phone set to one of them can't send its settings (account/records.js sends only names on its list).

do $$
declare
  c record;
begin
  -- The rule on "look" that 0028 made, by whatever name Postgres gave it.
  for c in select conname from pg_constraint
    where conrelid = 'public.phone_settings'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%look%'
  loop
    execute format('alter table public.phone_settings drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.phone_settings add constraint phone_settings_look_check check (look in ('aurora', 'cabin', 'sunrise',
  'snowglobe', 'evergreen', 'bold', 'iceberry', 'purplegold', 'seattle', 'nightice', 'journal', 'pixel', 'rinklines', 'candy', 'neon'));
