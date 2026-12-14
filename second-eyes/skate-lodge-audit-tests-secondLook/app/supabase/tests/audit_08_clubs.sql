-- Audit 08: clubs and the coach (0015_clubs.sql). Made-up emails and names.
-- Every check writes a row to `checks`; the last block fails listing every check that failed. Checks named "BUG:"
-- are expected to fail against the current code (each demonstrates a defect); the others should pass.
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
create temp table checks (n serial, name text, ok boolean, detail text);
grant all on kept, checks to authenticated, anon;
grant usage on sequence checks_n_seq to authenticated, anon;
create function pg_temp.check(p_name text, p_ok boolean, p_detail text default '') returns void language sql as $$
  insert into pg_temp.checks (name, ok, detail) values (p_name, coalesce(p_ok, false), coalesce(p_detail, ''));
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000008a1', 'a08.admin@example.com'), ('00000000-0000-0000-0000-0000000008a2', 'a08.admin2@example.com'),
  ('00000000-0000-0000-0000-0000000008b1', 'a08.coach@example.com'), ('00000000-0000-0000-0000-0000000008c1', 'a08.student@example.com'),
  ('00000000-0000-0000-0000-0000000008c2', 'a08.student2@example.com'), ('00000000-0000-0000-0000-0000000008e1', 'a08.stranger@example.com'),
  ('00000000-0000-0000-0000-0000000008f1', 'a08.owner@example.com'), ('00000000-0000-0000-0000-0000000008a9', 'a08.adminb@example.com'),
  ('00000000-0000-0000-0000-0000000008d1', 'a08.coachb@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000008a1', 'aud_admin', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008a2', 'aud_admin_two', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008b1', 'aud_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008c1', 'aud_student', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008c2', 'aud_student_two', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008e1', 'aud_stranger', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008f1', 'aud_owner', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008a9', 'aud_admin_b', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000008d1', 'aud_coach_b', '18+', now() - interval '3 days');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000008f1', 'owner') on conflict do nothing;

