-- Checks the bug hunt's database fixes (0021) in a real Postgres. CI runs it last. Each check fails with the functions as
-- they were before 0021. Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.u(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-000000000c' || n)::uuid $$;
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email)
  select pg_temp.u(n), 'hunt.' || n || '@example.com'
  from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09', '0a', '0b', '0c', '0d', '0e', '0f', '10', '11', '12', '13', '14', '15']) n;
insert into auth.users (id, email) select md5('hunt-r' || g)::uuid, 'hunt.r' || g || '@example.com' from generate_series(1, 205) g;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  (pg_temp.u('01'), 'hu_admin_a', '18+', now() - interval '3 days'),
  (pg_temp.u('02'), 'hu_admin_b', '18+', now() - interval '3 days'),
  (pg_temp.u('03'), 'hu_coach', '18+', now() - interval '3 days'),
  (pg_temp.u('04'), 'hu_joiner', '18+', now() - interval '3 days'),
  (pg_temp.u('05'), 'hu_adult_t', '18+', now() - interval '3 days'),
  (pg_temp.u('06'), 'hu_clubmate', '18+', now() - interval '3 days'),
  (pg_temp.u('07'), 'hu_student', '18+', now() - interval '3 days'),
  (pg_temp.u('08'), 'hu_asker', '18+', now() - interval '3 days'),
  (pg_temp.u('09'), 'hu_fresh', '18+', now() - interval '3 days'),
  (pg_temp.u('0a'), 'hu_ring', '18+', now() - interval '3 days'),
  (pg_temp.u('0b'), 'hu_long', '18+', now() - interval '3 days'),
  (pg_temp.u('0c'), 'hu_streak', '18+', now() - interval '40 days'),
  (pg_temp.u('0d'), 'hu_stamps', '18+', now() - interval '3 days'),
  (pg_temp.u('0e'), 'hu_look', '18+', now() - interval '3 days'),
  (pg_temp.u('0f'), 'hu_big', '18+', now() - interval '3 days'),
  (pg_temp.u('10'), 'hu_owner', '18+', now() - interval '3 days'),
  (pg_temp.u('11'), 'hu_rep_one', '18+', now() - interval '3 days'),
  (pg_temp.u('12'), 'hu_rep_two', '18+', now() - interval '3 days'),
  (pg_temp.u('13'), 'hu_rep_three', '18+', now() - interval '3 days'),
  (pg_temp.u('15'), 'hu_coach_two', '18+', now() - interval '3 days');
insert into public.clubs (name, status) values ('Hunt Test FSC', 'approved');
insert into kept select 'club', id::text from public.clubs where name = 'Hunt Test FSC';
insert into public.club_members (club_id, user_id, role)
  select (select v::bigint from kept where k = 'club'), pg_temp.u(m.n), m.role
  from (values ('01', 'admin'), ('02', 'coach'), ('03', 'coach'), ('15', 'coach'), ('05', 'skater'), ('06', 'skater'), ('07', 'skater')) m(n, role);

-- ---------- SOC-1: an invite ends with its maker's place in the club ----------
select pg_temp.act_as(pg_temp.u('01'));
do $$
declare c bigint := (select v::bigint from kept where k = 'club');
begin
  insert into kept values ('a_admin', public.make_club_invite(c, 'coach') ->> 'code'), ('a_skater', public.make_club_invite(c, 'skater') ->> 'code');
  -- One president to a club (0055): A hands it to B.
  if not (public.hand_over_club(c, 'hu_admin_b') ->> 'ok')::boolean then raise exception 'TEST FAILED: not handed over'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('15'));
do $$
declare c bigint := (select v::bigint from kept where k = 'club');
begin
  insert into kept values ('c2_skater', public.make_club_invite(c, 'skater') ->> 'code');
  if not (public.leave_club(c) ->> 'ok')::boolean then raise exception 'TEST FAILED: a coach couldn''t leave'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('02'));
