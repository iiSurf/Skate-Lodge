-- Tries to break session history (0039) in a real Postgres: a timed session's start and end times, which say when a
-- skater was at a rink and are theirs alone; a sore spot's session; a journal page's session. Made-up emails and names.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
create function pg_temp.u(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000e3' || n)::uuid $$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email)
  select pg_temp.u(n), 'session.times.' || n || '@example.com' from unnest(array['91', '92', '93', '94']) n;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  (pg_temp.u('91'), 'tt_timer', '13-17', now() - interval '10 days'),
  (pg_temp.u('92'), 'tt_snoop', '18+', now() - interval '10 days'),
  (pg_temp.u('93'), 'tt_coach', '18+', now() - interval '10 days'),
  (pg_temp.u('94'), 'tt_paused', '18+', now() - interval '10 days');
update public.profiles set closed_at = now() where id = pg_temp.u('94');

-- ---------- a skater keeps their own times ----------
select pg_temp.act_as(pg_temp.u('91'));
do $$
begin
  insert into public.practice_sessions (id, date, minutes, saved_at, rink_name, timed, started_at, ended_at) values
    ('tt-timed', pg_temp.d(-2), 85, now(), 'Made-up Rink', true, now() - interval '2 days 2 hours', now() - interval '2 days 35 minutes');
  -- A session typed in after, with no times, as before.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('tt-typed', pg_temp.d(-3), 60, now());
  if (select count(*) from public.practice_sessions where started_at is not null) <> 1 then raise exception 'TEST FAILED: my times were not kept'; end if;
  if (select ended_at - started_at from public.practice_sessions where id = 'tt-timed') <> interval '85 minutes' then raise exception 'TEST FAILED: my times changed'; end if;
  -- Changed again (the phone sends a session again after an edit): the times stay.
  update public.practice_sessions set note = 'edges', saved_at = now() where id = 'tt-timed';
  if (select started_at from public.practice_sessions where id = 'tt-timed') is null then raise exception 'TEST FAILED: an edit lost the times'; end if;
end;
$$;

-- ---------- only real times ----------
reset role;
create function pg_temp.refused(sql text, why text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    return;
  end;
  raise exception 'TEST FAILED: %', why;
end;
$$;
select pg_temp.act_as(pg_temp.u('91'));
do $$
declare
  t text := 'update public.practice_sessions set started_at = %L, ended_at = %L where id = ''tt-timed''';
begin
  perform pg_temp.refused(format(t, '2026-12-12 19:15+00', null), 'a start with no end');
  perform pg_temp.refused(format(t, null, '2026-12-12 20:40+00'), 'an end with no start');
  perform pg_temp.refused(format(t, '2026-12-12 20:40+00', '2026-12-12 19:15+00'), 'an end before the start');
  perform pg_temp.refused(format(t, '2026-12-12 19:15+00', '2026-12-12 19:15+00'), 'an end at the start');
  perform pg_temp.refused(format(t, '2026-12-12 08:00+00', '2026-12-12 18:01+00'), 'more than 600 minutes apart');
  perform pg_temp.refused(format(t, '1999-12-31 23:00+00', '2000-01-01 01:00+00'), 'a start before 2000');
  perform pg_temp.refused(format(t, '2099-12-31 23:00+00', '2100-01-01 01:00+00'), 'an end after 2100');
  perform pg_temp.refused(format(t, 'at the rink', '2026-12-12 20:40+00'), 'words for a time');
  -- The limits themselves are fine: exactly 600 minutes.
  update public.practice_sessions set started_at = '2026-12-12 08:00+00', ended_at = '2026-12-12 18:00+00' where id = 'tt-timed';
  update public.practice_sessions set started_at = now() - interval '2 days 2 hours', ended_at = now() - interval '2 days 35 minutes' where id = 'tt-timed';
end;
$$;

-- ---------- nobody else reads or changes them ----------
reset role;
select pg_temp.act_as(pg_temp.u('92'));
do $$
begin
  if (select count(*) from public.practice_sessions) <> 0 then raise exception 'TEST FAILED: another skater read someone''s sessions'; end if;
  update public.practice_sessions set started_at = null, ended_at = null;
  delete from public.practice_sessions;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.practice_sessions where user_id = pg_temp.u('91') and started_at is not null) <> 1 then
    raise exception 'TEST FAILED: another skater changed or deleted someone''s times';
  end if;
end;
$$;

-- Not before two-step sign-in, not while paused, never a visitor.
select pg_temp.act_as(pg_temp.u('91'), 'aal1');
do $$
begin
  if (select count(*) from public.practice_sessions) <> 0 then raise exception 'TEST FAILED: times read without two-step sign-in'; end if;
end;
$$;
reset role;
select pg_temp.act_as(pg_temp.u('94'));
do $$
begin
  insert into public.practice_sessions (id, date, minutes, saved_at, started_at, ended_at) values ('tt-p', pg_temp.d(-1), 30, now(), now() - interval '1 hour', now() - interval '30 minutes');
  raise exception 'TEST FAILED: a paused account saved a session';
exception when insufficient_privilege then null;
end;
$$;
reset role;
set role anon;
do $$
begin
  perform started_at from public.practice_sessions;
  raise exception 'TEST FAILED: a visitor read session times';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- a linked coach sees days and totals, never the times ----------
reset role;
insert into public.clubs (name, status) values ('Time Test FSC', 'approved');
insert into kept select 'club', id::text from public.clubs where name = 'Time Test FSC';
insert into public.club_members (club_id, user_id, role) values
  ((select v::bigint from kept where k = 'club'), pg_temp.u('93'), 'coach'),
  ((select v::bigint from kept where k = 'club'), pg_temp.u('91'), 'skater');
insert into public.coach_links (coach, student, club_id) values (pg_temp.u('93'), pg_temp.u('91'), (select v::bigint from kept where k = 'club'));
insert into public.coach_shares (student, coach, sessions, skills, landed, notes) values (pg_temp.u('91'), pg_temp.u('93'), true, true, true, true);
select pg_temp.act_as(pg_temp.u('93'));
do $$
declare v jsonb := public.coach_view('tt_timer');
begin
  if not (v ->> 'ok')::boolean or jsonb_array_length(v -> 'days') <> 2 then raise exception 'TEST FAILED: the coach''s view didn''t work: %', v; end if;
  if v::text ~* 'started|ended|started_at|ended_at' or v::text ~ to_char((now() - interval '2 days 2 hours') at time zone 'UTC', 'HH24:MI') then
    raise exception 'TEST FAILED: the coach saw when a session started or ended: %', v;
  end if;
  if (select count(*) from public.practice_sessions) <> 0 then raise exception 'TEST FAILED: a coach read a student''s session rows'; end if;
end;
$$;

-- ---------- a sore spot may name its session ----------
reset role;
select pg_temp.act_as(pg_temp.u('91'));
do $$
begin
  insert into public.aches (aches, rest, updated_at) values
    ('[{"date":"2026-12-10","spot":"ankle","side":"both"},{"date":"2026-12-11","spot":"knee","side":"left","session":"tt-timed"}]', '[]', now());
  if (select aches -> 1 ->> 'session' from public.aches) <> 'tt-timed' then raise exception 'TEST FAILED: a sore spot''s session was not kept'; end if;
end;
$$;
do $$
declare
  sore text := 'update public.aches set aches = %L';
begin
  perform pg_temp.refused(format(sore, '[{"date":"2026-12-11","spot":"knee","side":"left","session":""}]'), 'an empty session');
  perform pg_temp.refused(format(sore, '[{"date":"2026-12-11","spot":"knee","side":"left","session":"<b>x</b>"}]'), 'a session with markup');
  perform pg_temp.refused(format(sore, '[{"date":"2026-12-11","spot":"knee","side":"left","session":42}]'), 'a session as a number');
  perform pg_temp.refused(format(sore, '[{"date":"2026-12-11","spot":"knee","side":"left","session":"' || repeat('a', 81) || '"}]'), 'a session id of 81 letters');
  perform pg_temp.refused(format(sore, '[{"date":"2026-12-11","spot":"knee","side":"left","session":"tt-timed","note":"sore"}]'), 'typed text beside a session');
  perform pg_temp.refused(format(sore, '[{"date":"2026-12-11","spot":"knee","session":"tt-timed"}]'), 'a session with no side');
end;
$$;

-- ---------- a journal page names only its own skater's session ----------
reset role;
select pg_temp.act_as(pg_temp.u('92'));
insert into public.practice_sessions (id, date, minutes, saved_at) values ('tt-other', pg_temp.d(-2), 40, now());
reset role;
select pg_temp.act_as(pg_temp.u('91'));
do $$
begin
  insert into public.programs (id, name, kind, length_sec, updated_at) values ('tt-prog', 'Made-up Program', 'free', 120, now());
  insert into public.journal_pages (program_id, day, words, session_id, updated_at) values ('tt-prog', pg_temp.d(-2), 'held the spiral', 'tt-timed', now());
  if (select session_id from public.journal_pages) is distinct from 'tt-timed' then raise exception 'TEST FAILED: a page''s own session was not kept'; end if;
  -- Another skater's session (same id letters, their account): never kept.
  update public.journal_pages set session_id = 'tt-other';
  if (select session_id from public.journal_pages) is not null then raise exception 'TEST FAILED: a page named another skater''s session'; end if;
  -- One that isn't in the account (yet): none, and the page is still kept.
  insert into public.journal_pages (program_id, day, words, session_id, updated_at) values ('tt-prog', pg_temp.d(-3), 'tired', 'tt-nowhere', now());
  if (select count(*) from public.journal_pages where session_id is null) <> 2 then raise exception 'TEST FAILED: a page with an unknown session wasn''t kept, or kept it'; end if;
  -- Odd letters, markup: never kept (no session has such an id, and the column's own check stands behind it).
  update public.journal_pages set session_id = '<b>x</b>';
  if (select count(*) from public.journal_pages where session_id is not null) <> 0 then raise exception 'TEST FAILED: a session id with odd letters was kept'; end if;
  -- Deleting the session clears it from the page, and keeps the page.
  update public.journal_pages set session_id = 'tt-typed' where day = pg_temp.d(-3);
  delete from public.practice_sessions where id = 'tt-typed';
  if (select session_id from public.journal_pages where day = pg_temp.d(-3)) is not null then raise exception 'TEST FAILED: a deleted session stayed on its page'; end if;
  if (select count(*) from public.journal_pages) <> 2 then raise exception 'TEST FAILED: deleting a session deleted a journal page'; end if;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('authenticated', 'public.journal_own_session()', 'execute') or has_function_privilege('anon', 'public.journal_own_session()', 'execute') then
    raise exception 'TEST FAILED: a skater can call the journal''s session check';
  end if;
  if (select session_id from public.journal_pages where user_id = pg_temp.u('91') and day = pg_temp.d(-2)) is not null then
    raise exception 'TEST FAILED: the page still names another skater''s session';
  end if;
end;
$$;

-- ---------- deleted with the account ----------
reset role;
delete from auth.users where id = pg_temp.u('91');
do $$
begin
  if exists (select 1 from public.practice_sessions where user_id = pg_temp.u('91'))
     or exists (select 1 from public.journal_pages where user_id = pg_temp.u('91'))
     or exists (select 1 from public.aches where user_id = pg_temp.u('91')) then
    raise exception 'TEST FAILED: something stayed after the account was deleted';
  end if;
end;
$$;
