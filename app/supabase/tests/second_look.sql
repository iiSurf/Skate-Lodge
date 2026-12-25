-- Checks the second look's database fixes (0022) in a real Postgres. CI runs it last. Each check fails with the functions
-- as they were before 0022. Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.u(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000e2' || n)::uuid $$;
create function pg_temp.names(v jsonb, k text) returns text language sql as $$
  select coalesce(string_agg(x ->> 'username', ',' order by x ->> 'username'), '') from jsonb_array_elements(v -> k) x;
$$;
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email)
  select pg_temp.u(n), 'second.look.' || n || '@example.com'
  from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09', '0a', '0b', '0c', '0d', '0e', '0f', '10', '11', '12', '13']) n;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  (pg_temp.u('01'), 'sl_asker', '18+', now() - interval '3 days'),
  (pg_temp.u('02'), 'sl_bea', '18+', now() - interval '3 days'),
  (pg_temp.u('03'), 'sl_blocker', '18+', now() - interval '3 days'),
  (pg_temp.u('04'), 'sl_shy', '18+', now() - interval '3 days'),
  (pg_temp.u('05'), 'sl_mid', '18+', now() - interval '3 days'),
  (pg_temp.u('06'), 'sl_teen', '13-17', now() - interval '3 days'),
  (pg_temp.u('07'), 'sl_coach', '18+', now() - interval '3 days'),
  (pg_temp.u('08'), 'sl_student', '18+', now() - interval '10 days'),
  (pg_temp.u('09'), 'sl_admin', '18+', now() - interval '3 days'),
  (pg_temp.u('0a'), 'sl_member', '18+', now() - interval '3 days'),
  (pg_temp.u('0b'), 'sl_jumper', '18+', now() - interval '40 days'),
  (pg_temp.u('0c'), 'sl_saver', '18+', now() - interval '10 days'),
  (pg_temp.u('0d'), 'sl_goal', '18+', now() - interval '3 days'),
  (pg_temp.u('0e'), 'sl_stale', '18+', now() - interval '10 days'),
  (pg_temp.u('0f'), 'sl_token', '18+', now() - interval '3 days'),
  (pg_temp.u('10'), 'sl_token_two', '18+', now() - interval '3 days'),
  (pg_temp.u('11'), 'sl_pusher', '18+', now() - interval '3 days'),
  (pg_temp.u('12'), 'sl_bam', '18+', now() - interval '3 days'),
  (pg_temp.u('13'), 'sl_alone', '18+', now() - interval '3 days');
update public.profiles set who_may_ask = 'nobody' where id = pg_temp.u('04');
insert into public.blocks (user_id, blocked) values (pg_temp.u('03'), pg_temp.u('01'));

-- ---------- 07-b: a paused account isn't the friend in the middle ----------
select public.make_friends(pg_temp.u('01'), pg_temp.u('05'));
select public.make_friends(pg_temp.u('05'), pg_temp.u('06'));
update public.profiles set closed_at = now() where id = pg_temp.u('05');
select pg_temp.act_as(pg_temp.u('01'));
do $$
begin
  perform public.ask_friend('sl_teen');
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where from_id = pg_temp.u('01') and to_id = pg_temp.u('06')) then
    raise exception 'TEST FAILED: an adult reached a 13-17 skater through a paused friend in the middle';
  end if;
end;
$$;

-- ---------- 07-a: "You asked" is the same whatever the name turned out to be ----------
select pg_temp.act_as(pg_temp.u('01'));
do $$
declare v jsonb; x jsonb;
begin
  if public.ask_friend('sl_bea') <> '{"ok": true}' or public.ask_friend('sl_nobody_here') <> '{"ok": true}'
     or public.ask_friend('sl_blocker') <> '{"ok": true}' or public.ask_friend('sl_shy') <> '{"ok": true}' then
    raise exception 'TEST FAILED: ask_friend answered differently for different names';
  end if;
  v := public.my_friends();
  if pg_temp.names(v, 'i_asked') <> 'sl_bea,sl_blocker,sl_nobody_here,sl_shy,sl_teen' then
    raise exception 'TEST FAILED: "You asked" tells names apart: %', pg_temp.names(v, 'i_asked');
  end if;
  for x in select * from jsonb_array_elements(v -> 'i_asked') loop
    if (select array_agg(k order by k) from jsonb_object_keys(x) k) <> array['username'] then
      raise exception 'TEST FAILED: a "You asked" line says more than the name asked: %', x;
    end if;
  end loop;
end;
$$;
reset role;
do $$
begin
  if (select string_agg(p.username, ',' order by p.username) from public.friend_requests r join public.profiles p on p.id = r.to_id
      where r.from_id = pg_temp.u('01')) is distinct from 'sl_bea' then
    raise exception 'TEST FAILED: a real request went to someone who doesn''t take it from this skater';
  end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('03'));
