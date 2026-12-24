-- Tries to break "a coach films a skill" (0066) in a real Postgres (CI runs it after the other checks): only the coach and the
-- linked students they ticked ever reach a video (a stranger, a clubmate, a friend, another of the coach's students, a coach
-- from another club, a second coach of the same student, someone signed out, and a sign-in without the code are each
-- refused), the limits hold, no typed words get in, and every way one ends puts its file on the right list. Made-up names.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  end if;
end;
$$;
create function pg_temp.as_job() returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', false);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', false);
end;
$$;
create function pg_temp.id(p text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000066' || p)::uuid $$;
create function pg_temp.is(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'TEST FAILED: %', what; end if;
end;
$$;
-- A good movement: 12 frames of 57 numbers.
create function pg_temp.moves(v jsonb default '12') returns jsonb language sql immutable as $$
  select jsonb_build_object('fps', 30, 'air', '[2, 6]'::jsonb, 'extra', 'dropped', 'frames', (select jsonb_agg((select jsonb_agg(v) from generate_series(1, 57))) from generate_series(1, 12)));
$$;
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon, service_role;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(u.k), 'show.' || u.k || '@example.com' from unnest(array['a1', 'b1', 'c1', 'c2', 'd1', 'e1', 'f1', 'a2', 'b2', 'c3', 'e9']) u(k);
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x.k), x.n, x.a, now() - interval '3 days' from (values
  ('a1', 'show_admin', '18+'), ('b1', 'show_coach', '18+'), ('c1', 'show_teen', '13-17'), ('c2', 'show_other', '18+'), ('d1', 'show_mate', '18+'), ('e1', 'show_stranger', '18+'),
  ('f1', 'show_far_coach', '18+'), ('a2', 'show_second', '18+'), ('b2', 'show_friend', '18+'), ('c3', 'show_young_coach', '13-17'), ('e9', 'show_owner', '18+')) x(k, n, a);
insert into public.staff (user_id, role) values (pg_temp.id('e9'), 'owner') on conflict do nothing;
insert into public.clubs (name, status, asked_by) values ('Showtown FSC', 'approved', pg_temp.id('a1')), ('Fartown FSC', 'approved', pg_temp.id('f1'));
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.id(m.u), m.r from public.clubs c, (values
  ('a1', 'admin'), ('b1', 'coach'), ('a2', 'coach'), ('c3', 'coach'), ('c1', 'skater'), ('c2', 'skater'), ('d1', 'skater')) m(u, r) where c.name = 'Showtown FSC';
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.id('f1'), 'admin' from public.clubs c where c.name = 'Fartown FSC';
insert into public.coach_links (coach, student, club_id) select pg_temp.id(l.c), pg_temp.id(l.s), k.id from public.clubs k,
  (values ('b1', 'c1'), ('b1', 'c2'), ('a2', 'c1'), ('c3', 'c1')) l(c, s) where k.name = 'Showtown FSC';
insert into public.friends (a, b) values (least(pg_temp.id('c1'), pg_temp.id('b2')), greatest(pg_temp.id('c1'), pg_temp.id('b2')));

-- ---------- starting one ----------

create function pg_temp.start(p_students text[], p_skill text default 'pre-free-skate.waltz-jump', p_bytes integer default 3000000, p_seconds numeric default 6, p_fps numeric default 60,
  p_cues text[] default array['Arms in fast', 'Hold the landing'], p_moves jsonb default pg_temp.moves()) returns jsonb language sql volatile as $$
  select public.show_start(p_skill, p_bytes, p_seconds, p_fps, p_cues, p_students, p_moves);
$$;
do $$
declare r jsonb;
begin
  -- Nobody signed out, and nobody without the code.
  perform pg_temp.act_as(null);
  begin perform pg_temp.start(array['show_teen']); raise exception 'TEST FAILED: signed out could start one'; exception when insufficient_privilege then null; end;
  perform pg_temp.act_as(pg_temp.id('b1'), 'aal1');
  begin perform pg_temp.start(array['show_teen']); raise exception 'TEST FAILED: started without the code'; exception when insufficient_privilege then null; end;
  -- A coach under 18, a skater, a stranger, a coach of another club.
  perform pg_temp.act_as(pg_temp.id('c3'));
  perform pg_temp.is(pg_temp.start(array['show_teen']) ->> 'why' = 'off', 'a coach under 18 is refused');
  perform pg_temp.is(public.shows_by_me() = '{"on": false, "shows": []}', 'a coach under 18 sees nothing to press');
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(pg_temp.start(array['show_other']) ->> 'why' = 'off', 'a skater under 18 can''t send one');
  perform pg_temp.act_as(pg_temp.id('c2'));
  perform pg_temp.is(pg_temp.start(array['show_teen']) ->> 'why' = 'student', 'a skater can''t send one to a clubmate');
  perform pg_temp.act_as(pg_temp.id('f1'));
  perform pg_temp.is(pg_temp.start(array['show_teen']) ->> 'why' = 'student', 'a coach from another club can''t send one');
  -- The coach: not to a clubmate, not to nobody, not with one name wrong.
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is(pg_temp.start(array['show_mate']) ->> 'why' = 'student', 'not to someone who isn''t a student');
  perform pg_temp.is(pg_temp.start(array['show_teen', 'show_mate']) ->> 'why' = 'student', 'one wrong name stops it');
  perform pg_temp.is(pg_temp.start(array['show_teen', 'nobody_here']) ->> 'why' = 'student', 'a name nobody has stops it');
  perform pg_temp.is(pg_temp.start(array['show_coach']) ->> 'why' = 'student', 'not to themself');
  perform pg_temp.is(pg_temp.start('{}') ->> 'why' = 'student', 'not to nobody');
  perform pg_temp.is(pg_temp.start(null) ->> 'why' = 'student', 'not to null');
  -- No typed words, and only real skills and sizes.
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_cues => array['Meet me after practice']) ->> 'why' = 'cues', 'typed words are refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_cues => array['Look up', null]) ->> 'why' = 'cues', 'a null cue is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_cues => array['Look up', 'Look up']) ->> 'why' = 'cues', 'the same cue twice is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_cues => array['Look up', 'Arms in fast', 'Stay on the edge', 'Hold the landing']) ->> 'why' = 'cues', 'four cues are refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_skill => 'call me') ->> 'why' = 'skill', 'a made-up skill is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_bytes => 31457281) ->> 'why' = 'size', 'over 30 MB is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_seconds => 21) ->> 'why' = 'length', 'over 20 seconds is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_fps => 5) ->> 'why' = 'fps', 'a slide show is refused');
  -- Movement: numbers only, of a body's size, in the right shape.
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves('"hello"')) ->> 'why' = 'moves', 'words in the movement are refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves('3001')) ->> 'why' = 'moves', 'a body 6 metres wide is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves('1.5')) ->> 'why' = 'moves', 'part numbers are refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves('1e120000')) ->> 'why' = 'moves', 'a huge number is refused before it is written out');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves('0e-9000')) ->> 'why' = 'moves', 'a nought with 9,000 places is refused before it is written out');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => '{"fps": 30, "frames": [[1, 2]]}') ->> 'why' = 'moves', 'too few frames are refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves() || '{"air": [6, 2]}') ->> 'why' = 'moves', 'landing before taking off is refused');
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => pg_temp.moves() || '{"air": "<b>"}') ->> 'why' = 'moves', 'words for the air are refused');
  -- A good one, to the teen only.
  r := pg_temp.start(array['show_teen']);
  perform pg_temp.is((r ->> 'ok')::boolean, 'the coach starts one');
  perform pg_temp.is(r ->> 'path' = pg_temp.id('b1') || '/' || (r ->> 'id') || '.mp4', 'its file is under the coach''s own id');
  insert into kept values ('show', r ->> 'id');
