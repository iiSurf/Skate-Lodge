-- Sweep 10 (passing: rules of clubs and coaching). Made-up names. Run on a fresh clone of the migrated database.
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
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a101', 'sw10.admin@example.com'), ('00000000-0000-0000-0000-00000000a102', 'sw10.coach@example.com'),
  ('00000000-0000-0000-0000-00000000a103', 'sw10.student@example.com'), ('00000000-0000-0000-0000-00000000a104', 'sw10.admin2@example.com'),
  ('00000000-0000-0000-0000-00000000a105', 'sw10.coachb@example.com'), ('00000000-0000-0000-0000-00000000a106', 'sw10.adminb@example.com'),
  ('00000000-0000-0000-0000-00000000a107', 'sw10.stranger@example.com'), ('00000000-0000-0000-0000-00000000a108', 'sw10.owner@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-00000000a101', 'sw10_admin', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a102', 'sw10_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a103', 'sw10_student', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a104', 'sw10_admintwo', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a105', 'sw10_coachb', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a106', 'sw10_adminb', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a107', 'sw10_stranger', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000a108', 'sw10_owner', '18+', now() - interval '3 days');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-00000000a108', 'owner') on conflict do nothing;

-- Club A (admin, coach, student) and club B (adminb, coachb), both approved by the owner.
select pg_temp.act_as('00000000-0000-0000-0000-00000000a101');
select public.ask_for_club('Sweep Ten A');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a106');
select public.ask_for_club('Sweep Ten B');
reset role;
insert into kept select 'A', id::text from public.clubs where name = 'Sweep Ten A';
insert into kept select 'B', id::text from public.clubs where name = 'Sweep Ten B';
select pg_temp.act_as('00000000-0000-0000-0000-00000000a108');
select public.decide_club(v::bigint, true) from kept where k in ('A', 'B');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a101');
insert into kept values ('coach_inv', public.make_club_invite((select v::bigint from kept where k = 'A'), 'coach') ->> 'code');
insert into kept values ('admin_inv', public.make_club_invite((select v::bigint from kept where k = 'A'), 'admin') ->> 'code');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a102');
select public.use_club_invite(v) from kept where k = 'coach_inv';
insert into kept values ('student_inv', public.make_club_invite((select v::bigint from kept where k = 'A'), 'skater') ->> 'code');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a103');
select public.use_club_invite(v) from kept where k = 'student_inv';
select pg_temp.act_as('00000000-0000-0000-0000-00000000a106');
insert into kept values ('coachb_inv', public.make_club_invite((select v::bigint from kept where k = 'B'), 'coach') ->> 'code');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a105');
select public.use_club_invite(v) from kept where k = 'coachb_inv';
reset role;
-- invite reuse, self use, strangers
select pg_temp.act_as('00000000-0000-0000-0000-00000000a107');
do $$
begin
  if (public.use_club_invite((select v from kept where k = 'student_inv')) ->> 'ok')::boolean then raise exception 'TEST FAILED: used invite reused'; end if;
  if (public.club_roster((select v::bigint from kept where k = 'A')) ->> 'ok')::boolean then raise exception 'TEST FAILED: stranger read roster'; end if;
  if (public.make_club_invite((select v::bigint from kept where k = 'A'), 'skater') ->> 'ok')::boolean then raise exception 'TEST FAILED: stranger made invite'; end if;
  if (public.remove_member((select v::bigint from kept where k = 'A'), 'sw10_student') ->> 'ok')::boolean then raise exception 'TEST FAILED: stranger removed member'; end if;
end;
$$;
-- self-promotion: coach and skater cannot make admin/coach invites
select pg_temp.act_as('00000000-0000-0000-0000-00000000a102');
do $$
begin
  if (public.make_club_invite((select v::bigint from kept where k = 'A'), 'admin') ->> 'ok')::boolean then raise exception 'TEST FAILED: coach made admin invite'; end if;
  if (public.make_club_invite((select v::bigint from kept where k = 'A'), 'coach') ->> 'ok')::boolean then raise exception 'TEST FAILED: coach made coach invite'; end if;
  if (public.make_club_invite((select v::bigint from kept where k = 'B'), 'skater') ->> 'ok')::boolean then raise exception 'TEST FAILED: coach A invited into club B'; end if;
  if (public.coach_view('sw10_student') ->> 'ok')::boolean is not true then raise exception 'TEST FAILED: own student not visible'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000a103');
do $$
begin
  if (public.make_club_invite((select v::bigint from kept where k = 'A'), 'admin') ->> 'ok')::boolean then raise exception 'TEST FAILED: skater made invite'; end if;
  if (public.remove_member((select v::bigint from kept where k = 'A'), 'sw10_coach') ->> 'ok')::boolean then raise exception 'TEST FAILED: skater removed coach'; end if;
