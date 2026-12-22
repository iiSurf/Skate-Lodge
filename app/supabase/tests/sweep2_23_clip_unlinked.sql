-- Sweep 23 (2026-12-17): what the database tells the page about a clip whose coach can't take clips right now (the coach's
-- account paused by the owner, or the coach made a plain skater in the club), and what a second "Send back" does. These
-- are the database's side of findings 23-b and 23-c (the page's side: tests/sweep2-23-coachclip.test.js). Each block says
-- "PREMISE" for what the page has to cope with; nothing here is expected to fail. Made-up emails and names.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
create temp table kept (k text primary key, v text);
grant all on kept to authenticated;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000023a1', 'sw23.admin@example.com'), ('00000000-0000-0000-0000-0000000023b1', 'sw23.coach@example.com'),
  ('00000000-0000-0000-0000-0000000023c1', 'sw23.skater@example.com'), ('00000000-0000-0000-0000-0000000023d1', 'sw23.coach2@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000023a1', 'sw23_admin', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000023b1', 'sw23_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000023c1', 'sw23_skater', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000023d1', 'sw23_coach2', '18+', now() - interval '3 days');
insert into public.clubs (name, status, asked_by) values ('Sweep 23 FSC', 'approved', '00000000-0000-0000-0000-0000000023a1');
insert into public.club_members (club_id, user_id, role) select c.id, m.u::uuid, m.r from public.clubs c, (values
  ('00000000-0000-0000-0000-0000000023a1', 'admin'), ('00000000-0000-0000-0000-0000000023b1', 'coach'),
  ('00000000-0000-0000-0000-0000000023c1', 'skater'), ('00000000-0000-0000-0000-0000000023d1', 'coach')) m(u, r) where c.name = 'Sweep 23 FSC';
insert into public.coach_links (coach, student, club_id) select u::uuid, '00000000-0000-0000-0000-0000000023c1', c.id
  from public.clubs c, (values ('00000000-0000-0000-0000-0000000023b1'), ('00000000-0000-0000-0000-0000000023d1')) x(u) where c.name = 'Sweep 23 FSC';

-- Two skeleton clips, one to each coach.
select pg_temp.act_as('00000000-0000-0000-0000-0000000023c1');
do $$
declare
  f jsonb := '{"jump":"salchow","level":"1","outcome":"landed","jump_ref":"sw23-a"}';
  sk jsonb := jsonb_build_object('w', 1000, 'h', 1000, 'fps', 60, 'from', 0,
    'frames', (select jsonb_agg('[[0.5,0.5,1],[0.5,0.6,1]]'::jsonb) from generate_series(1, 12)));
  r jsonb;
begin
  r := public.clip_start('sw23_coach', 'skeleton', null, null, null, f, sk);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: setup: send to sw23_coach: %', r; end if;
  insert into kept values ('a', r ->> 'id');
  r := public.clip_start('sw23_coach2', 'skeleton', null, null, null, f || '{"jump_ref":"sw23-b"}', sk);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: setup: send to sw23_coach2: %', r; end if;
  insert into kept values ('b', r ->> 'id');
end;
$$;

-- The owner pauses sw23_coach (0012 pause: closed_at), and the admin makes sw23_coach2 a plain skater in the club.
reset role;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000023b1';
update public.club_members set role = 'skater' where user_id = '00000000-0000-0000-0000-0000000023d1';

select pg_temp.act_as('00000000-0000-0000-0000-0000000023c1');
do $$
declare
  l jsonb := public.my_clips();
  c jsonb;
begin
  -- PREMISE 23-b: both clips are still listed for the skater, with linked false, and still kept for 30 days.
  if jsonb_array_length(l -> 'clips') <> 2 then raise exception 'TEST FAILED: my_clips lists % clips, not 2', jsonb_array_length(l -> 'clips'); end if;
  for c in select * from jsonb_array_elements(l -> 'clips') loop
    if (c ->> 'linked')::boolean then raise exception 'TEST FAILED: % listed as linked', c ->> 'coach'; end if;
  end loop;
  -- PREMISE 23-b: opening either one says no (the page shows "This clip has been deleted."), though both still exist.
  if (public.clip_detail((select v from kept where k = 'a')::uuid) ->> 'ok')::boolean
     or (public.clip_detail((select v from kept where k = 'b')::uuid) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: clip_detail opened a clip whose pair does not stand';
  end if;
  -- PREMISE 23-b: the skater may still delete them (clip_delete checks only that the clip is theirs). Only the page is missing.
  if not (public.clip_delete((select v from kept where k = 'a')::uuid) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: the skater could not delete the clip sent to the paused coach';
  end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.coach_clips where id = (select v from kept where k = 'a')::uuid) then
    raise exception 'TEST FAILED: the deleted clip is still kept';
  end if;
  if not exists (select 1 from public.coach_clips where id = (select v from kept where k = 'b')::uuid and deletes_at > now() + interval '29 days') then
    raise exception 'TEST FAILED: the clip to the demoted coach is not kept for its 30 days';
  end if;
end;
$$;

-- PREMISE 23-c: a coach's second "Send back" with the same cue uses up one of the note's two changes, and makes a second cue
-- card for the skater (two "Cue card from" lines under From your coach) and a second line in the club's history.
reset role;
update public.club_members set role = 'coach' where user_id = '00000000-0000-0000-0000-0000000023d1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000023d1');
do $$
declare
  id uuid := (select v from kept where k = 'b')::uuid;
begin
  for i in 1 .. 2 loop
    if not (public.clip_note(id, 5, null, '[]'::jsonb, array['Look up']) ->> 'ok')::boolean then raise exception 'TEST FAILED: note % refused', i; end if;
  end loop;
end;
$$;
reset role;
do $$
begin
  if (select notes_sent from public.coach_clips where id = (select v from kept where k = 'b')::uuid) <> 2 then
    raise exception 'TEST FAILED: notes_sent is not 2';
  end if;
  if (select count(*) from public.cue_cards where student = '00000000-0000-0000-0000-0000000023c1' and coach = '00000000-0000-0000-0000-0000000023d1') <> 2 then
    raise exception 'TEST FAILED: not two cue cards';
  end if;
end;
$$;
\echo sweep2_23_clip_unlinked: done