end;
$$;

-- ---------- not ready yet: nobody watches it, and only the server can say it is ----------

do $$
declare v uuid := (select v from kept where k = 'show')::uuid;
begin
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean, 'not on the card before it is checked');
  perform pg_temp.is(not (public.show_pending(v) ->> 'ok')::boolean, 'only its coach may say it arrived');
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is((public.show_pending(v) ->> 'ok')::boolean, 'its coach may');
  begin perform public.show_ready(v, 1, 1, 60, null); raise exception 'TEST FAILED: a coach marked it ready'; exception when insufficient_privilege then null; end;
  begin perform public.show_refuse(v); raise exception 'TEST FAILED: a coach ran the server''s step'; exception when insufficient_privilege then null; end;
  begin perform public.tidy_shows(); raise exception 'TEST FAILED: a coach ran the clean-up'; exception when insufficient_privilege then null; end;
  begin perform public.show_students(array['show_teen']); raise exception 'TEST FAILED: a helper is open'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.coach_shows; raise exception 'TEST FAILED: the table is open'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.coach_show_people; raise exception 'TEST FAILED: who sees it is open'; exception when insufficient_privilege then null; end;
  begin insert into public.coach_show_people (show_id, student) values (v, pg_temp.id('d1')); raise exception 'TEST FAILED: a row went in from outside'; exception when insufficient_privilege then null; end;
  perform pg_temp.as_job();
  perform pg_temp.is((public.show_ready(v, 2900000, 6.02, 60, 'AAAA') ->> 'ok')::boolean, 'the server says it is ready');
  perform pg_temp.is(not (public.show_ready(v, 2900000, 6.02, 60, 'AAAA') ->> 'ok')::boolean, 'only once');