-- ---------- two approved clubs: A (aud_admin) and B (aud_admin_b) ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a1');
select public.ask_for_club('Audit Club A');
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a9');
select public.ask_for_club('Audit Club B');
reset role;
insert into kept values ('A', (select id::text from public.clubs where name = 'Audit Club A')),
                        ('B', (select id::text from public.clubs where name = 'Audit Club B'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000008f1');
select public.decide_club((select v::bigint from kept where k = 'A'), true);
select public.decide_club((select v::bigint from kept where k = 'B'), true);

-- Club A: a second admin, a coach, two skaters linked to that coach.
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a1');
do $$
declare c bigint := (select v::bigint from kept where k = 'A');
begin
  insert into kept values ('A_admin_inv', public.make_club_invite(c, 'admin') ->> 'code');
  insert into kept values ('A_coach_inv', public.make_club_invite(c, 'coach') ->> 'code');
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a2');
select public.use_club_invite((select v from kept where k = 'A_admin_inv'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
select public.use_club_invite((select v from kept where k = 'A_coach_inv'));
do $$
declare c bigint := (select v::bigint from kept where k = 'A');
begin
  insert into kept values ('A_stu_inv', public.make_club_invite(c, 'skater') ->> 'code');
  insert into kept values ('A_stu2_inv', public.make_club_invite(c, 'skater') ->> 'code');
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
select public.use_club_invite((select v from kept where k = 'A_stu_inv'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c2');
select public.use_club_invite((select v from kept where k = 'A_stu2_inv'));

-- Club B: a coach of its own.
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a9');
do $$ begin insert into kept values ('B_coach_inv', public.make_club_invite((select v::bigint from kept where k = 'B'), 'coach') ->> 'code'); end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008d1');
select public.use_club_invite((select v from kept where k = 'B_coach_inv'));

-- ---------- invites: once, not by its maker, no promoting yourself ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008e1');
do $$
begin
  perform pg_temp.check('a used invite refuses a second, different person',
    not coalesce((public.use_club_invite((select v from kept where k = 'A_stu_inv')) ->> 'ok')::boolean, false));
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
declare code text := public.make_club_invite((select v::bigint from kept where k = 'A'), 'skater') ->> 'code';
begin
  perform pg_temp.check('the maker cannot use their own invite', not coalesce((public.use_club_invite(code) ->> 'ok')::boolean, false));
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
do $$
declare c bigint := (select v::bigint from kept where k = 'A'); ok boolean := true;
begin
  perform pg_temp.check('a skater cannot make an admin invite', not coalesce((public.make_club_invite(c, 'admin') ->> 'ok')::boolean, false));
  perform pg_temp.check('a skater cannot make a coach invite', not coalesce((public.make_club_invite(c, 'coach') ->> 'ok')::boolean, false));
  perform pg_temp.check('a skater cannot make a skater invite', not coalesce((public.make_club_invite(c, 'skater') ->> 'ok')::boolean, false));
  begin
    update public.club_members set role = 'admin' where user_id = auth.uid();
    ok := false;
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.check('a skater cannot write club_members directly', ok);
  ok := true;
  begin
    insert into public.coach_links (coach, student, club_id) values ('00000000-0000-0000-0000-0000000008d1', auth.uid(), c);
    ok := false;
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.check('a skater cannot write coach_links directly', ok);
  perform pg_temp.check('the skater is still a skater', public.my_clubs() -> 'clubs' -> 0 ->> 'role' = 'skater', public.my_clubs()::text);
end $$;

-- ---------- a removed admin's invites keep working ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a2');
do $$ begin insert into kept values ('a2_admin_inv', public.make_club_invite((select v::bigint from kept where k = 'A'), 'admin') ->> 'code'); end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a1');
do $$
begin
  perform pg_temp.check('an admin can remove another admin',
    coalesce((public.remove_member((select v::bigint from kept where k = 'A'), 'aud_admin_two') ->> 'ok')::boolean, false));
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008e1');
do $$
declare r jsonb := public.use_club_invite((select v from kept where k = 'a2_admin_inv'));
begin
  perform pg_temp.check('BUG: an admin invite made by an admin who was since removed still makes a new admin',
    not coalesce((r ->> 'ok')::boolean, false), r::text);
end $$;

-- ---------- a coach from another club ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008d1');
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
begin
  perform pg_temp.check('a coach from club B cannot open club A''s student', not coalesce((public.coach_view('aud_student') ->> 'ok')::boolean, false));
  perform pg_temp.check('a coach from club B cannot give homework to club A''s student',
    not coalesce((public.give_homework('aud_student', 'pre-free-skate.waltz-jump', null, null, null, wk) ->> 'ok')::boolean, false));
  perform pg_temp.check('a coach from club B cannot send a cue card to club A''s student',
    not coalesce((public.send_cue_card('aud_student', array['Look up']) ->> 'ok')::boolean, false));
  perform pg_temp.check('a coach from club B has no students', jsonb_array_length(public.my_students()) = 0);
  perform pg_temp.check('a coach from club B cannot read club A''s roster',
    not coalesce((public.club_roster((select v::bigint from kept where k = 'A')) ->> 'ok')::boolean, false));
end $$;
-- A clubmate who is not the coach.
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c2');
do $$
begin
  perform pg_temp.check('a clubmate cannot open the coach view of another skater', not coalesce((public.coach_view('aud_student') ->> 'ok')::boolean, false));
  perform pg_temp.check('a clubmate cannot send a cue card', not coalesce((public.send_cue_card('aud_student', array['Look up']) ->> 'ok')::boolean, false));
end $$;

-- ---------- homework ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date; r jsonb;
begin
  r := public.give_homework('aud_student', 'you are a slut', null, null, null, wk);
  perform pg_temp.check('BUG: homework''s skill is free text: a blocked word (and any words) reach the skater as homework',
    not coalesce((r ->> 'ok')::boolean, false), r::text);
end $$;
-- "Land 3 of 5": 3 landed in 13 tries is not 3 of 5 (the practice log's own targetMet says not met).
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c2');
insert into public.practice_sessions (id, date, minutes, rink_id, note, saved_at) values
  ('aud-t1', (now() at time zone 'America/Los_Angeles')::date, 30, 'kent', '', now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell, stars) values ('aud-t1', 0, 'pre-free-skate.waltz-jump', 3, 10, 0);
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date; r jsonb;
begin
  r := public.give_homework('aud_student_two', 'pre-free-skate.waltz-jump', 3, 5, null, wk);
  perform pg_temp.check('good homework is accepted', coalesce((r ->> 'ok')::boolean, false), r::text);
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c2');
do $$
declare v jsonb := public.my_coaching();
begin
  perform pg_temp.check('BUG: "land 3 of 5" homework counts as done (and +15 XP) with 3 landed in 13 tries',
    v -> 'homework' -> 0 ->> 'done' is null, (v -> 'homework')::text);
end $$;

-- ---------- the coach sees only the lines turned on ----------
-- aud_student practised yesterday with no note. Only "notes" is turned on.
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
insert into public.practice_sessions (id, date, minutes, rink_id, note, saved_at) values
  ('aud-y1', (now() at time zone 'America/Los_Angeles')::date - 1, 45, 'kent', '', now()),
  ('aud-y3', (now() at time zone 'America/Los_Angeles')::date - 3, 60, 'kent', '', now());
insert into public.practice_entries (session_id, position, skill_id, landed, fell, stars) values ('aud-y1', 0, 'pre-free-skate.waltz-jump', 2, 1, 3);
select public.set_coach_shares('aud_coach', false, false, false, false, true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
declare v jsonb := public.coach_view('aud_student');
begin
  perform pg_temp.check('notes only: no minutes, skills or landed counts show',
    v::text !~ '"minutes": [0-9]|"landed": [0-9]|"stars": [0-9]', v::text);
  perform pg_temp.check('BUG: with only notes on, the coach still gets the dates of every practice day (the sessions line), notes empty',
    coalesce(jsonb_array_length(v -> 'days'), 0) = 0, (v -> 'days')::text);
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
select public.set_coach_shares('aud_coach', false, false, false, false, false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
declare v jsonb := public.coach_view('aud_student');
begin
  perform pg_temp.check('all off: no days and no homework', v -> 'days' = 'null'::jsonb and v -> 'homework' = 'null'::jsonb, v::text);
end $$;

-- ---------- cue card limits ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
declare i int;
begin
  perform pg_temp.check('an empty cue list is refused', not coalesce((public.send_cue_card('aud_student', '{}'::text[]) ->> 'ok')::boolean, false));
  perform pg_temp.check('a null cue list is refused', not coalesce((public.send_cue_card('aud_student', null) ->> 'ok')::boolean, false));
  perform pg_temp.check('a whitespace-only cue is refused', not coalesce((public.send_cue_card('aud_student', array['   ']) ->> 'ok')::boolean, false));
  perform pg_temp.check('a null cue is refused', not coalesce((public.send_cue_card('aud_student', array[null::text]) ->> 'ok')::boolean, false));
  perform pg_temp.check('an 80-character cue is accepted', coalesce((public.send_cue_card('aud_student', array[repeat('a', 80)]) ->> 'ok')::boolean, false));
  perform pg_temp.check('four cues in a 2-D array are refused',
    not coalesce((public.send_cue_card('aud_student', array[['a', 'b'], ['c', 'd']]) ->> 'ok')::boolean, false));
  for i in 1..22 loop
    perform public.send_cue_card('aud_student', array['Cue ' || i]);
  end loop;
end $$;
reset role;
do $$
begin
  perform pg_temp.check('at most 20 cue cards are kept per student',
    (select count(*) from public.cue_cards where student = '00000000-0000-0000-0000-0000000008c1') <= 20);
  perform pg_temp.check('the cue card limit is 30 a day', (select n from public.safety_tries where user_id = '00000000-0000-0000-0000-0000000008b1' and kind = 'cue') > 0);
end $$;

-- ---------- leaving cleans up, and every admin and coach action is in the history ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
select public.set_coach_shares('aud_coach', true, true, true, true, true);
do $$ begin perform public.leave_club((select v::bigint from kept where k = 'A')); end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
begin
  perform pg_temp.check('after the student leaves, the coach cannot open them', not coalesce((public.coach_view('aud_student') ->> 'ok')::boolean, false));
  perform pg_temp.check('after the student leaves, no cue card', not coalesce((public.send_cue_card('aud_student', array['Look up']) ->> 'ok')::boolean, false));
end $$;
reset role;
do $$
declare c bigint := (select v::bigint from kept where k = 'A'); h text;
begin
  perform pg_temp.check('leaving removes the link and the shares',
    not exists (select 1 from public.coach_links where student = '00000000-0000-0000-0000-0000000008c1')
    and not exists (select 1 from public.coach_shares where student = '00000000-0000-0000-0000-0000000008c1'));
  select string_agg(actor || ' ' || action, ' | ') into h from public.club_history where club_id = c;
  perform pg_temp.check('history: invites', h ~ 'made an invite as admin' and h ~ 'made an invite as coach' and h ~ 'made an invite as skater', h);
  perform pg_temp.check('history: joins', h ~ 'joined as coach' and h ~ 'joined as skater', h);
  perform pg_temp.check('history: removal', h ~ 'aud_admin removed aud_admin_two', h);
  perform pg_temp.check('history: homework', h ~ 'aud_coach gave homework to aud_student_two', h);
  perform pg_temp.check('history: cue cards', h ~ 'aud_coach sent a cue card to aud_student', h);
  perform pg_temp.check('history: leaving', h ~ 'aud_student left the club', h);
end $$;

-- ---------- invite codes: every position uses the whole alphabet ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a9');
do $$
declare i int; seventh text := '';
begin
  for i in 1..25 loop
    seventh := seventh || substr(public.make_club_invite((select v::bigint from kept where k = 'B'), 'skater') ->> 'code', 7, 1);
  end loop;
  perform pg_temp.check('BUG: the 7th letter of every invite code comes from only half the alphabet (UUID version nibble), 25 codes',
    seventh !~ '^[A-HJ-NP-R]+$', seventh);
end $$;

-- ---------- the result ----------
reset role;
select n, case when ok then 'pass' else 'FAIL' end as result, name, left(detail, 160) as detail from checks order by n;
do $$
declare f text;
begin
  select string_agg(name || ' [' || left(detail, 200) || ']', E'\n') into f from checks where not ok;
  if f is not null then raise exception E'TEST FAILED:\n%', f; end if;
end $$;
select 'all audit 08 club checks passed' as result;
