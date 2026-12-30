-- Tries to break clubs and coaches in a real Postgres (CI runs it after the profile checks). Made-up emails and names.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
  end if;
end;
$$;
-- Passes a value from one skater's step to the next.
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000007a1', 'club.admin@example.com'), ('00000000-0000-0000-0000-0000000007b1', 'club.coach@example.com'),
  ('00000000-0000-0000-0000-0000000007c1', 'club.student@example.com'), ('00000000-0000-0000-0000-0000000007d1', 'club.other@example.com'),
  ('00000000-0000-0000-0000-0000000007e1', 'club.stranger@example.com'), ('00000000-0000-0000-0000-0000000007f1', 'club.owner@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000007a1', 'ada_admin', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000007b1', 'cora_coach', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000007c1', 'stu_student', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000007d1', 'oli_other', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000007e1', 'sam_stranger', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000007f1', 'own_er', '18+', now() - interval '3 days');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000007f1', 'owner') on conflict do nothing;

-- ---------- a club starts only with the owner's yes ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
begin
  if (public.ask_for_club('<script>') ->> 'ok')::boolean then raise exception 'TEST FAILED: a club name with markup'; end if;
  if (public.ask_for_club('Porn Club') ->> 'ok')::boolean then raise exception 'TEST FAILED: a club name with a blocked word'; end if;
  if not (public.ask_for_club('Riverside FSC') ->> 'ok')::boolean then raise exception 'TEST FAILED: a good club name was refused'; end if;
  if (public.ask_for_club('Second Club') ->> 'ok')::boolean then raise exception 'TEST FAILED: two pending clubs'; end if;
  if jsonb_array_length(public.my_clubs() -> 'clubs') <> 0 then raise exception 'TEST FAILED: a pending club counted'; end if;
  begin
    perform 1 from public.clubs;
    raise exception 'TEST FAILED: a skater read the clubs table';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