end;
$$;

-- ---------- who can reach it ----------

do $$
declare
  v uuid := (select v from kept where k = 'show')::uuid;
  p text;
begin
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(jsonb_array_length(public.shows_for_me()) = 1 and public.shows_for_me() -> 0 ->> 'coach' = 'show_coach', 'the ticked student has it');
  perform pg_temp.is(public.shows_for_me('pre-free-skate.waltz-jump') -> 0 ->> 'still' = 'AAAA' and public.shows_for_me('free-skate-1.toe-loop') = '[]', 'on that skill''s card only');
  perform pg_temp.is((public.show_access(v) ->> 'ok')::boolean and jsonb_array_length(public.show_detail(v) -> 'moves' -> 'frames') = 12, 'and can watch it');
  perform pg_temp.is(not (public.show_detail(v) -> 'moves') ? 'extra', 'nothing extra came in with the movement');
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is((public.show_access(v) ->> 'ok')::boolean and public.shows_by_me() -> 'shows' -> 0 -> 'students' = '["show_teen"]', 'so can the coach, who sees who has it');
  foreach p in array array['c2', 'd1', 'e1', 'f1', 'a2', 'b2', 'a1', 'c3', 'e9'] loop
    perform pg_temp.act_as(pg_temp.id(p));
    perform pg_temp.is(public.shows_for_me() = '[]', p || ' has none on any card');
    perform pg_temp.is(not (public.show_access(v) ->> 'ok')::boolean, p || ' gets no link');
    perform pg_temp.is(not (public.show_detail(v) ->> 'ok')::boolean, p || ' gets no movement');
    perform pg_temp.is(not (public.show_delete(v) ->> 'ok')::boolean, p || ' can''t delete it');
    perform pg_temp.is(not (public.show_who(v, '{}') ->> 'ok')::boolean, p || ' can''t change who sees it');
    perform pg_temp.is(not (public.report_show(v) ->> 'ok')::boolean, p || ' can''t report what they can''t see');
    perform pg_temp.is(not (public.show_hide(v) ->> 'ok')::boolean, p || ' has nothing to take off');
    perform pg_temp.is(position('waltz' in public.my_coach_videos()::text) = 0, p || ' has nothing of it in their file');
    if p <> 'e9' then
      begin perform public.owner_show(v); raise exception 'TEST FAILED: % opened it as the owner', p; exception when insufficient_privilege then null; end;
      begin perform public.owner_shows(); raise exception 'TEST FAILED: % read the reports', p; exception when insufficient_privilege then null; end;
      begin perform public.owner_show_done(v, true); raise exception 'TEST FAILED: % ended it as the owner', p; exception when insufficient_privilege then null; end;
      begin perform public.owner_keep_show(v); raise exception 'TEST FAILED: % kept it as the owner', p; exception when insufficient_privilege then null; end;
    end if;
  end loop;
  -- The owner can't open one nobody reported.
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is(not (public.owner_show(v) ->> 'ok')::boolean and public.owner_shows() = '[]' and not (public.owner_show_done(v, true) ->> 'ok')::boolean and not (public.owner_keep_show(v) ->> 'ok')::boolean, 'nor can the owner, until it is reported');
  perform pg_temp.act_as(null);
  begin perform public.show_access(v); raise exception 'TEST FAILED: signed out got a link'; exception when insufficient_privilege then null; end;
  begin perform public.shows_for_me(); raise exception 'TEST FAILED: signed out read a card'; exception when insufficient_privilege then null; end;
  perform pg_temp.act_as(pg_temp.id('c1'), 'aal1');
  begin perform public.show_access(v); raise exception 'TEST FAILED: a sign-in without the code got a link'; exception when insufficient_privilege then null; end;