end;
$$;
-- coach of club B: no access to club A's student, no homework, no cue, no roster
select pg_temp.act_as('00000000-0000-0000-0000-00000000a105');
do $$
begin
  if (public.coach_view('sw10_student') ->> 'ok')::boolean then raise exception 'TEST FAILED: coach B read student of A'; end if;
  if (public.give_homework('sw10_student', 'pre-free-skate.waltz-jump', 3, 5, null, date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date) ->> 'ok')::boolean then raise exception 'TEST FAILED: coach B gave homework'; end if;
  if (public.send_cue_card('sw10_student', array['hi']) ->> 'ok')::boolean then raise exception 'TEST FAILED: coach B sent cue'; end if;
  if (public.club_roster((select v::bigint from kept where k = 'A')) ->> 'ok')::boolean then raise exception 'TEST FAILED: coach B read roster A'; end if;
end;
$$;
-- shares: lines turned off stay hidden
select pg_temp.act_as('00000000-0000-0000-0000-00000000a103');
insert into public.practice_sessions (id, date, minutes, rink_id, note, saved_at) values
  ('sw1', (now() at time zone 'America/Los_Angeles')::date - 1, 40, 'kent', 'secret note', now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell, stars) values ('sw1', 0, 'pre-free-skate.waltz-jump', 4, 1, 3);
select public.set_coach_shares('sw10_coach', false, true, false, false, false);
select pg_temp.act_as('00000000-0000-0000-0000-00000000a102');
do $$
declare v jsonb := public.coach_view('sw10_student'); d jsonb;
begin
  d := v -> 'days' -> 0;
  if d -> 'minutes' <> 'null'::jsonb or d -> 'notes' <> 'null'::jsonb or d -> 'skills' -> 0 -> 'landed' <> 'null'::jsonb or d -> 'skills' -> 0 -> 'tries' <> 'null'::jsonb
     or v::text ~ 'secret|kent' then raise exception 'TEST FAILED: turned-off lines showed: %', v; end if;
  if v -> 'homework' <> 'null'::jsonb then raise exception 'TEST FAILED: homework showed while off'; end if;
end;
$$;
-- block ends coaching both ways
select pg_temp.act_as('00000000-0000-0000-0000-00000000a103');
select public.block_user('sw10_coach');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a102');
do $$
begin
  if (public.coach_view('sw10_student') ->> 'ok')::boolean then raise exception 'TEST FAILED: blocked student still visible'; end if;
  if (public.send_cue_card('sw10_student', array['hi']) ->> 'ok')::boolean then raise exception 'TEST FAILED: cue to blocker'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.coach_links) or exists (select 1 from public.coach_shares where student = '00000000-0000-0000-0000-00000000a103') then raise exception 'TEST FAILED: link or share left after block'; end if;
end;
$$;
-- invite outliving its maker; last admin
select pg_temp.act_as('00000000-0000-0000-0000-00000000a101');
do $$
declare c bigint := (select v::bigint from kept where k = 'A');
begin
  if public.leave_club(c) ->> 'ok' = 'true' then raise exception 'TEST FAILED: last admin left while others remain'; end if;
  insert into kept values ('adm2', public.make_club_invite(c, 'coach') ->> 'code');
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000a104');
select public.use_club_invite(v) from kept where k = 'adm2';
select pg_temp.act_as('00000000-0000-0000-0000-00000000a101');
select public.make_club_invite((select v::bigint from kept where k = 'A'), 'coach');
-- One president to a club (0055), who hands it over before leaving.
select public.hand_over_club((select v::bigint from kept where k = 'A'), 'sw10_admintwo');
reset role;
insert into kept select 'late', code from public.club_invites where made_by = '00000000-0000-0000-0000-00000000a101' and used_at is null limit 1;
select pg_temp.act_as('00000000-0000-0000-0000-00000000a101');
select public.leave_club((select v::bigint from kept where k = 'A'));
select pg_temp.act_as('00000000-0000-0000-0000-00000000a107');
do $$
begin
  if (public.use_club_invite((select v from kept where k = 'late')) ->> 'ok')::boolean then raise exception 'TEST FAILED: invite outlived its maker'; end if;
end;
$$;
-- history has the actions
reset role;
do $$
declare h text := (select string_agg(k.action, '; ') from public.club_history k where k.club_id = (select v::bigint from kept where k = 'A'));
begin
  if h !~ 'made an invite' or h !~ 'left the club' or h !~ 'joined as' then raise exception 'TEST FAILED: history missing actions: %', h; end if;
end;
$$;
select 'ok' as result;