do $$
declare c bigint := (select v::bigint from kept where k = 'club');
begin
  insert into kept values ('b_skater', public.make_club_invite(c, 'skater') ->> 'code');
  if not (public.remove_member(c, 'hu_admin_a') ->> 'ok')::boolean then raise exception 'TEST FAILED: the new president couldn''t remove the old one'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.club_invites where code in (select v from kept where k in ('a_admin', 'a_skater', 'c2_skater'))) then
    raise exception 'TEST FAILED: unused invites outlived their maker leaving or being removed';
  end if;
  if not exists (select 1 from public.club_invites where code = (select v from kept where k = 'b_skater')) then
    raise exception 'TEST FAILED: another admin''s invite went too';
  end if;
end;
$$;
-- An invite still in the table from before 0021, made by the admin now removed, and admin B paused.
insert into public.club_invites (code, club_id, role, made_by, expires_at)
  values ('HHHHHHHHH2', (select v::bigint from kept where k = 'club'), 'admin', pg_temp.u('01'), now() + interval '1 day');
update public.profiles set closed_at = now() where id = pg_temp.u('02');
select pg_temp.act_as(pg_temp.u('04'));
do $$
begin
  if (public.use_club_invite('HHHHHHHHH2') ->> 'ok')::boolean then raise exception 'TEST FAILED: a removed admin''s invite made an admin'; end if;
  if (public.use_club_invite((select v from kept where k = 'b_skater')) ->> 'ok')::boolean then raise exception 'TEST FAILED: a paused admin''s invite worked'; end if;
end;
$$;
reset role;
update public.profiles set closed_at = null where id = pg_temp.u('02');
select pg_temp.act_as(pg_temp.u('04'));
do $$
declare r jsonb := public.use_club_invite((select v from kept where k = 'b_skater'));
begin
  if not (r ->> 'ok')::boolean or (r ->> 'id')::bigint <> (select v::bigint from kept where k = 'club') then
    raise exception 'TEST FAILED: a good invite from an admin back from a pause: %', r;
  end if;
end;
$$;

-- ---------- SOC-11: an adult's "friends of friends" doesn't take in clubmates ----------
reset role;
update public.profiles set who_may_ask = 'fof' where id = pg_temp.u('05');
select pg_temp.act_as(pg_temp.u('06'));
select public.ask_friend('hu_adult_t');
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where from_id = pg_temp.u('06') and to_id = pg_temp.u('05')) then
    raise exception 'TEST FAILED: a clubmate asked an adult who chose friends of friends';
  end if;
end;
$$;

-- ---------- SOC-12: an approved request isn't shown as an older declined one ----------
insert into public.clubs (name, status, asked_by, asked_at) values
  ('Hunt Owls', 'declined', pg_temp.u('08'), now() - interval '2 days'), ('Hunt Owls FSC', 'approved', pg_temp.u('08'), now() - interval '1 day');
select pg_temp.act_as(pg_temp.u('08'));
do $$
begin
  if public.my_clubs() -> 'asked' <> 'null'::jsonb then raise exception 'TEST FAILED: an old declined request showed: %', public.my_clubs() -> 'asked'; end if;
end;
$$;

-- ---------- ICE-4: no undo while schedule changes are switched off ----------
reset role;
update public.kill_switches set enabled = false where name = 'shared_updates';
select pg_temp.act_as(pg_temp.u('03'));
do $$
begin
  if coalesce(public.undo_change(-1) ->> 'why', '') !~ 'switched off' then raise exception 'TEST FAILED: undo while switched off: %', public.undo_change(-1); end if;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'shared_updates';

-- ---------- SRV-3 and SRV-4: a past session isn't moved; two changes can't fill one slot ----------
do $$
declare
  s public.shared_sessions;
begin
  insert into public.shared_sessions (rink_id, kind, day, start_time, end_time) values ('kraken', 'freestyle', pg_temp.d(-1), '05:00', '06:00') returning * into s;
  perform set_config('t.past', s.id::text, false);