end;
$$;

-- ---------- changing who sees it, taking it off, unlinking, blocking, the switch ----------

do $$
declare v uuid := (select v from kept where k = 'show')::uuid;
begin
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is(public.show_who(v, array['show_other', 'show_mate']) ->> 'why' = 'student', 'only students');
  perform pg_temp.is((public.show_who(v, array['show_other']) ->> 'ok')::boolean, 'the coach changes who sees it');
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean, 'unticked, it is gone at once');
  perform pg_temp.act_as(pg_temp.id('c2'));
  perform pg_temp.is((public.show_access(v) ->> 'ok')::boolean, 'and the other student has it');
  perform pg_temp.is((public.show_hide(v) ->> 'ok')::boolean, 'a student can take it off');
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean, 'a student takes it off their card');
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is(public.shows_by_me() -> 'shows' -> 0 -> 'students' = '["show_other"]', 'the coach isn''t told');
  perform pg_temp.is((public.show_who(v, '{}') ->> 'ok')::boolean and (public.show_who(v, array['show_teen', 'show_other']) ->> 'ok')::boolean, 'ticked again');
  perform pg_temp.act_as(pg_temp.id('c2'));
  perform pg_temp.is(public.shows_for_me() = '[]', 'it doesn''t come back to a card it was taken off');
  -- The switch.
  reset role;
  update public.kill_switches set enabled = false where name = 'coach_shows';
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean and not (public.show_detail(v) ->> 'ok')::boolean, 'switched off, nobody sees any');
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is(pg_temp.start(array['show_teen']) ->> 'why' = 'off' and not (public.shows_by_me() ->> 'on')::boolean, 'and none can be sent');
  reset role;
  update public.kill_switches set enabled = true where name = 'coach_shows';
  -- A paused club, then a paused coach.
  update public.clubs set status = 'paused' where name = 'Showtown FSC';
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean, 'a paused club''s coach shows nothing');
  reset role;
  update public.clubs set status = 'approved' where name = 'Showtown FSC';
  update public.profiles set closed_at = now() where username = 'show_coach';
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean, 'a paused coach shows nothing');
  reset role;
  update public.profiles set closed_at = null where username = 'show_coach';
  -- Unlinked: gone for that student, and linked again it doesn't come back by itself.
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(jsonb_array_length(public.shows_for_me()) = 1, 'still there before the unlink');
  reset role;
  delete from public.coach_links where coach = pg_temp.id('b1') and student = pg_temp.id('c1');
  perform pg_temp.is(not exists (select 1 from public.coach_show_people where student = pg_temp.id('c1') and chosen) and exists (select 1 from public.coach_show_people where student = pg_temp.id('c2') and chosen), 'the unlink takes that student off, and only them');
  insert into public.coach_links (coach, student, club_id) select pg_temp.id('b1'), pg_temp.id('c1'), k.id from public.clubs k where k.name = 'Showtown FSC';
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]', 'linked again, the coach has to choose them again');
  -- Taken off, then unlinked and linked again: a tick doesn't bring it back.
  perform public.show_hide(v);
  reset role;
  delete from public.coach_links where coach = pg_temp.id('b1') and student = pg_temp.id('c1');
  insert into public.coach_links (coach, student, club_id) select pg_temp.id('b1'), pg_temp.id('c1'), k.id from public.clubs k where k.name = 'Showtown FSC';
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform public.show_who(v, array['show_teen']);
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.shows_for_me() = '[]', 'nor after they unlinked and linked again');
  reset role;
  update public.coach_show_people set hidden = false where show_id = v;
  -- A block does the same.
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform public.show_who(v, array['show_teen']);
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(jsonb_array_length(public.shows_for_me()) = 1, 'chosen again');
  insert into kept values ('blocked', public.block_user('show_coach')::text);
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(v) ->> 'ok')::boolean, 'a block takes it away');
  reset role;
  delete from public.blocks where user_id = pg_temp.id('c1');
  insert into public.coach_links (coach, student, club_id) select pg_temp.id('b1'), pg_temp.id('c1'), k.id from public.clubs k where k.name = 'Showtown FSC' on conflict do nothing;
