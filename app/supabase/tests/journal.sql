-- Tries to break the program journal (0033) in a real Postgres: pages kept by the skater alone, only on their own
-- programs, only in the shapes the journal makes, at most 3,000 an account, and gone with the program or the account.
-- Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
create function pg_temp.refused(sql text, why text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when check_violation or not_null_violation or invalid_text_representation or program_limit_exceeded
    or foreign_key_violation or datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then
    return;
  end;
  raise exception 'TEST FAILED: %', why;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000011a1', 'journal.a@example.com'), ('00000000-0000-0000-0000-0000000011b1', 'journal.b@example.com'),
  ('00000000-0000-0000-0000-0000000011c1', 'journal.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000011a1', 'jo_journal', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000011b1', 'nell_nosy', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000011c1', 'paz_paused', '18+', now() - interval '2 days');
-- The paused skater had a program and a page before pausing.
insert into public.programs (user_id, id, name, kind, length_sec, updated_at) values ('00000000-0000-0000-0000-0000000011c1', 'p-1', 'Paused Program', 'free', 100, now());
insert into public.journal_pages (user_id, program_id, day, updated_at) values ('00000000-0000-0000-0000-0000000011c1', 'p-1', '2026-12-10', now());
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000011c1';

-- ---------- a skater keeps their own journal ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000011a1');
do $$
begin
  insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-1', 'Winter Lights', 'free', 100, now()), ('p-2', 'Lantern Waltz', 'short', 120, now());
  insert into public.journal_pages (program_id, day, feel, marks, words, next, updated_at) values
    ('p-1', '2026-12-12', 4, '{"e-1":"good","e-2":"shaky","e-3":"not"}', E'What went well: the toe loop.\nWhat felt off: the salchow.', 'Wait for the cello.', now());
  -- A page with nothing answered yet is fine too.
  insert into public.journal_pages (program_id, day, updated_at) values ('p-1', '2026-12-09', now());
  if (select count(*) from public.journal_pages) <> 2 then raise exception 'TEST FAILED: my journal pages were not kept'; end if;
  if (select feel from public.journal_pages where day = '2026-12-09') <> 0 or (select marks from public.journal_pages where day = '2026-12-09') <> '{}'::jsonb then
    raise exception 'TEST FAILED: an empty page didn''t start empty';
  end if;
  -- The later change of the same page replaces it whole.
  update public.journal_pages set feel = 5, words = 'First clean salchow!', updated_at = now() where program_id = 'p-1' and day = '2026-12-12';
  if (select words from public.journal_pages where program_id = 'p-1' and day = '2026-12-12') <> 'First clean salchow!' then raise exception 'TEST FAILED: a change was not kept'; end if;
  -- One page per program per day.
  begin
    insert into public.journal_pages (program_id, day, updated_at) values ('p-1', '2026-12-12', now());
    raise exception 'TEST FAILED: two pages for one program on one day';
  exception when unique_violation then null;
  end;
  -- The account is the signed-in one, whatever the page says.
  begin
    insert into public.journal_pages (user_id, program_id, day, updated_at) values ('00000000-0000-0000-0000-0000000011b1', 'p-1', '2026-12-01', now());
    raise exception 'TEST FAILED: a page was written into someone else''s account';
  exception when insufficient_privilege then null;
  end;
  -- A phone whose clock runs ahead doesn't win every later change.
  update public.journal_pages set updated_at = '2099-01-01' where program_id = 'p-1' and day = '2026-12-09';
  if (select updated_at from public.journal_pages where program_id = 'p-1' and day = '2026-12-09') > now() + interval '5 minutes' then
    raise exception 'TEST FAILED: a page took a time from the future';
  end if;
end;
$$;

-- Only on a program of the account's own.
select pg_temp.refused($q$insert into public.journal_pages (program_id, day, updated_at) values ('p-none', '2026-12-12', now())$q$, 'a page for a program that isn''t there');

-- ---------- nobody else can read or change it ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000011b1');
do $$
begin
  if (select count(*) from public.journal_pages) <> 0 then raise exception 'TEST FAILED: another skater read someone''s journal'; end if;
  update public.journal_pages set words = 'Hacked' where program_id = 'p-1';
  delete from public.journal_pages;
end;
$$;
-- Not on someone else's program either, even under their own account: the program must be theirs.
select pg_temp.refused($q$insert into public.journal_pages (program_id, day, updated_at) values ('p-1', '2026-12-12', now())$q$, 'a page hung on someone else''s program');
reset role;
do $$
begin
  if (select words from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000011a1' and day = '2026-12-12') <> 'First clean salchow!'
     or (select count(*) from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000011a1') <> 2 then
    raise exception 'TEST FAILED: another skater changed or deleted someone''s journal';
  end if;
  if exists (select 1 from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000011b1') then
    raise exception 'TEST FAILED: a page landed on a program that isn''t the writer''s';
  end if;
end;
$$;

-- Not before two-step sign-in: nothing read, changed, deleted or added.
select pg_temp.act_as('00000000-0000-0000-0000-0000000011a1', 'aal1');
do $$
begin
  if (select count(*) from public.journal_pages) <> 0 then raise exception 'TEST FAILED: a journal read without two-step sign-in'; end if;
  update public.journal_pages set words = 'Changed without two-step' where program_id = 'p-1';
  delete from public.journal_pages;
  begin
    insert into public.journal_pages (program_id, day, updated_at) values ('p-2', '2026-12-01', now());
    raise exception 'TEST FAILED: a page saved without two-step sign-in';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
do $$
begin
  if (select words from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000011a1' and day = '2026-12-12') <> 'First clean salchow!'
     or (select count(*) from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000011a1') <> 2 then
    raise exception 'TEST FAILED: a journal changed without two-step sign-in';
  end if;
end;
$$;
-- Not while the account is paused: its own page and its own program, and still nothing.
select pg_temp.act_as('00000000-0000-0000-0000-0000000011c1');
do $$
begin
  if (select count(*) from public.journal_pages) <> 0 then raise exception 'TEST FAILED: a paused account read its journal'; end if;
  begin
    insert into public.journal_pages (program_id, day, updated_at) values ('p-1', '2026-12-12', now());
    raise exception 'TEST FAILED: a paused account saved a page';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- A visitor who isn't signed in: nothing at all.
reset role;
set role anon;
do $$
begin
  perform 1 from public.journal_pages;
  raise exception 'TEST FAILED: a visitor read a journal';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- only the shapes the journal makes ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000011a1');
do $$
declare
  u text := $b$update public.journal_pages set updated_at = now(), $b$;
  w text := $b$ where program_id = 'p-1' and day = '2026-12-12'$b$;
begin
  perform pg_temp.refused(u || 'feel = 6' || w, 'a face past Great');
  perform pg_temp.refused(u || 'feel = -1' || w, 'a face below none');
  perform pg_temp.refused(u || 'feel = null' || w, 'no face at all');
  perform pg_temp.refused(u || $q$marks = '[]'$q$ || w, 'marks that are a list');
  perform pg_temp.refused(u || $q$marks = '{"e-1":"great"}'$q$ || w, 'a mark that isn''t offered');
  perform pg_temp.refused(u || $q$marks = '{"e-1":3}'$q$ || w, 'a mark as a number');
  perform pg_temp.refused(u || $q$marks = '{"e 1":"good"}'$q$ || w, 'an element id with a space');
  perform pg_temp.refused(u || format($q$marks = '{"%s":"good"}'$q$, repeat('e', 65)) || w, 'an element id of 65 characters');
  perform pg_temp.refused(u || format($q$marks = '%s'$q$, (select jsonb_object_agg('e-' || i, 'good') from generate_series(1, 31) i)) || w, '31 marks');
  perform pg_temp.refused(u || 'marks = null' || w, 'no marks at all');
  perform pg_temp.refused(u || format($q$words = '%s'$q$, repeat('x', 2001)) || w, 'words of 2,001 characters');
  perform pg_temp.refused(u || $q$words = E'a\rb'$q$ || w, 'a carriage return in the words');
  perform pg_temp.refused(u || $q$words = E'a\x07b'$q$ || w, 'a bell in the words');
  perform pg_temp.refused(u || 'words = null' || w, 'no words at all');
  perform pg_temp.refused(u || format($q$next = '%s'$q$, repeat('x', 121)) || w, 'a note to next time of 121 characters');
  perform pg_temp.refused(u || $q$next = E'one\ntwo'$q$ || w, 'a note to next time on two lines');
  perform pg_temp.refused($q$update public.journal_pages set day = '1999-12-31', updated_at = now()$q$ || w, 'a day before 2000');
  perform pg_temp.refused($q$update public.journal_pages set updated_at = '1999-01-01'$q$ || w, 'a time before 2000');

  -- What the journal does make is kept: 2,000 characters with line breaks and a tab, 30 marks, 120 in the note.
  update public.journal_pages set updated_at = now(), words = repeat(E'ab\tc\n', 400),
    marks = (select jsonb_object_agg('e-' || i, case i % 3 when 0 then 'good' when 1 then 'shaky' else 'not' end) from generate_series(1, 30) i),
    next = repeat('n', 120)
  where program_id = 'p-1' and day = '2026-12-12';
  if char_length((select words from public.journal_pages where program_id = 'p-1' and day = '2026-12-12')) <> 2000 then
    raise exception 'TEST FAILED: a full page was refused';
  end if;
end;
$$;

-- ---------- at most 3,000 pages ----------
do $$
begin
  insert into public.journal_pages (program_id, day, updated_at)
    select 'p-2', date '2010-01-01' + i, now() from generate_series(1, 2998) i;
  if (select count(*) from public.journal_pages) <> 3000 then raise exception 'TEST FAILED: 3,000 pages were refused'; end if;
  begin
    insert into public.journal_pages (program_id, day, updated_at) values ('p-2', '2026-01-01', now());
    raise exception 'TEST FAILED: a 3,001st page was kept';
  exception when program_limit_exceeded then null;
  end;
  -- Changing one already there is still fine at the limit.
  update public.journal_pages set feel = 3, updated_at = now() where program_id = 'p-1' and day = '2026-12-09';
end;
$$;

-- ---------- they go with the program, and with the account ----------
do $$
begin
  delete from public.programs where id = 'p-2';
  if exists (select 1 from public.journal_pages where program_id = 'p-2') then raise exception 'TEST FAILED: pages outlived their program'; end if;
  if (select count(*) from public.journal_pages where program_id = 'p-1') <> 2 then raise exception 'TEST FAILED: deleting one program took another''s pages'; end if;
end;
$$;
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000011a1';
do $$
begin
  if exists (select 1 from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000011a1') then
    raise exception 'TEST FAILED: a journal outlived the account';
  end if;
end;
$$;