end;
$$;
select pg_temp.act_as(pg_temp.u('03'));
do $$
declare r jsonb := public.suggest_change('move', null, current_setting('t.past')::uuid, 'freestyle', pg_temp.d(4), '05:00', '06:00');
begin
  if (r ->> 'ok')::boolean or r ->> 'why' <> 'That session has already passed.' then raise exception 'TEST FAILED: a past session could be moved: %', r; end if;
end;
$$;
reset role;
do $$
declare
  p public.shared_sessions;
  a public.shared_sessions;
  b public.shared_sessions;
  cp bigint;
  ca bigint;
  cb bigint;
begin
  select * into p from public.shared_sessions where id = current_setting('t.past')::uuid;
  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, before)
    values ('kraken', p.id, 'move', 'freestyle', pg_temp.d(4), '05:00', '06:00', public.session_json(p)) returning id into cp;
  if public.apply_change(cp, null, 'skaters') then raise exception 'TEST FAILED: a waiting move of a past session went live'; end if;

  insert into public.shared_sessions (rink_id, kind, day, start_time, end_time) values ('kraken', 'freestyle', pg_temp.d(5), '04:00', '05:00') returning * into a;
  insert into public.shared_sessions (rink_id, kind, day, start_time, end_time) values ('kraken', 'freestyle', pg_temp.d(5), '22:00', '23:00') returning * into b;
  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, before)
    values ('kraken', a.id, 'move', 'freestyle', pg_temp.d(6), '04:00', '05:00', public.session_json(a)) returning id into ca;
  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, before)
    values ('kraken', b.id, 'move', 'freestyle', pg_temp.d(6), '04:00', '05:00', public.session_json(b)) returning id into cb;
  if not public.apply_change(ca, null, 'skaters') then raise exception 'TEST FAILED: the first move was turned down'; end if;
  if public.apply_change(cb, null, 'skaters') then raise exception 'TEST FAILED: a second session moved into a filled slot'; end if;
  if (select count(*) from public.shared_sessions o where o.rink_id = 'kraken' and o.day = pg_temp.d(6) and o.start_time = '04:00'
      and not o.removed and not o.cancelled) <> 1 then
    raise exception 'TEST FAILED: two sessions in one slot';
  end if;
end;
$$;