end;
$$;

-- ---------- how one ends ----------

do $$
declare
  v uuid := (select v from kept where k = 'show')::uuid;
  w uuid;
  r jsonb;
begin
  -- Not reported: deleted, and its file is on the list at once.
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is((public.show_delete(v) ->> 'ok')::boolean, 'the coach deletes it');
  reset role;
  perform pg_temp.is(exists (select 1 from public.coach_clip_trash t where t.path = pg_temp.id('b1') || '/' || v || '.mp4') and not exists (select 1 from public.coach_shows_held) and not exists (select 1 from public.coach_show_people p where p.show_id = v), 'its file is on the list to delete');
  -- Reported: off that student's card, the coach isn't told, and deleting it only takes it away from everyone but the owner.
  perform pg_temp.act_as(pg_temp.id('b1'));
  r := pg_temp.start(array['show_teen', 'show_other'], p_moves => null);
  w := (r ->> 'id')::uuid;
  perform pg_temp.as_job();
  perform public.show_ready(w, 100, 3, 30, 'BBBB');
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.show_detail(w) = '{"ok": true, "moves": null}', 'one with no movement still opens');
  perform pg_temp.is((public.report_show(w) ->> 'ok')::boolean, 'a student can report it');
  perform pg_temp.is(public.shows_for_me() = '[]', 'a student reports it, and it''s off their card');
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform pg_temp.is(public.shows_by_me() -> 'shows' -> 0 -> 'students' = '["show_other", "show_teen"]' and position('report' in public.shows_by_me()::text) = 0, 'the coach isn''t told');
  perform pg_temp.is((public.show_delete(w) ->> 'ok')::boolean, 'a reported one can be deleted');
  perform pg_temp.is(public.shows_by_me() -> 'shows' = '[]', 'the coach deletes it');
  perform pg_temp.act_as(pg_temp.id('c2'));
  perform pg_temp.is(public.shows_for_me() = '[]' and not (public.show_access(w) ->> 'ok')::boolean, 'nobody watches it now');
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is(public.owner_shows() -> 0 ->> 'id' = w::text and (public.owner_shows() -> 0 ->> 'gone')::boolean and not public.owner_shows() -> 0 ? 'uid', 'the owner still finds it');
  perform pg_temp.is(public.owner_show(w) ->> 'path' = pg_temp.id('b1') || '/' || w || '.mp4' and public.owner_show(w) ->> 'still' = 'BBBB', 'and can open it, with the still the student saw');
  perform pg_temp.is(not (public.owner_shows() -> 0) ?| array['uid', 'email', 'still', 'bytes'], 'the list itself has neither');
  reset role;
  perform pg_temp.is(exists (select 1 from public.owner_actions where action = 'opened a reported video of' and username = 'show_coach'), 'opening it is written down');
  perform pg_temp.is(exists (select 1 from public.account_reports a where a.reported = pg_temp.id('b1') and a.reporter = pg_temp.id('c1') and a.note like '%waltz-jump'), 'the report is with the others');
  perform pg_temp.is(not exists (select 1 from public.coach_clip_trash t where t.path like '%' || w || '%'), 'its file isn''t deleted yet');
  update public.coach_shows_held set until = now() - interval '1 minute' where id = w;
  perform pg_temp.as_job();
  perform public.tidy_shows();
  reset role;
  perform pg_temp.is(not exists (select 1 from public.coach_shows_held) and exists (select 1 from public.coach_clip_trash t where t.path like '%' || w || '%'), 'after its 30 days it goes');
