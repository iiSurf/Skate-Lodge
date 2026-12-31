-- Tries to break "Start fresh" (0048) in a real Postgres. Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2', code_age integer default 5) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - code_age)))::text, false);
end;
$$;

-- ---------- every table that hangs off an account is either wiped or kept on purpose ----------
-- A new table fails here until someone decides: add it to start_fresh(), or to "kept" with a reason in 0048.
reset role;
do $$
declare
  kept text[] := array['profiles', 'account_reports', 'blocks', 'change_reports', 'club_invites', 'club_members', 'clubs', 'coach_clips_as_coach',
    'coach_links', 'coach_shares', 'cue_cards', 'fresh_starts', 'friend_asks', 'friend_codes', 'friend_requests', 'friends', 'homework', 'invites',
    'phone_settings', 'push_phones', 'push_tries', 'push_rings', 'push_sends', 'rink_map_limits', 'crowd_limits', 'rink_share_asks', 'rink_shares', 'safety_tries',
    'session_changes', 'shared_sessions', 'shop_reports', 'shop_suggestions', 'listed_shops', 'signup_ages', 'staff',
    -- Messages (0054): half of each chat is someone else's, and the privacy page says Start fresh keeps them.
    -- A club's records (0060): hours the board approved, times taken and orders sent belong with the club.
    'club_board_cards', 'club_photos', 'club_photo_reports', 'club_feeds', 'club_fundraisers', 'club_hours', 'club_orders', 'order_pictures', 'club_reminders', 'fundraiser_places', 'orders_sent', 'order_payments',
    -- A coach's own videos of a skill (0066) are for their students, and go when the coach deletes them on the Coach page.
    'coach_shows', 'coach_show_people', 'coach_show_reports', 'coach_show_links',
    -- What it earned stops counting at a fresh start (paid_visits, 0061); the club's record of who came stays.
    'club_visits',
    -- Hours finished (0068): the same. paid_finishes stops counting them, and the club's record stays.
    'hour_finishes',
    -- Practice hours (0102): the same. paid_medals stops counting the medals, and what was shared with the club stays with it.
    'practice_open', 'practice_checkins', 'practice_times', 'practice_off', 'practice_medals', 'practice_totals', 'practice_nudges',
    'chats', 'messages', 'message_reactions', 'chat_reads', 'thread_reads', 'message_alerts', 'message_reports',
    -- Channels (0056).
    'club_asks', 'chat_people', 'message_mentions', 'message_photos', 'password_codes', 'password_notices', 'recovery_sets', 'code_passwords', 'club_code_accounts', 'club_waits', 'start_tickets'];
  body text := (select prosrc from pg_catalog.pg_proc where oid = 'public.start_fresh()'::regprocedure);
  missed text;
begin
  with recursive hangs as (
    select c.conrelid as t, c.confrelid as parent from pg_catalog.pg_constraint c
      join pg_catalog.pg_class r on r.oid = c.conrelid join pg_catalog.pg_namespace n on n.oid = r.relnamespace
      where c.contype = 'f' and n.nspname = 'public' and c.confrelid = 'auth.users'::regclass
  ), wiped as (
    select r.oid from pg_catalog.pg_class r join pg_catalog.pg_namespace n on n.oid = r.relnamespace
      where n.nspname = 'public' and r.relkind = 'r' and body ~ ('delete from public\.' || r.relname || ' ')
    union
    select c.conrelid from wiped w join pg_catalog.pg_constraint c on c.confrelid = w.oid and c.contype = 'f' and c.confdeltype = 'c'
  )
  select string_agg(distinct t::regclass::text, ', ') into missed from hangs
    where t not in (select oid from wiped) and not (replace(t::regclass::text, 'public.', '') = any (kept));
  if missed is not null then raise exception 'TEST FAILED: start_fresh neither wipes nor keeps on purpose: %', missed; end if;
  -- The same for deleting the account: every row that names an account as its own goes with it.
  select string_agg(c.conrelid::regclass::text || '.' || a.attname, ', ') into missed from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype not in ('c', 'n');
  if missed is not null then raise exception 'TEST FAILED: deleting an account would be stopped by, or leave, %', missed; end if;
end;
$$;

update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000d48a1', 'fresh.a@example.com'), ('00000000-0000-0000-0000-0000000d48b1', 'fresh.b@example.com'),
  ('00000000-0000-0000-0000-0000000d48c1', 'fresh.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000d48a1', 'again_ada', '18+', now() - interval '9 days'),
  ('00000000-0000-0000-0000-0000000d48b1', 'beside_bo', '18+', now() - interval '9 days'),
  ('00000000-0000-0000-0000-0000000d48c1', 'halted_hal', '18+', now() - interval '9 days');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000d48c1';
update public.profiles set title = 'Ice Dreamer', avatar_colour = '#a33b72' where id = '00000000-0000-0000-0000-0000000d48a1';
insert into public.friends (a, b) values ('00000000-0000-0000-0000-0000000d48a1', '00000000-0000-0000-0000-0000000d48b1');

-- Both skaters log the same things.
create function pg_temp.fill() returns void language plpgsql as $$
begin
  insert into public.practice_sessions (id, date, minutes, note, saved_at) values ('fs-1', current_date - 1, 60, 'x', now() - interval '1 day');
  insert into public.practice_entries (session_id, position, skill_id) values ('fs-1', 0, 'pre-free-skate.waltz-jump');
  insert into public.aches (aches, rest, updated_at) values ('[]', '[]', now());
  insert into public.skates (updated_at) values (now());
  insert into public.programs (id, name, kind, length_sec, updated_at) values ('fs-p', 'Mine', 'free', 120, now());
  insert into public.journal_pages (program_id, day, words, updated_at) values ('fs-p', current_date, 'x', now());
  perform public.check_in('kent');