-- ---------- PR-5: a target the log can record ----------
insert into public.coach_links (coach, student, club_id) values (pg_temp.u('03'), pg_temp.u('07'), (select v::bigint from kept where k = 'club'));
insert into public.coach_shares (student, coach) values (pg_temp.u('07'), pg_temp.u('03'));
select pg_temp.act_as(pg_temp.u('03'));
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
begin
  if (public.give_homework('hu_student', 'free-skate-1.toe-loop', null, null, 4, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: a stars target on a jump'; end if;
  if (public.give_homework('hu_student', 'pre-free-skate.fi-open-mohawk', 3, 5, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: a landings target on a mohawk'; end if;
  if not (public.give_homework('hu_student', 'free-skate-1.toe-loop', 6, 10, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: a jump''s landings target'; end if;
  if not (public.give_homework('hu_student', 'basic-1.two-foot-hop', null, null, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: homework with no target'; end if;
  if not (public.give_homework('hu_student', 'pre-free-skate.fi-open-mohawk', null, null, 4, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: a stars target on a mohawk'; end if;
  if not (public.send_cue_card('hu_student', array['Eyes up']) ->> 'ok')::boolean then raise exception 'TEST FAILED: a cue card'; end if;
end;
$$;

-- ---------- PR-4 and PR-3: when homework is done, and the kiss and cry counts its 15 ----------
-- 6 landed of 40 isn't "land 6 of 10", and a line with only a note isn't practice.
select pg_temp.act_as(pg_temp.u('07'));
insert into public.practice_sessions (id, date, minutes, saved_at) values ('hw1', (now() at time zone 'America/Los_Angeles')::date, 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell, note) values
  ('hw1', 0, 'free-skate-1.toe-loop', 6, 34, ''), ('hw1', 1, 'basic-1.two-foot-hop', null, null, 'didn''t get to it');
do $$
begin
  if exists (select 1 from jsonb_array_elements(public.my_coaching() -> 'homework') h where h ->> 'done' is not null) then
    raise exception 'TEST FAILED: homework ticked by 6 of 40, or by a note: %', public.my_coaching() -> 'homework';
  end if;
end;
$$;
insert into public.practice_sessions (id, date, minutes, saved_at) values ('hw2', (now() at time zone 'America/Los_Angeles')::date, 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell) values ('hw2', 0, 'free-skate-1.toe-loop', 7, 3);
do $$
declare p jsonb := public.my_progress('hw2');
begin
  if not exists (select 1 from jsonb_array_elements(public.my_coaching() -> 'homework') h where h ->> 'skill' = 'free-skate-1.toe-loop' and h ->> 'done' is not null) then
    raise exception 'TEST FAILED: 7 of 10 didn''t meet "land 6 of 10"';
  end if;
  if (p #>> '{session,homework}')::int <> 1 or (p #>> '{session,added}')::int <> (p #>> '{session,xp}')::int + 15 then
    raise exception 'TEST FAILED: the homework''s 15 XP was left out of the kiss and cry: %', p -> 'session';
  end if;
end;
$$;

-- ---------- SOC-17: a blocked coach's homework and cue cards don't show ----------
select public.block_user('hu_coach');
do $$
declare v jsonb := public.my_coaching();
begin
  if jsonb_array_length(v -> 'homework') <> 0 or jsonb_array_length(v -> 'cues') <> 0 then
    raise exception 'TEST FAILED: a blocked coach''s homework or cue cards showed: %', v;
  end if;
end;
$$;

-- ---------- GAME-2: a Fresh Ice day counts twice in the kiss and cry too ----------
reset role;
insert into public.fresh_ice_days (user_id, day) values (pg_temp.u('09'), pg_temp.d(0));
select pg_temp.act_as(pg_temp.u('09'));
insert into public.practice_sessions (id, date, minutes, saved_at, note) values ('fi1', (now() at time zone 'America/Los_Angeles')::date, 0, now(), 'skated');
do $$
declare p jsonb := public.my_progress('fi1');
begin
  if (p ->> 'total')::int <> 40 or (p #>> '{session,added}')::int <> 40 or (p #>> '{session,cap}')::int <> 600 or not (p #>> '{session,fresh}')::boolean then
    raise exception 'TEST FAILED: a Fresh Ice day''s session gave %, total %', p -> 'session', p ->> 'total';
  end if;
end;
$$;

-- ---------- GAME-3: the ring's 30 counts whatever day it lands on, and "closed" only when this session closed it ----------
-- Two sessions on day b, then one typed in for the day before (a). The ring's 30 lands on b, the 3rd by day.
select pg_temp.act_as(pg_temp.u('0a'));
do $$
declare
  t date := (now() at time zone 'America/Los_Angeles')::date;
  a date := case when extract(isodow from (now() at time zone 'America/Los_Angeles')::date) = 1 then t else t - 1 end;
  p jsonb;
begin
  insert into public.practice_sessions (id, date, minutes, saved_at, note) values ('rg1', a + 1, 0, now(), 'skated'), ('rg2', a + 1, 0, now(), 'skated');
  insert into public.practice_sessions (id, date, minutes, saved_at, note) values ('rg3', a, 0, now(), 'skated');
  p := public.my_progress('rg3');
  if not (p #>> '{session,ring_closed}')::boolean or (p #>> '{session,added}')::int <> 50 then
    raise exception 'TEST FAILED: a backdated session that closed the ring gave %', p -> 'session';
  end if;
  insert into public.practice_sessions (id, date, minutes, saved_at, note) values ('rg4', a, 0, now(), 'skated');
  p := public.my_progress('rg4');
  if (p #>> '{session,ring_closed}')::boolean or (p #>> '{session,added}')::int <> 20 then
    raise exception 'TEST FAILED: a session after the ring closed gave %', p -> 'session';
  end if;
end;
$$;

-- ---------- GAME-4: time badges count the whole session ----------
select pg_temp.act_as(pg_temp.u('0b'));
insert into public.practice_sessions (id, date, minutes, saved_at)
  select 'lg' || g, (now() at time zone 'America/Los_Angeles')::date, 150, now() from generate_series(1, 4) g;
reset role;
do $$
declare
  items public.xp_item[] := public.all_items(pg_temp.u('0b'));
  st jsonb := public.progress_state(pg_temp.u('0b'), items);
  b jsonb;
begin
  select x into b from jsonb_array_elements(public.badges_for(pg_temp.u('0b'), items, st)) x where x ->> 'id' = 'hours-10';
  if b ->> 'earned' is null or (b ->> 'progress')::int <> 600 then raise exception 'TEST FAILED: four 150-minute sessions weren''t ten hours: %', b; end if;
  if (st #>> '{week,minutes}')::int <> 600 then raise exception 'TEST FAILED: the week''s time on the ice was %', st #>> '{week,minutes}'; end if;
end;
$$;

-- ---------- GAME-5: streak badges show weeks so far ----------
-- Three weeks in a row closed by off-ice work, the three before this one.
insert into public.office_logs (user_id, day, kind, minutes)
  select pg_temp.u('0c'), w.wk + k, 'strength', 20
  from (select date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date - 7 * n as wk from generate_series(1, 3) n) w, generate_series(0, 2) k;
do $$
declare
  items public.xp_item[] := public.all_items(pg_temp.u('0c'));
  st jsonb := public.progress_state(pg_temp.u('0c'), items);
  b2 jsonb;
  b4 jsonb;
begin
  if (st ->> 'best')::int <> 3 then raise exception 'TEST FAILED: the streak''s set-up gave a best of %', st ->> 'best'; end if;
  select x into b2 from jsonb_array_elements(public.badges_for(pg_temp.u('0c'), items, st)) x where x ->> 'id' = 'streak-2';
  select x into b4 from jsonb_array_elements(public.badges_for(pg_temp.u('0c'), items, st)) x where x ->> 'id' = 'streak-4';
  if b2 ->> 'earned' is null or (b2 ->> 'progress')::int <> 2 or (b2 ->> 'goal')::int <> 2 then raise exception 'TEST FAILED: two weeks running was %', b2; end if;
  if b4 ->> 'earned' is not null or (b4 ->> 'progress')::int <> 3 or (b4 ->> 'goal')::int <> 4 then raise exception 'TEST FAILED: a month of habit was %', b4; end if;
end;
$$;

-- ---------- GAME-7: two new rinks on one day get no number ----------
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values
  (pg_temp.u('0d'), 'kraken', pg_temp.d(-1), 1), (pg_temp.u('0d'), 'kent', pg_temp.d(-1), 1), (pg_temp.u('0d'), 'bremerton', pg_temp.d(0), 1);
do $$
begin
  if (select count(*) from public.inbox_items(pg_temp.u('0d')) i where i.kind = 'stamp' and i.detail = 'A new rink in your passport') <> 2
     or not exists (select 1 from public.inbox_items(pg_temp.u('0d')) i where i.key = 'stamp:bremerton' and i.detail = 'Your 3rd rink') then
    raise exception 'TEST FAILED: the stamps in the inbox said %', (select jsonb_agg(i.detail) from public.inbox_items(pg_temp.u('0d')) i where i.kind = 'stamp');
  end if;
end;
$$;

-- ---------- GAME-9: a title change doesn't fail on a colour that wasn't touched ----------
update public.profiles set avatar_colour = '#a33b72' where id = pg_temp.u('0e');
select pg_temp.act_as(pg_temp.u('0e'));
do $$
begin
  if not (public.set_look('#a33b72', null) ->> 'ok')::boolean then raise exception 'TEST FAILED: a title change failed on the colour kept from a higher level'; end if;
  if (public.set_look('#a33b72', 'Edge seeker') ->> 'ok')::boolean then raise exception 'TEST FAILED: a title above the level'; end if;
  if (public.set_look('#9fd3f5', null) ->> 'ok')::boolean then raise exception 'TEST FAILED: a new colour above the level'; end if;
end;
$$;

-- ---------- New: a large try count on a line with a target doesn't stop the XP ----------
select pg_temp.act_as(pg_temp.u('0f'));
insert into public.practice_sessions (id, date, minutes, saved_at) values ('big', (now() at time zone 'America/Los_Angeles')::date, 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell, target_landed, target_of) values ('big', 0, 'free-skate-1.toe-loop', 400, 400, 99, 99);
do $$
declare p jsonb := public.my_progress('big');
begin
  if (p #>> '{session,parts,targets}')::int <> 0 or (p ->> 'total')::int <= 0 then raise exception 'TEST FAILED: a big try count gave %', p -> 'session'; end if;
end;
$$;

-- ---------- SOC-19: the owner's list is sorted before it is cut to 200 ----------
-- 205 accounts with one report each, then one reported by 3 skaters, made last so an unsorted cut leaves it out.
reset role;
insert into public.profiles (id, username, age_band, created_at) select md5('hunt-r' || g)::uuid, 'hr_' || g, '18+', now() - interval '3 days' from generate_series(1, 205) g;
insert into public.account_reports (reporter, reported, reason) select pg_temp.u('11'), md5('hunt-r' || g)::uuid, 'other' from generate_series(1, 205) g;
insert into public.profiles (id, username, age_band, created_at) values (pg_temp.u('14'), 'hu_three', '18+', now() - interval '3 days');
insert into public.account_reports (reporter, reported, reason, at)
  select r, pg_temp.u('14'), 'unkind', now() - interval '10 days' from unnest(array[pg_temp.u('11'), pg_temp.u('12'), pg_temp.u('13')]) r;
insert into public.staff (user_id, role) values (pg_temp.u('10'), 'owner') on conflict do nothing;
select pg_temp.act_as(pg_temp.u('10'));
do $$
begin
  if not exists (select 1 from jsonb_array_elements(public.review_reports() -> 'accounts') a where a ->> 'username' = 'hu_three') then
    raise exception 'TEST FAILED: an account reported by 3 skaters was cut from the owner''s list';
  end if;
end;
$$;

-- ---------- AC-12: the download holds the reports this skater sent, and only theirs ----------
select pg_temp.act_as(pg_temp.u('12'));
do $$
declare r jsonb := public.my_reports();
begin
  if jsonb_array_length(r -> 'accounts') <> 1 or r -> 'accounts' -> 0 ->> 'username' <> 'hu_three' or r -> 'accounts' -> 0 ->> 'reason' <> 'unkind' then
    raise exception 'TEST FAILED: the download doesn''t hold the account this skater reported: %', r;
  end if;
  if jsonb_typeof(r -> 'schedule_changes') <> 'array' then raise exception 'TEST FAILED: no list of schedule changes marked wrong'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('01'));
do $$
begin
  if jsonb_array_length(public.my_reports() -> 'accounts') <> 0 then raise exception 'TEST FAILED: the download holds someone else''s reports'; end if;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
  if has_function_privilege('authenticated', 'public.homework_met(uuid,text)', 'execute') or has_function_privilege('anon', 'public.is_jump_skill(text)', 'execute')
     or has_function_privilege('anon', 'public.my_reports()', 'execute') then
    raise exception 'TEST FAILED: a helper is open to callers';
  end if;
end;
$$;

select 'all bug hunt checks passed' as result;