insert into kept values ('club', (select id::text from public.clubs where name = 'Riverside FSC'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
begin
  if (public.make_club_invite((select v::bigint from kept where k = 'club'), 'skater') ->> 'ok')::boolean then raise exception 'TEST FAILED: an invite to a pending club'; end if;
  begin
    perform public.decide_club((select v::bigint from kept where k = 'club'), true);
    raise exception 'TEST FAILED: a skater approved a club';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007f1');
do $$
begin
  if public.club_requests()::text !~ 'Riverside FSC' then raise exception 'TEST FAILED: the owner didn''t see the request'; end if;
  perform public.decide_club((select v::bigint from kept where k = 'club'), true);
end;
$$;

-- ---------- invites: once, 7 days, in their role; only a coach's skater invite links ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare c bigint := (select v::bigint from kept where k = 'club');
begin
  if public.my_clubs() -> 'clubs' -> 0 ->> 'role' <> 'admin' then raise exception 'TEST FAILED: the asker wasn''t admin'; end if;
  insert into kept values ('coach_inv', public.make_club_invite(c, 'coach') ->> 'code');
  insert into kept values ('admin_skater_inv', public.make_club_invite(c, 'skater') ->> 'code');
  if (public.make_club_invite(c, 'owner') ->> 'ok')::boolean then raise exception 'TEST FAILED: an invite as owner'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$
declare c bigint := (select v::bigint from kept where k = 'club'); r jsonb;
begin
  r := public.use_club_invite((select v from kept where k = 'coach_inv'));
  if not (r ->> 'ok')::boolean or r ->> 'role' <> 'coach' then raise exception 'TEST FAILED: a teen coach couldn''t join: %', r; end if;
  if (public.make_club_invite(c, 'admin') ->> 'ok')::boolean then raise exception 'TEST FAILED: a coach invited an admin'; end if;
  insert into kept values ('student_inv', public.make_club_invite(c, 'skater') ->> 'code');
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007d1');
do $$
begin
  if (public.use_club_invite((select v from kept where k = 'coach_inv')) ->> 'ok')::boolean then raise exception 'TEST FAILED: an invite worked twice'; end if;
  if not (public.use_club_invite((select v from kept where k = 'admin_skater_inv')) ->> 'ok')::boolean then raise exception 'TEST FAILED: an admin''s skater invite'; end if;
  if jsonb_array_length(public.my_coaching() -> 'coaches') <> 0 then raise exception 'TEST FAILED: an admin''s invite linked a coach'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007c1');
do $$
declare r jsonb;
begin
  r := public.use_club_invite((select v from kept where k = 'student_inv'));
  if r ->> 'coach' <> 'cora_coach' then raise exception 'TEST FAILED: a coach''s invite didn''t link: %', r; end if;
  r := public.my_coaching() -> 'coaches' -> 0;
  if r ->> 'username' <> 'cora_coach' or (r ->> 'sessions')::boolean or (r ->> 'skills')::boolean then raise exception 'TEST FAILED: shares weren''t all off: %', r; end if;
end;
$$;
reset role;
update public.club_invites set expires_at = now() - interval '1 second' where used_at is null;
insert into kept select 'old_inv', code from public.club_invites where used_at is null limit 1;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007e1');
do $$
begin
  if exists (select 1 from kept where k = 'old_inv') and (public.use_club_invite((select v from kept where k = 'old_inv')) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: an old invite worked';
  end if;
  if (public.club_roster((select v::bigint from kept where k = 'club')) ->> 'ok')::boolean then raise exception 'TEST FAILED: a stranger read the roster'; end if;
  begin
    perform 1 from public.club_members;
    raise exception 'TEST FAILED: a skater read club_members';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- the coach sees only turned-on lines, from before today, never a rink ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000007c1');
insert into public.practice_sessions (id, date, minutes, rink_id, note, saved_at) values
  ('y1', (now() at time zone 'America/Los_Angeles')::date - 1, 50, 'kent', 'felt good', now()),
  ('t1', (now() at time zone 'America/Los_Angeles')::date, 30, 'kent', '', now());
-- Today's session meets this week's homework whatever day it is (yesterday is last week on a Monday); the coach sees
-- only yesterday's.
insert into public.practice_entries (session_id, position, skill_id, landed, fell, stars) values ('y1', 0, 'pre-free-skate.waltz-jump', 4, 1, 0), ('t1', 0, 'pre-free-skate.waltz-jump', 3, 2, 0);
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$
declare v jsonb := public.coach_view('stu_student');
begin
  if not (v ->> 'ok')::boolean or v -> 'days' <> 'null'::jsonb and jsonb_array_length(v -> 'days') > 0 then raise exception 'TEST FAILED: lines showed with everything off: %', v; end if;
  if (public.coach_view('oli_other') ->> 'ok')::boolean then raise exception 'TEST FAILED: a coach saw someone who isn''t their student'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007c1');
select public.set_coach_shares('cora_coach', true, false, true, true, false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$
declare v jsonb := public.coach_view('stu_student'); d jsonb;
begin
  if jsonb_array_length(v -> 'days') <> 1 then raise exception 'TEST FAILED: today showed, or yesterday didn''t: %', v -> 'days'; end if;
  d := v -> 'days' -> 0;
  if (d ->> 'minutes')::int <> 50 or d -> 'skills' -> 0 ->> 'landed' <> '4' or d -> 'skills' -> 0 -> 'stars' <> 'null'::jsonb or d -> 'notes' <> 'null'::jsonb then
    raise exception 'TEST FAILED: the day showed more or less than turned on: %', d;
  end if;
  if v::text ~ 'kent|y1|felt good' then raise exception 'TEST FAILED: a rink, a session id or a note showed'; end if;
end;
$$;

-- ---------- homework and cue cards ----------
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
begin
  if (public.give_homework('stu_student', 'pre-free-skate.waltz-jump', 3, 5, 4, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: two kinds of target'; end if;
  if (public.give_homework('stu_student', 'pre-free-skate.waltz-jump', null, null, null, wk + 21) ->> 'ok')::boolean then raise exception 'TEST FAILED: homework three weeks out'; end if;
  if (public.give_homework('oli_other', 'pre-free-skate.waltz-jump', null, null, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: homework for someone else''s skater'; end if;
  if not (public.give_homework('stu_student', 'pre-free-skate.waltz-jump', 3, 5, null, wk) ->> 'ok')::boolean then raise exception 'TEST FAILED: good homework refused'; end if;
  if (public.send_cue_card('stu_student', array['knees bent', 'b', 'c', 'd']) ->> 'ok')::boolean then raise exception 'TEST FAILED: four cues'; end if;
  if (public.send_cue_card('stu_student', array[repeat('x', 81)]) ->> 'ok')::boolean then raise exception 'TEST FAILED: an 81-character cue'; end if;
  if (public.send_cue_card('stu_student', array['you are a slut']) ->> 'ok')::boolean then raise exception 'TEST FAILED: a blocked word in a cue'; end if;
  if not (public.send_cue_card('stu_student', array['Knees bent on landing', 'Hold the edge']) ->> 'ok')::boolean then raise exception 'TEST FAILED: a good cue card refused'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007c1');
do $$
declare v jsonb := public.my_coaching();
begin
  if jsonb_array_length(v -> 'homework') <> 1 or v -> 'homework' -> 0 ->> 'done' is null then
    raise exception 'TEST FAILED: today''s 3 landed didn''t meet "land 3 of 5" this week: %', v -> 'homework';
  end if;
  if v -> 'cues' -> 0 -> 'cues' ->> 0 <> 'Knees bent on landing' then raise exception 'TEST FAILED: the cue card was %', v -> 'cues'; end if;
  if not (public.report_cue((v -> 'cues' -> 0 ->> 'id')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a cue couldn''t be reported'; end if;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.account_reports where reported = '00000000-0000-0000-0000-0000000007b1' and note ~ 'Knees bent') then
    raise exception 'TEST FAILED: the reported cue didn''t reach the review';
  end if;
  if not exists (select 1 from unnest(public.all_items('00000000-0000-0000-0000-0000000007c1')) i where i.kind = 'homework' and i.xp = 15) then
    raise exception 'TEST FAILED: met homework earned no XP';
  end if;
end;
$$;

-- ---------- the roster, the history, clubmates, and unlinking ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare v jsonb := public.club_roster((select v::bigint from kept where k = 'club'));
begin
  if jsonb_array_length(v -> 'members') <> 4 or v::text ~ '@example|13-17|kent' then raise exception 'TEST FAILED: the roster was %', v; end if;
  if v::text ~ 'sent a cue card' then raise exception 'TEST FAILED: a cue card is in the club''s history (0102: it isn''t kept)'; end if;
  if not (public.friend_profile('oli_other') ->> 'ok')::boolean then raise exception 'TEST FAILED: a clubmate couldn''t open a profile'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007d1');
do $$
begin
  if public.club_roster((select v::bigint from kept where k = 'club')) -> 'history' <> 'null'::jsonb then raise exception 'TEST FAILED: a skater saw the history'; end if;
  perform public.ask_friend('stu_student');
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.friend_requests where from_id = '00000000-0000-0000-0000-0000000007d1' and to_id = '00000000-0000-0000-0000-0000000007c1') then
    raise exception 'TEST FAILED: a clubmate couldn''t ask a teen';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007c1');
select public.unlink_coach('cora_coach');
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$
begin
  if (public.coach_view('stu_student') ->> 'ok')::boolean then raise exception 'TEST FAILED: the coach still saw an unlinked student'; end if;
  if (public.send_cue_card('stu_student', array['hi']) ->> 'ok')::boolean then raise exception 'TEST FAILED: a cue to an unlinked student'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007c1');
do $$
begin
  if jsonb_array_length(public.my_coaching() -> 'cues') < 1 then raise exception 'TEST FAILED: unlinking took the student''s cue cards'; end if;
  perform public.leave_club((select v::bigint from kept where k = 'club'));
  if jsonb_array_length(public.my_clubs() -> 'clubs') <> 0 then raise exception 'TEST FAILED: leaving didn''t'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

select 'all club checks passed' as result;