end;
$$;
do $$
declare
  v uuid;
  n integer;
begin
  -- Nothing wrong with it: the report ends and the others keep it. Kept for the law: an account deleted doesn't lose it.
  perform pg_temp.act_as(pg_temp.id('b1'));
  v := (pg_temp.start(array['show_teen', 'show_other']) ->> 'id')::uuid;
  perform pg_temp.as_job();
  perform public.show_ready(v, 100, 3, 30, null);
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform public.report_show(v);
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is((public.owner_show_done(v, false) ->> 'ok')::boolean, 'looked at');
  perform pg_temp.is(public.owner_shows() = '[]', 'nothing wrong with it');
  perform pg_temp.act_as(pg_temp.id('c2'));
  perform pg_temp.is((public.show_access(v) ->> 'ok')::boolean, 'the other student keeps it');
  perform public.report_show(v);
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is((public.show_access(v) ->> 'ok')::boolean = false, 'the first reporter still doesn''t have it back');
  perform pg_temp.act_as(pg_temp.id('b1'));
  perform public.show_who(v, array['show_teen', 'show_other']);
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is((public.owner_keep_show(v) ->> 'ok')::boolean, 'kept');
  reset role;
  perform pg_temp.is(not exists (select 1 from public.coach_shows) and not exists (select 1 from public.coach_clip_trash t where t.path like '%' || v || '%'), 'kept for the law, nobody else has it any more, and its file stays');
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is((public.owner_shows() -> 0 ->> 'kept')::boolean, 'the owner keeps a locked copy');
  reset role;
  delete from auth.users where id = pg_temp.id('b1');
  perform pg_temp.is(not exists (select 1 from public.coach_shows) and exists (select 1 from public.coach_shows_held h where h.id = v and h.kept and h.until > now() + interval '300 days'), 'the coach''s account goes, the kept one doesn''t');
  perform pg_temp.as_job();
  perform public.tidy_shows();
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is((public.owner_show_done(v, true) ->> 'ok')::boolean, 'done');
  perform pg_temp.is((public.owner_show(v) ->> 'ok')::boolean, 'marking it done doesn''t end its year');
  reset role;
  perform pg_temp.is(not exists (select 1 from public.coach_clip_trash t where t.path like '%' || v || '%'), 'its file is safe');
  delete from public.coach_shows_held;
end;
$$;

-- ---------- reporting after protecting yourself, and a reporter who leaves ----------

do $$
declare
  v uuid;
  p text;
begin
  perform pg_temp.act_as(pg_temp.id('a2'));
  v := (pg_temp.start(array['show_teen'], p_moves => null) ->> 'id')::uuid;
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(not (public.report_show(v) ->> 'ok')::boolean, 'one that never arrived can''t be reported');
  perform pg_temp.as_job();
  perform public.show_ready(v, 100, 3, 30, null);
  foreach p in array array['hide', 'unlink', 'block'] loop
    perform pg_temp.act_as(pg_temp.id('c1'));
    if p = 'hide' then perform public.show_hide(v); end if;
    if p = 'block' then perform public.block_user('show_second'); end if;
    reset role;
    if p = 'unlink' then delete from public.coach_links where coach = pg_temp.id('a2') and student = pg_temp.id('c1'); end if;
    delete from public.coach_show_reports;
    perform pg_temp.act_as(pg_temp.id('c1'));
    perform pg_temp.is(not (public.show_access(v) ->> 'ok')::boolean, 'gone after: ' || p);
    perform pg_temp.is((public.report_show(v) ->> 'ok')::boolean, 'can still be reported after: ' || p);
  end loop;
  -- The reporter's account goes, the report and the video held for it don't.
  reset role;
  update public.coach_show_reports set reporter = null;
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform public.show_delete(v);
  perform pg_temp.act_as(pg_temp.id('e9'));
  perform pg_temp.is(public.owner_shows() -> 0 ->> 'id' = v::text, 'a report counts after its reporter''s account is gone');
  -- Deleted by the owner while its upload link may still work: its path stays on the list to delete until it can't.
  perform public.owner_show_done(v, true);
  reset role;
  perform pg_temp.is((select t.keep_until > now() + interval '2 hours' from public.coach_clip_trash t where t.path like '%' || v || '%'), 'a file sent again with an old link is deleted too');
  perform pg_temp.is((select confdeltype = 'n' from pg_catalog.pg_constraint where conrelid = 'public.coach_show_reports'::regclass and conname = 'coach_show_reports_reporter_fkey'), 'a report outlives its reporter''s account');
  delete from public.blocks where user_id = pg_temp.id('c1');
  delete from public.coach_show_links;
  insert into public.coach_links (coach, student, club_id) select pg_temp.id('a2'), pg_temp.id('c1'), k.id from public.clubs k where k.name = 'Showtown FSC' on conflict do nothing;