end;
$$;
grant execute on function pg_temp.fill() to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000d48b1');
select pg_temp.fill();
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000d48a1');
select pg_temp.fill();

-- ---------- refused: no code, an old code, signed out, paused ----------
do $$
declare
  bad record;
begin
  for bad in select * from (values ('00000000-0000-0000-0000-0000000d48a1'::uuid, 'aal1', 5), ('00000000-0000-0000-0000-0000000d48a1'::uuid, 'aal2', 900),
    (null::uuid, 'aal2', 5), ('00000000-0000-0000-0000-0000000d48c1'::uuid, 'aal2', 5)) v(who, aal, age) loop
    perform pg_temp.act_as(bad.who, bad.aal, bad.age);
    begin
      perform public.start_fresh();
      raise exception 'TEST FAILED: start_fresh ran for % with % and a code % s old', bad.who, bad.aal, bad.age;
    exception when insufficient_privilege then null;
    end;
  end loop;
end;
$$;
reset role;
select set_config('role', 'anon', false);
do $$ begin
  perform public.start_fresh();
  raise exception 'TEST FAILED: a visitor could call start_fresh';
exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin
  if (select count(*) from public.practice_sessions where user_id = '00000000-0000-0000-0000-0000000d48a1') <> 1 then raise exception 'TEST FAILED: a refused start_fresh deleted something'; end if;
end $$;

-- ---------- it deletes mine, all of it, and nobody else's ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000d48a1');
do $$
declare
  r jsonb := public.start_fresh();
  p jsonb;
begin
  if not (r ->> 'ok')::boolean or r ->> 'at' is null then raise exception 'TEST FAILED: start_fresh said %', r; end if;
  if (select count(*) from public.practice_sessions) + (select count(*) from public.practice_entries) + (select count(*) from public.rink_stamps)
    + (select count(*) from public.programs) + (select count(*) from public.journal_pages) + (select count(*) from public.skates) + (select count(*) from public.aches) <> 0 then
    raise exception 'TEST FAILED: something I logged is still there';
  end if;
  p := public.my_progress();
  if coalesce((p ->> 'xp')::integer, (p ->> 'total')::integer, 0) <> 0 then raise exception 'TEST FAILED: XP is left: %', p; end if;
  if (public.start_fresh() ->> 'ok')::boolean then raise exception 'TEST FAILED: twice within the hour'; end if;
  -- An old copy from another phone is refused; something new is kept.
  begin
    insert into public.practice_sessions (id, date, minutes, note, saved_at) values ('fs-1', current_date - 1, 60, 'x', now() - interval '1 day');
    raise exception 'TEST FAILED: an old session came back';
  exception when check_violation then null; end;
  begin
    insert into public.skates (updated_at) values (now() - interval '1 day');
    raise exception 'TEST FAILED: old skates came back';
  exception when check_violation then null; end;
  insert into public.practice_sessions (id, date, minutes, note, saved_at) values ('fs-2', current_date, 45, '', now());
  -- The stamp can be earned again, as new.
  if not (public.check_in('kent') ->> 'new_stamp')::boolean then raise exception 'TEST FAILED: the stamp did not come back as new'; end if;
  if abs(extract(epoch from public.server_now() - now())) > 60 then raise exception 'TEST FAILED: server_now is off'; end if;
  -- Nobody writes the mark but start_fresh.
  begin
    update public.fresh_starts set at = 'epoch';
    raise exception 'TEST FAILED: a skater could change when they started fresh';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000d48a1' and username = 'again_ada' and title is null and avatar_colour is null) <> 1 then
    raise exception 'TEST FAILED: the username went, or a level''s reward stayed'; end if;
  if (select count(*) from public.friends where a = '00000000-0000-0000-0000-0000000d48a1') <> 1 then raise exception 'TEST FAILED: a friend was lost'; end if;
  if (select count(*) from public.practice_sessions where user_id = '00000000-0000-0000-0000-0000000d48b1') <> 1
    or (select count(*) from public.rink_stamps where user_id = '00000000-0000-0000-0000-0000000d48b1') <> 1
    or (select count(*) from public.journal_pages where user_id = '00000000-0000-0000-0000-0000000d48b1') <> 1 then
    raise exception 'TEST FAILED: another skater''s data was deleted'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000d48b1');
do $$ begin
  if (select count(*) from public.fresh_starts) <> 0 then raise exception 'TEST FAILED: another skater can see when I started fresh'; end if;
  -- Nor work it out: a row in someone else's name gets the same answer whatever its time.
  begin
    insert into public.skates (user_id, updated_at) values ('00000000-0000-0000-0000-0000000d48a1', now() - interval '1 day');
    raise exception 'TEST FAILED: a row went in under another name';
  exception when insufficient_privilege then null; end;
end $$;
-- Deleting the account afterwards still takes everything.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000d48a1');
select public.delete_my_account();
reset role;
do $$ begin
  if (select count(*) from public.fresh_starts where user_id = '00000000-0000-0000-0000-0000000d48a1') + (select count(*) from public.practice_sessions where user_id = '00000000-0000-0000-0000-0000000d48a1') <> 0 then
    raise exception 'TEST FAILED: something outlived the account'; end if;
end $$;