do $$
begin
  if pg_temp.names(public.my_friends(), 'asked_me') <> '' then raise exception 'TEST FAILED: the blocker saw a request from the blocked skater'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('01'));
do $$
declare v jsonb;
begin
  perform public.cancel_request('sl_bea');
  perform public.cancel_request('sl_nobody_here');
  v := public.my_friends();
  if pg_temp.names(v, 'i_asked') <> 'sl_blocker,sl_shy,sl_teen' then raise exception 'TEST FAILED: cancelling left "You asked" as %', pg_temp.names(v, 'i_asked'); end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where from_id = pg_temp.u('01')) then raise exception 'TEST FAILED: a cancelled request stayed'; end if;
  if has_table_privilege('authenticated', 'public.friend_asks', 'select') or has_table_privilege('anon', 'public.friend_asks', 'select') then
    raise exception 'TEST FAILED: skaters can read the asks table';
  end if;
end;
$$;

-- ---------- 08-e: every letter can be a code's 7th ----------
insert into public.clubs (name, status) values ('Second Look FSC', 'approved'), ('Lone Admin FSC', 'approved'), ('Solo Look FSC', 'approved');
insert into kept select 'club', id::text from public.clubs where name = 'Second Look FSC';
insert into kept select 'lone', id::text from public.clubs where name = 'Lone Admin FSC';
insert into kept select 'solo', id::text from public.clubs where name = 'Solo Look FSC';
insert into public.club_members (club_id, user_id, role) values
  ((select v::bigint from kept where k = 'club'), pg_temp.u('07'), 'coach'),
  ((select v::bigint from kept where k = 'club'), pg_temp.u('08'), 'skater'),
  ((select v::bigint from kept where k = 'lone'), pg_temp.u('09'), 'admin'),
  ((select v::bigint from kept where k = 'lone'), pg_temp.u('0a'), 'skater'),
  ((select v::bigint from kept where k = 'solo'), pg_temp.u('13'), 'admin');
select pg_temp.act_as(pg_temp.u('07'));
do $$
declare c bigint := (select v::bigint from kept where k = 'club'); letters text := ''; i integer;
begin
  -- Before 0022 the 7th letter was always one of the first 16. 20 codes all landing there now is a 1 in a million chance.
  for i in 1..20 loop
    letters := letters || substr(public.make_club_invite(c, 'skater') ->> 'code', 7, 1);
  end loop;
  if letters !~ '[S-Z2-9]' then raise exception 'TEST FAILED: 20 invites took their 7th letter from only 16 (%)', letters; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('01'));
do $$
declare letters text := ''; i integer;
begin
  for i in 1..20 loop
    letters := letters || substr(public.make_friend_code() ->> 'code', 7, 1);
  end loop;
  if letters !~ '[S-Z2-9]' then raise exception 'TEST FAILED: 20 friend codes took their 7th letter from only 16 (%)', letters; end if;
end;
$$;