end;
$$;

-- ---------- limits ----------

do $$
declare
  n integer;
  r jsonb;
begin
  reset role;
  delete from public.safety_tries;
  perform pg_temp.act_as(pg_temp.id('a2'));
  for n in 1..10 loop
    perform pg_temp.act_as(pg_temp.id('a2'));
    r := pg_temp.start(array['show_teen'], p_moves => null);
    perform pg_temp.is((r ->> 'ok')::boolean, 'send ' || n || ' of the day');
    perform pg_temp.as_job();
    if n < 10 then perform public.show_ready((r ->> 'id')::uuid, 100, 3, 30, null); end if;
  end loop;
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => null) ->> 'why' = 'showtoday', 'the 11th of a day is refused');
  -- One that never arrived gives its try back, but not for ever.
  perform pg_temp.as_job();
  perform public.show_refuse((r ->> 'id')::uuid);
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is((pg_temp.start(array['show_teen'], p_moves => null) ->> 'ok')::boolean, 'a send that failed gives its place back');
  reset role;
  delete from public.safety_tries;
  update public.coach_shows set status = 'ready' where coach = pg_temp.id('a2');
  -- Six that didn't finish, and the seventh waits: each link could still bring a file.
  delete from public.coach_show_links;
  perform pg_temp.act_as(pg_temp.id('a2'));
  for n in 1..6 loop perform pg_temp.is((pg_temp.start(array['show_teen'], p_moves => null) ->> 'ok')::boolean, 'unfinished send ' || n); end loop;
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => null) ->> 'why' = 'waiting', 'the 7th unfinished send waits');
  reset role;
  delete from public.coach_shows where coach = pg_temp.id('a2') and status = 'uploading';
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => null) ->> 'why' = 'waiting', 'deleting them doesn''t end their links');
  reset role;
  insert into public.coach_shows (coach, skill, bytes, seconds, fps) select pg_temp.id('a2'), 'pre-free-skate.waltz-jump', 100, 3, 30 from generate_series(1, 10);
  reset role;
  delete from public.safety_tries;
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => null) ->> 'why' = 'keptshows', 'the 21st kept is refused');
  -- An unfinished send ends after 3 hours.
  reset role;
  update public.coach_shows set at = now() - interval '4 hours' where status = 'uploading';
  perform pg_temp.as_job();
  perform public.tidy_shows();
  reset role;
  perform pg_temp.is((select count(*) from public.coach_shows) = 10, 'unfinished sends are cleared');
  perform pg_temp.is((select count(*) from public.coach_show_links) = 6, 'a link that may still work is remembered');
  update public.coach_show_links set at = now() - interval '4 hours';
  perform pg_temp.as_job();
  perform public.tidy_shows();
  reset role;
  perform pg_temp.is(not exists (select 1 from public.coach_show_links), 'and forgotten once it can''t');
  -- One coach: 200 MB, with the ones held for the owner.
  delete from public.coach_shows where id in (select id from public.coach_shows order by id limit 4);
  update public.coach_shows set bytes = 31457280;
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_bytes => 30000000, p_moves => null) ->> 'why' = 'fullmine', 'one coach can''t take the whole store');
  -- A size that was only claimed is looked at again when the file is there.
  r := pg_temp.start(array['show_teen'], p_bytes => 1, p_moves => null);
  perform pg_temp.is((r ->> 'ok')::boolean, 'a small claim starts');
  perform pg_temp.as_job();
  perform pg_temp.is(public.show_ready((r ->> 'id')::uuid, 31457280, 3, 30, null) ->> 'why' = 'fullmine', 'and is refused when the file is big');
  reset role;
  perform pg_temp.is(exists (select 1 from public.coach_clip_trash t where t.path like '%' || (r ->> 'id') || '%') and (select count(*) from public.coach_shows) = 6, 'its file is deleted');
  insert into public.coach_shows_held (id, path, until, item) select gen_random_uuid(), 'x', now() + interval '1 day', jsonb_build_object('uid', pg_temp.id('a2'), 'bytes', 20000000, 'at', now());
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_bytes => 1000000, p_moves => null) ->> 'why' = 'fullmine', 'a held one counts');
  -- The whole store: 600 MB between everyone.
  reset role;
  delete from public.coach_shows_held;
  insert into public.coach_shows (coach, skill, status, bytes, seconds, fps) select pg_temp.id('f1'), 'pre-free-skate.waltz-jump', 'ready', 31457280, 6, 60 from generate_series(1, 13);
  perform pg_temp.act_as(pg_temp.id('a2'));
  perform pg_temp.is(pg_temp.start(array['show_teen'], p_moves => null) ->> 'why' = 'full', 'a full store says so');
  reset role;
  delete from public.coach_shows where coach = pg_temp.id('f1');
  delete from public.coach_show_links;
  -- 240 MB of watching a day, and 300 looks at the movement.
  insert into kept select 'one', s.id::text from public.coach_shows s where s.status = 'ready' limit 1;
  insert into public.coach_show_people (show_id, student) select s.id, pg_temp.id('c1') from public.coach_shows s on conflict do nothing;
  perform pg_temp.act_as(pg_temp.id('c1'));
  for n in 1..8 loop r := public.show_access((select v from kept where k = 'one')::uuid); end loop;
  perform pg_temp.is((r ->> 'ok')::boolean and public.show_access((select v from kept where k = 'one')::uuid) ->> 'why' = 'watched', 'the 9th look of a day at the biggest video is refused');
  reset role;
  update public.coach_shows set bytes = 1500000;
  update public.safety_tries set n = 230 where kind = 'showwatch';
  perform pg_temp.act_as(pg_temp.id('c1'));
  for n in 1..5 loop r := public.show_access((select v from kept where k = 'one')::uuid); end loop;
  perform pg_temp.is((r ->> 'ok')::boolean and public.show_access((select v from kept where k = 'one')::uuid) ->> 'why' = 'watched', 'small ones count for less');
  for n in 1..300 loop r := public.show_detail((select v from kept where k = 'one')::uuid); end loop;
  perform pg_temp.is((r ->> 'ok')::boolean and public.show_detail((select v from kept where k = 'one')::uuid) ->> 'why' = 'watched', 'the 301st look at the movement is refused');
  perform pg_temp.is(jsonb_array_length(public.my_coach_videos() -> 'shown_to_you') = 6, 'the student''s own file says what they were shown');
  -- The still pictures come with the first four only.
  reset role;
  update public.coach_shows set still = 'AAAA';
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is((select count(*) from jsonb_array_elements(public.shows_for_me()) x(v) where x.v ->> 'still' is not null) = 4, 'four still pictures at most');
end;
$$;
reset role;
delete from auth.users where email like 'show.%@example.com';
do $$
begin
  perform pg_temp.is(not exists (select 1 from public.coach_shows) and not exists (select 1 from public.coach_show_people), 'accounts deleted take theirs with them');
end;
$$;
delete from public.clubs where name in ('Showtown FSC', 'Fartown FSC');
\echo 'coach_shows: ok'