-- ---------- 08-b: homework names a skill from the lists ----------
reset role;
insert into public.coach_links (coach, student, club_id) values (pg_temp.u('07'), pg_temp.u('08'), (select v::bigint from kept where k = 'club'));
insert into public.coach_shares (student, coach) values (pg_temp.u('08'), pg_temp.u('07'));
select pg_temp.act_as(pg_temp.u('07'));
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
begin
  if (public.give_homework('sl_student', 'you will skate a double axel tonight', null, null, null, wk) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: typed words were taken as a homework skill';
  end if;
  if (public.give_homework('sl_student', null, null, null, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: homework with no skill'; end if;
  if not (public.give_homework('sl_student', 'free-skate-1.toe-loop', 2, 4, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: a real skill was refused'; end if;
  if not (public.give_homework('sl_student', 'adult-6.lunge', null, null, 3, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: an adult-list skill was refused'; end if;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('authenticated', 'public.is_skill(text)', 'execute') or has_function_privilege('anon', 'public.is_skill(text)', 'execute')
     or has_function_privilege('authenticated', 'public.look_key(text)', 'execute') then
    raise exception 'TEST FAILED: a skater can call a helper';
  end if;
end;
$$;

-- ---------- 08-d: with only notes shared, only days with a note ----------
select pg_temp.act_as(pg_temp.u('08'));
insert into public.practice_sessions (id, date, minutes, note, saved_at) values
  ('sl-note', pg_temp.d(-2), 30, 'edges felt steady', now()),
  ('sl-plain', pg_temp.d(-3), 40, '', now());
reset role;
update public.coach_shares set notes = true where student = pg_temp.u('08') and coach = pg_temp.u('07');
select pg_temp.act_as(pg_temp.u('07'));
do $$
declare v jsonb := public.coach_view('sl_student');
begin
  if jsonb_array_length(v -> 'days') <> 1 or (v -> 'days' -> 0 ->> 'date')::date <> pg_temp.d(-2) then
    raise exception 'TEST FAILED: with only notes shared the coach saw these days: %', v -> 'days';
  end if;
end;
$$;
reset role;
update public.coach_shares set sessions = true where student = pg_temp.u('08') and coach = pg_temp.u('07');
select pg_temp.act_as(pg_temp.u('07'));
do $$
begin
  if jsonb_array_length(public.coach_view('sl_student') -> 'days') <> 2 then raise exception 'TEST FAILED: with sessions shared a day went missing'; end if;
end;
$$;

-- ---------- 05-a: "_" doesn't hide a look-alike ----------
reset role;
do $$
declare m text;
begin
  m := public.username_problem('adr_nin');
  if m is null or m !~ 'reserved for Skate Lodge' then raise exception 'TEST FAILED: adr_nin got past the reserved "admin" (%)', m; end if;
  m := public.username_problem('sl_bar_n');
  if m is null or m !~ 'looks just like' then raise exception 'TEST FAILED: sl_bar_n got past the look-alike of sl_bam (%)', m; end if;
  if public.username_problem('sl_barbara') is not null then raise exception 'TEST FAILED: an innocent name was refused'; end if;
end;
$$;

-- ---------- the last admin ----------
select pg_temp.act_as(pg_temp.u('09'));
do $$
declare r jsonb := public.leave_club((select v::bigint from kept where k = 'lone'));
begin
  if (r ->> 'ok')::boolean or coalesce(r ->> 'why', '') = '' then raise exception 'TEST FAILED: the last admin left a club with members: %', r; end if;
  if jsonb_array_length(public.my_clubs() -> 'clubs') <> 1 then raise exception 'TEST FAILED: a refused leave still left'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('13'));
do $$
begin
  if not (public.leave_club((select v::bigint from kept where k = 'solo')) ->> 'ok')::boolean then raise exception 'TEST FAILED: an admin alone couldn''t leave'; end if;
end;
$$;

-- ---------- 06-a: a late change to a Jump Lab result earns nothing ----------
select pg_temp.act_as(pg_temp.u('0b'));
insert into public.jump_results (id, jump, level, tried, outcome, saved_at, filmed_at) values ('sl-old-fall', 'salchow', 1, 1, 'fell', now(), now());
reset role;
set session_replication_role = replica;
update public.jump_results set first_synced_at = now() - interval '20 days', synced_at = now() - interval '20 days',
  filmed_at = now() - interval '20 days', saved_at = now() - interval '20 days' where user_id = pg_temp.u('0b') and id = 'sl-old-fall';
set session_replication_role = origin;
select pg_temp.act_as(pg_temp.u('0b'));
do $$
begin
  if (public.my_progress() ->> 'total')::int <> 5 then raise exception 'TEST FAILED (setup): the old fall gave %', public.my_progress() ->> 'total'; end if;
end;
$$;
update public.jump_results set outcome = 'landed' where id = 'sl-old-fall';
do $$
declare t integer := (public.my_progress() ->> 'total')::int;
begin
  if t > 5 then raise exception 'TEST FAILED: a 20-day-old result changed to landed earned XP (total %)', t; end if;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.late_jumps where user_id = pg_temp.u('0b') and jump_id = 'sl-old-fall') then raise exception 'TEST FAILED: the late change wasn''t kept'; end if;
end;
$$;

-- ---------- 06-f: a result's day is the server's, not the phone's saved_at ----------
select pg_temp.act_as(pg_temp.u('0c'));
insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('sl-saved', 'other', 1, 1, 'fell', now() - interval '1 day');
do $$
declare p jsonb := public.my_progress();
begin
  if (p ->> 'today')::int <> 5 or (p ->> 'total')::int <> 5 then
    raise exception 'TEST FAILED: a result sent today counted on the phone''s saved_at day (today %, total %)', p ->> 'today', p ->> 'total';
  end if;
end;
$$;

-- ---------- 06-c: a lower goal starts next week, whatever this week holds ----------
select pg_temp.act_as(pg_temp.u('0d'));
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
begin
  if (public.set_weekly_goal(1) ->> 'from_week')::date <> wk + 7 then raise exception 'TEST FAILED: a lower goal started this week on an empty week'; end if;
  if (public.set_weekly_goal(5) ->> 'from_week')::date <> wk then raise exception 'TEST FAILED: a higher goal on an empty week waited'; end if;
  if (public.set_weekly_goal(4) ->> 'from_week')::date <> wk + 7 then raise exception 'TEST FAILED: lowering again started this week'; end if;
end;
$$;

-- ---------- 06-e: a check-in older than 4 hours gives no x 1.5 ----------
reset role;
insert into public.checkins (user_id, rink_id, at) values (pg_temp.u('0e'), 'kent', now() - interval '6 hours');
select pg_temp.act_as(pg_temp.u('0e'));
insert into public.practice_sessions (id, date, minutes, rink_id, saved_at)
  values ('sl-stale', ((now() - interval '6 hours') at time zone 'America/Los_Angeles')::date, 30, 'kent', now());
reset role;
do $$
begin
  if (select checked_in from public.practice_sessions where user_id = pg_temp.u('0e') and id = 'sl-stale') then
    raise exception 'TEST FAILED: a check-in 6 hours old marked a session checked in';
  end if;
end;
$$;

-- ---------- 10-b: a spent token isn't taken back below nothing ----------
do $$
declare s1 uuid; s2 uuid; c1 bigint; c2 bigint;
begin
  insert into public.shared_sessions (rink_id, kind, day, start_time, end_time) values ('kent', 'public', pg_temp.d(20), '05:00', '05:45') returning id into s1;
  insert into public.shared_sessions (rink_id, kind, day, start_time, end_time) values ('kent', 'public', pg_temp.d(21), '05:00', '05:45') returning id into s2;
  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, status, by_user, live_at)
    values ('kent', s1, 'add', 'public', pg_temp.d(20), '05:00', '05:45', 'live', pg_temp.u('0f'), now()) returning id into c1;
  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, status, by_user, live_at)
    values ('kent', s2, 'add', 'public', pg_temp.d(21), '05:00', '05:45', 'live', pg_temp.u('10'), now()) returning id into c2;
  insert into kept values ('change', c1::text);
  insert into public.fresh_ice_earned (user_id, change_id) values (pg_temp.u('0f'), c1), (pg_temp.u('10'), c2);
  -- The first skater spent theirs today; the second still holds theirs.
  insert into public.fresh_ice_days (user_id, day) values (pg_temp.u('0f'), pg_temp.d(0));
  perform public.revert_change(c1, 'wrong', null);
  perform public.revert_change(c2, 'wrong', null);
  if (select count(*) from public.fresh_ice_earned where user_id = pg_temp.u('0f')) < (select count(*) from public.fresh_ice_days where user_id = pg_temp.u('0f')) then
    raise exception 'TEST FAILED: a spent token was taken back, leaving the skater owing one';
  end if;
  if exists (select 1 from public.fresh_ice_earned where user_id = pg_temp.u('10')) then raise exception 'TEST FAILED: a held token wasn''t taken back'; end if;
end;
$$;

-- ---------- 11-b: one skater past the day's count doesn't stop pushes for everyone ----------
update public.kill_switches set enabled = true where name = 'push';
update public.schedule_alerts set pushed_at = now() where pushed_at is null;
insert into public.push_sends (user_id, day, n) values (pg_temp.u('11'), public.la_today(), 1000);
insert into public.schedule_alerts (user_id, change_id, what) values (pg_temp.u('11'), (select v::bigint from kept where k = 'change'), 'live');
do $$
begin
  begin
    perform public.push_due();
  exception when check_violation then
    raise exception 'TEST FAILED: one skater at 1000 pushes stopped push_due for everyone';
  end;
  if (select n from public.push_sends where user_id = pg_temp.u('11') and day = public.la_today()) <> 1000 then raise exception 'TEST FAILED: the count went past its cap'; end if;
end;
$$;

-- ---------- 09-a: an empty outfit isn't an outfit ----------
do $$
begin
  if public.outfit_ok('{}') is distinct from false then raise exception 'TEST FAILED: {} passed the outfit check'; end if;
end;
$$;
select pg_temp.act_as(pg_temp.u('01'));
do $$
begin
  if (public.set_outfit('{}') ->> 'ok')::boolean then raise exception 'TEST FAILED: an empty outfit was saved'; end if;
end;
$$;

-- ---------- the refresh job's turn, claimed once ----------
reset role;
do $$
begin
  if not public.claim_job('second-look-test', interval '10 minutes') then raise exception 'TEST FAILED: the first claim was refused'; end if;
  if public.claim_job('second-look-test', interval '10 minutes') then raise exception 'TEST FAILED: a second claim at once was given the job too'; end if;
  update public.job_runs set last_started = now() - interval '11 minutes' where name = 'second-look-test';
  if not public.claim_job('second-look-test', interval '10 minutes') then raise exception 'TEST FAILED: the job wasn''t claimed after its wait'; end if;
  if has_function_privilege('authenticated', 'public.claim_job(text,interval)', 'execute') or has_function_privilege('anon', 'public.claim_job(text,interval)', 'execute')
     or not has_function_privilege('service_role', 'public.claim_job(text,interval)', 'execute') then
    raise exception 'TEST FAILED: claim_job is open to the wrong callers';
  end if;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

select 'all second look checks passed' as result;
