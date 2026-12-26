-- Tries to break "send a jump to your coach" (0044) in a real Postgres (CI runs it after the other checks): only the clip's
-- skater and that coach ever reach it (a stranger, a clubmate, a friend, a coach from another club and a second coach of
-- the same skater are each refused), the limits hold, a reply goes only from the skater to that coach, and every way a
-- clip ends puts its file on the list to delete. Made-up emails and names.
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
create temp table kept (k text primary key, v text);
grant all on kept to authenticated, anon, service_role;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000044a1', 'clip.admin@example.com'), ('00000000-0000-0000-0000-0000000044b1', 'clip.coach@example.com'),
  ('00000000-0000-0000-0000-0000000044c1', 'clip.skater@example.com'), ('00000000-0000-0000-0000-0000000044d1', 'clip.clubmate@example.com'),
  ('00000000-0000-0000-0000-0000000044e1', 'clip.stranger@example.com'), ('00000000-0000-0000-0000-0000000044f1', 'clip.othercoach@example.com'),
  ('00000000-0000-0000-0000-0000000044a2', 'clip.secondcoach@example.com'), ('00000000-0000-0000-0000-0000000044b2', 'clip.friend@example.com'),
  ('00000000-0000-0000-0000-0000000044c2', 'clip.teencoach@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000044a1', 'clip_admin', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044b1', 'rowan_edges', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044c1', 'glidepenguin', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044d1', 'mate_skater', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044e1', 'clip_stranger', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044f1', 'other_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044a2', 'second_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044b2', 'fran_friend', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000044c2', 'teen_coach', '13-17', now() - interval '3 days');
-- Two clubs. rowan_edges and second_coach coach glidepenguin in Maplewood; other_coach coaches in another club.
insert into public.clubs (name, status, asked_by) values ('Maplewood FSC', 'approved', '00000000-0000-0000-0000-0000000044a1'),
  ('Elsewhere FSC', 'approved', '00000000-0000-0000-0000-0000000044f1');
insert into kept values ('club', (select id::text from public.clubs where name = 'Maplewood FSC'));
insert into public.club_members (club_id, user_id, role) select c.id, m.u::uuid, m.r from public.clubs c, (values
  ('00000000-0000-0000-0000-0000000044a1', 'admin'), ('00000000-0000-0000-0000-0000000044b1', 'coach'),
  ('00000000-0000-0000-0000-0000000044c1', 'skater'), ('00000000-0000-0000-0000-0000000044d1', 'skater'),
  ('00000000-0000-0000-0000-0000000044a2', 'coach'), ('00000000-0000-0000-0000-0000000044c2', 'coach')) m(u, r) where c.name = 'Maplewood FSC';
-- A club admin made a skater of 13 to 17 a coach, and linked them: a clip, a note or a reply is never between two skaters.
insert into public.coach_links (coach, student, club_id) select '00000000-0000-0000-0000-0000000044c2', '00000000-0000-0000-0000-0000000044c1', c.id
  from public.clubs c where c.name = 'Maplewood FSC';
do $$
begin
  if not public.linked_coach('00000000-0000-0000-0000-0000000044c2', '00000000-0000-0000-0000-0000000044c1') then raise exception 'TEST FAILED: setup: the teen coach link'; end if;
end;
$$;
insert into public.club_members (club_id, user_id, role) select c.id, '00000000-0000-0000-0000-0000000044f1', 'coach' from public.clubs c where c.name = 'Elsewhere FSC';
insert into public.coach_links (coach, student, club_id) select u::uuid, '00000000-0000-0000-0000-0000000044c1', c.id
  from public.clubs c, (values ('00000000-0000-0000-0000-0000000044b1'), ('00000000-0000-0000-0000-0000000044a2')) x(u) where c.name = 'Maplewood FSC';
-- The clubmate is coached by rowan_edges too (a coach's other student must not see this skater's clips).
insert into public.coach_links (coach, student, club_id) select '00000000-0000-0000-0000-0000000044b1', '00000000-0000-0000-0000-0000000044d1', c.id
  from public.clubs c where c.name = 'Maplewood FSC';
insert into public.coach_shares (student, coach) values ('00000000-0000-0000-0000-0000000044c1', '00000000-0000-0000-0000-0000000044b1'),
  ('00000000-0000-0000-0000-0000000044c1', '00000000-0000-0000-0000-0000000044a2'), ('00000000-0000-0000-0000-0000000044d1', '00000000-0000-0000-0000-0000000044b1');
insert into public.friends (a, b) values (least('00000000-0000-0000-0000-0000000044c1'::uuid, '00000000-0000-0000-0000-0000000044b2'::uuid),
  greatest('00000000-0000-0000-0000-0000000044c1'::uuid, '00000000-0000-0000-0000-0000000044b2'::uuid));

-- ---------- nobody reads the tables, and only the server's key runs its functions ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
begin
  begin
    perform 1 from public.coach_clips;
    raise exception 'TEST FAILED: a skater read coach_clips';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.coach_clip_replies;
    raise exception 'TEST FAILED: a skater read coach_clip_replies';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.coach_clip_trash;
    raise exception 'TEST FAILED: a skater read the list of files to delete';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.clip_ready('00000000-0000-0000-0000-000000000000', 10, 2, 60);
    raise exception 'TEST FAILED: a skater marked a clip ready';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.clip_trash_due();
    raise exception 'TEST FAILED: a skater read the paths to delete';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.clip_start(text, text, integer, numeric, numeric, jsonb, jsonb)', 'execute')
     or has_function_privilege('anon', 'public.clip_access(uuid)', 'execute')
     or has_function_privilege('anon', 'public.clip_pending(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.clip_refuse(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.clip_trash_done(text[])', 'execute')
     or not has_function_privilege('service_role', 'public.clip_ready(uuid, integer, numeric, numeric)', 'execute') then
    raise exception 'TEST FAILED: the wrong people may run the clip functions';
  end if;
  if exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'storage') then
    raise exception 'TEST FAILED: a storage policy exists';
  end if;
  if not exists (select 1 from storage.buckets b where b.id = 'coach-clips' and not b.public and b.file_size_limit = 52428800
      and b.allowed_mime_types = array['video/mp4', 'video/quicktime']) then
    raise exception 'TEST FAILED: the bucket is not private with its limits';
  end if;
end;
$$;

-- ---------- sending: only to a linked coach, with two-step sign-in, within the limits ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1', 'aal1');
do $$
begin
  perform public.clip_start('rowan_edges', 'video', 1000, 4, 60, '{"jump":"waltz","level":"1"}', null);
  raise exception 'TEST FAILED: a send without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
declare
  f jsonb := '{"jump":"waltz","level":"1","outcome":"landed","turns_low":"0.4","turns_high":"0.6","clear":true,"rough":false,"body_pct":"96","jump_ref":"j-1"}';
  r jsonb;
  -- A skeleton with a body in 12 frames, and a field that isn't one of the skeleton's.
  sk jsonb := jsonb_build_object('w', 1080, 'h', 1920, 'fps', 60, 'from', 0, 'secret', 'meet me after',
    'frames', (select jsonb_agg('[[0.5,0.5,1],[0.5,0.62,0.9]]'::jsonb) from generate_series(1, 12)));
begin
  if jsonb_array_length(public.clip_coaches()) <> 2 then raise exception 'TEST FAILED: the linked coaches weren''t both offered'; end if;
  if public.clip_coaches()::text ~ 'other_coach|clip_stranger|mate_skater|teen_coach' then raise exception 'TEST FAILED: someone not linked was offered'; end if;
  foreach r in array array[
    public.clip_start('other_coach', 'video', 1000, 4, 60, f, null), public.clip_start('clip_stranger', 'video', 1000, 4, 60, f, null),
    public.clip_start('mate_skater', 'video', 1000, 4, 60, f, null), public.clip_start('fran_friend', 'video', 1000, 4, 60, f, null),
    public.clip_start('glidepenguin', 'video', 1000, 4, 60, f, null), public.clip_start('teen_coach', 'video', 1000, 4, 60, f, null),
    public.clip_start('teen_coach', 'skeleton', null, null, null, f, sk),
    public.clip_start('second_coach', 'skeleton', null, null, null, f, '{"w":1080,"h":1920,"fps":60,"from":0,"frames":[null]}'),
    public.clip_start('second_coach', 'skeleton', null, null, null, f, '{"frames":[]}'),
    public.clip_start('second_coach', 'skeleton', null, null, null, f, '{"frames":[[["hello", 0.5]]]}'), public.clip_start('rowan_edges', 'video', 52428801, 4, 60, f, null),
    public.clip_start('rowan_edges', 'video', 1000, 21, 60, f, null), public.clip_start('rowan_edges', 'video', 1000, 4, 30, f, null),
    public.clip_start('rowan_edges', 'audio', 1000, 4, 60, f, null), public.clip_start('rowan_edges', 'skeleton', null, null, null, f, null),
    public.clip_start('rowan_edges', 'video', 1000, 4, 60, '{"jump":"<b>","level":"1"}', null)] loop
    if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a send that breaks a rule went through: %', r; end if;
  end loop;
  r := public.clip_start('rowan_edges', 'video', 4000000, 4.2, 59.94, f, '{"w":1080,"h":1920,"fps":60,"from":0,"frames":[[[0.5,0.5,1]]]}');
  if not (r ->> 'ok')::boolean or r ->> 'path' !~ '^00000000-0000-0000-0000-0000000044c1/[0-9a-f-]{36}\.mp4$' then raise exception 'TEST FAILED: a good send: %', r; end if;
  insert into kept values ('clip', r ->> 'id');
  r := public.clip_start('second_coach', 'skeleton', null, null, null, f, sk);
  if not (r ->> 'ok')::boolean or r ->> 'path' is not null then raise exception 'TEST FAILED: a skeleton-only send: %', r; end if;
  insert into kept values ('skel', r ->> 'id');
end;
$$;
reset role;
do $$
begin
  if (select points::text from public.coach_clips where id = (select v::uuid from kept where k = 'skel')) ~ 'secret|meet me' then
    raise exception 'TEST FAILED: something besides the skeleton was kept with it';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');

-- Waiting for its upload, the coach can't reach it.
select pg_temp.act_as('00000000-0000-0000-0000-0000000044b1');
do $$
begin
  if jsonb_array_length(public.clips_for_coach()) <> 0 then raise exception 'TEST FAILED: the coach saw a clip still uploading'; end if;
  if (public.clip_access((select v::uuid from kept where k = 'clip')) ->> 'ok')::boolean then raise exception 'TEST FAILED: a watch path before the check'; end if;
end;
$$;

-- The server's check: what it read from the file. Too long a clip is refused and goes; a good one is ready.
-- Only its own skater may ask the server to check a waiting send.
select pg_temp.act_as('00000000-0000-0000-0000-0000000044e1');
do $$
begin
  if (public.clip_pending((select v::uuid from kept where k = 'clip')) ->> 'ok')::boolean then raise exception 'TEST FAILED: a stranger reached a waiting send'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
begin
  if not (public.clip_pending((select v::uuid from kept where k = 'clip')) ->> 'ok')::boolean then raise exception 'TEST FAILED: the skater''s waiting send'; end if;
end;
$$;
select pg_temp.as_job();
do $$
declare id uuid := (select v::uuid from kept where k = 'clip');
begin
  if not (public.clip_ready(id, 4000000, 4.2, 59.94) ->> 'ok')::boolean then raise exception 'TEST FAILED: the server couldn''t mark it ready'; end if;
  if (public.clip_ready(id, 4000000, 4.2, 59.94) ->> 'ok')::boolean then raise exception 'TEST FAILED: marked ready twice'; end if;
end;
$$;

-- ---------- watching: the skater and that coach, nobody else ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000044b1');
do $$
declare id uuid := (select v::uuid from kept where k = 'clip'); r jsonb;
begin
  r := public.clip_access(id);
  if not (r ->> 'ok')::boolean or r ->> 'path' <> '00000000-0000-0000-0000-0000000044c1/' || id || '.mp4' then raise exception 'TEST FAILED: the coach couldn''t watch: %', r; end if;
  if jsonb_array_length(public.clips_for_coach()) <> 1 then raise exception 'TEST FAILED: the coach''s list'; end if;
  r := public.clip_detail(id);
  if not (r ->> 'ok')::boolean or r -> 'clip' ->> 'student' <> 'glidepenguin' or r -> 'clip' -> 'points' is null then raise exception 'TEST FAILED: the coach''s view: %', r; end if;
  if r::text ~ 'j-1' then raise exception 'TEST FAILED: the coach saw the skater''s own jump id'; end if;
  if (public.clip_access((select v::uuid from kept where k = 'skel')) ->> 'ok')::boolean then raise exception 'TEST FAILED: the coach reached a clip sent to another coach'; end if;
  if (public.clip_detail((select v::uuid from kept where k = 'skel')) ->> 'ok')::boolean then raise exception 'TEST FAILED: the coach read a clip sent to another coach'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
begin
  if not (public.clip_access((select v::uuid from kept where k = 'clip')) ->> 'ok')::boolean then raise exception 'TEST FAILED: the skater couldn''t watch their own clip'; end if;
  if jsonb_array_length(public.my_clips() -> 'clips') <> 2 then raise exception 'TEST FAILED: the skater''s list'; end if;
end;
$$;
-- A stranger, a clubmate (coached by the same coach), a friend, a coach from another club, and a second coach of the same
-- skater: each refused, for watching and for the details.
do $$
declare
  who uuid;
  id uuid := (select v::uuid from kept where k = 'clip');
begin
  foreach who in array array['00000000-0000-0000-0000-0000000044e1', '00000000-0000-0000-0000-0000000044d1', '00000000-0000-0000-0000-0000000044b2',
      '00000000-0000-0000-0000-0000000044f1', '00000000-0000-0000-0000-0000000044a2', '00000000-0000-0000-0000-0000000044a1']::uuid[] loop
    perform pg_temp.act_as(who);
    if (public.clip_access(id) ->> 'ok')::boolean or (public.clip_detail(id) ->> 'ok')::boolean then
      raise exception 'TEST FAILED: % reached the clip', who;
    end if;
    if public.clips_for_coach()::text ~ id::text or public.my_clips()::text ~ id::text then raise exception 'TEST FAILED: % listed the clip', who; end if;
    if (public.clip_delete(id) ->> 'ok')::boolean then raise exception 'TEST FAILED: % deleted the clip', who; end if;
    if (public.clip_reply(id, 'hello') ->> 'ok')::boolean then raise exception 'TEST FAILED: % replied on the clip', who; end if;
    if (public.clip_note(id, 3, null, '[]', array['Look up']) ->> 'ok')::boolean then raise exception 'TEST FAILED: % wrote a note on the clip', who; end if;
  end loop;
end;
$$;
select pg_temp.act_as(null);
do $$
begin
  perform public.clip_access((select v::uuid from kept where k = 'clip'));
  raise exception 'TEST FAILED: a visitor asked for a clip';
exception when insufficient_privilege then null;
end;
$$;

-- ---------- the coach's note: a drawing and up to 3 cues, the cue-card rules ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000044b1');
do $$
declare id uuid := (select v::uuid from kept where k = 'clip'); r jsonb;
begin
  foreach r in array array[
    public.clip_note(id, 3, null, '[{"pen":"red","pts":[[0.1,0.1],[0.2,0.2]]}]', '{}'),
    public.clip_note(id, 3, null, '[{"pen":"blue","pts":[[0.1,0.1],[1.5,0.2]]}]', '{}'),
    public.clip_note(id, 3, null, '[{"pen":"blue","pts":[[0.1,0.1]]}]', '{}'),
    public.clip_note(id, 3, null, '[]', '{}'),
    public.clip_note(id, 3, null, '[]', array['a', 'b', 'c', 'd']),
    public.clip_note(id, 3, null, '[]', array[repeat('x', 81)]),
    public.clip_note(id, 3, null, '[]', array['porn']),
    public.clip_note(id, 3, '"not a pose"', '[]', array['Look up'])] loop
    if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a note that breaks a rule went through: %', r; end if;
  end loop;
  r := public.clip_note(id, 35, '[[0.5,0.4,1],[0.52,0.6,0.9]]', '[{"pen":"blue","pts":[[0.1,0.1],[0.2,0.25],[0.3,0.3]]},{"pen":"gold","pts":[[0.5,0.5],[0.6,0.6]]}]',
    array['Knees bent on landing', 'Look up', 'Stay over your left hip at takeoff']);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a good note: %', r; end if;
  -- Sending again replaces it.
  r := public.clip_note(id, 35, null, '[{"pen":"coral","pts":[[0.1,0.1],[0.2,0.25]]}]', array['Knees bent on landing', 'Look up', 'Stay over your left hip at takeoff']);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a second note: %', r; end if;
  r := public.clip_note(id, 35, null, '[{"pen":"coral","pts":[[0.1,0.1],[0.2,0.25]]}]', array['Knees bent on landing', 'Look up', 'Stay over your left hip at takeoff']);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a third note (the second change): %', r; end if;
  if (public.clip_note(id, 35, null, '[]', array['Look up']) ->> 'ok')::boolean then raise exception 'TEST FAILED: a fourth note on one clip'; end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.coach_clip_notes where clip_id = (select v::uuid from kept where k = 'clip')) <> 1 then raise exception 'TEST FAILED: two notes on one clip'; end if;
  if not exists (select 1 from public.cue_cards where student = '00000000-0000-0000-0000-0000000044c1' and cues[2] = 'Look up') then raise exception 'TEST FAILED: the cues didn''t become a cue card'; end if;
  if not exists (select 1 from public.club_history where action like 'answered a jump clip from glidepenguin%') then raise exception 'TEST FAILED: not in the club''s history'; end if;
end;
$$;

-- ---------- the skater's answer: Got it, the plan, or a typed reply to that coach only ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
declare id uuid := (select v::uuid from kept where k = 'clip'); c jsonb; r jsonb; n integer;
begin
  c := public.clip_detail(id) -> 'clip';
  if c -> 'note' ->> 'id' is null or jsonb_array_length(c -> 'note' -> 'drawing') <> 1 or c ->> 'jump_ref' <> 'j-1' then raise exception 'TEST FAILED: the skater''s note: %', c; end if;
  if not (public.clip_answer((c -> 'note' ->> 'id')::bigint, 'plan') ->> 'ok')::boolean then raise exception 'TEST FAILED: Add to tonight''s plan'; end if;
  if (public.clip_answer((c -> 'note' ->> 'id')::bigint, 'anything') ->> 'ok')::boolean then raise exception 'TEST FAILED: a made-up answer'; end if;
  -- No note on the skeleton-only send yet: nothing to reply to.
  if (public.clip_reply((select v::uuid from kept where k = 'skel'), 'hello') ->> 'ok')::boolean then raise exception 'TEST FAILED: a reply before any note'; end if;
  foreach r in array array[public.clip_reply(id, ''), public.clip_reply(id, repeat('a', 281)), public.clip_reply(id, 'you porn'),
      public.clip_reply((select v::uuid from kept where k = 'skel'), repeat('a', 2000))] loop
    if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a reply that breaks a rule went through: %', r; end if;
  end loop;
  if not (public.clip_reply(id, E'Thanks! I''ll try\u0007 the knees tonight.') ->> 'ok')::boolean then raise exception 'TEST FAILED: a good reply'; end if;
  for n in 2..5 loop
    if not (public.clip_reply(id, 'Reply ' || n) ->> 'ok')::boolean then raise exception 'TEST FAILED: reply %', n; end if;
  end loop;
  -- Sent again because its answer got lost: the same reply, not a sixth (0089).
  if not (public.clip_reply(id, 'Reply 5') ->> 'ok')::boolean then raise exception 'TEST FAILED: the last reply sent again'; end if;
  if (public.clip_reply(id, 'Reply 6') ->> 'ok')::boolean then raise exception 'TEST FAILED: a sixth reply on one clip'; end if;
  if public.clip_detail(id)::text ~ '\\u0007' then raise exception 'TEST FAILED: a control character was kept'; end if;
  if not (public.report_clip_note((c -> 'note' ->> 'id')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: reporting the note'; end if;
end;
$$;
reset role;
do $$
begin
  -- The club's history says a reply was sent, never its words.
  if not exists (select 1 from public.club_history where actor = 'glidepenguin' and action = 'replied to rowan_edges''s note on a jump clip') then raise exception 'TEST FAILED: a reply isn''t in the club''s history'; end if;
  if exists (select 1 from public.club_history where action ~ 'Reply|knees') then raise exception 'TEST FAILED: a reply''s words in the club''s history'; end if;
end;
$$;
-- The coach can't reply (no typed words from a coach outside the cues), can read the replies, and can report one.
select pg_temp.act_as('00000000-0000-0000-0000-0000000044b1');
do $$
declare id uuid := (select v::uuid from kept where k = 'clip'); c jsonb;
begin
  if (public.clip_reply(id, 'hi back') ->> 'ok')::boolean then raise exception 'TEST FAILED: a coach typed a reply'; end if;
  c := public.clip_detail(id) -> 'clip';
  if jsonb_array_length(c -> 'replies') <> 5 then raise exception 'TEST FAILED: the coach didn''t see the replies'; end if;
  if not (public.report_clip_reply((c -> 'replies' -> 0 ->> 'id')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: reporting a reply'; end if;
end;
$$;
-- The clubmate (a skater) can't reply on it, and can't report the replies.
select pg_temp.act_as('00000000-0000-0000-0000-0000000044d1');
do $$
begin
  if (public.report_clip_reply((select min(id) from public.coach_clip_replies)) ->> 'ok')::boolean then raise exception 'TEST FAILED: someone else reported a reply'; end if;
exception when insufficient_privilege then null;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.account_reports where reporter = '00000000-0000-0000-0000-0000000044b1' and reported = '00000000-0000-0000-0000-0000000044c1' and note like 'Reply on a clip:%') then
    raise exception 'TEST FAILED: the reply''s report';
  end if;
  if not exists (select 1 from public.account_reports where reporter = '00000000-0000-0000-0000-0000000044c1' and reported = '00000000-0000-0000-0000-0000000044b1' and note like 'Note on a clip:%') then
    raise exception 'TEST FAILED: the note''s report';
  end if;
  -- Reporting doesn't block by itself.
  if exists (select 1 from public.blocks where user_id in ('00000000-0000-0000-0000-0000000044b1', '00000000-0000-0000-0000-0000000044c1')) then
    raise exception 'TEST FAILED: a report blocked on its own';
  end if;
end;
$$;

-- ---------- every way a clip ends puts its file on the list, and nothing else stays ----------
-- 1. The skater deletes it: replies go, the note stays with the skater, the file goes on the list.
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
begin
  if not (public.clip_delete((select v::uuid from kept where k = 'clip')) ->> 'ok')::boolean then raise exception 'TEST FAILED: Delete from coach'; end if;
  if jsonb_array_length(public.my_clips() -> 'notes') <> 1 then raise exception 'TEST FAILED: the note didn''t stay with the skater'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.coach_clip_replies) then raise exception 'TEST FAILED: replies outlived their clip'; end if;
  if not exists (select 1 from public.coach_clip_trash where path = '00000000-0000-0000-0000-0000000044c1/' || (select v from kept where k = 'clip') || '.mp4') then
    raise exception 'TEST FAILED: the deleted clip''s file isn''t on the list';
  end if;
  if exists (select 1 from public.coach_clip_trash where path like '%' || (select v from kept where k = 'skel') || '%') then raise exception 'TEST FAILED: a skeleton-only send on the list'; end if;
end;
$$;

-- Five clips, each ended a different way.
create function pg_temp.send(coach text) returns uuid language plpgsql as $$
declare r jsonb;
begin
  r := public.clip_start(coach, 'video', 1000, 4, 60, '{"jump":"salchow","level":"1"}', null);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: setup send: %', r; end if;
  return (r ->> 'id')::uuid;
end;
$$;
grant execute on function pg_temp.send(text) to authenticated;
reset role;
delete from public.safety_tries;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
insert into kept values ('unlink', pg_temp.send('rowan_edges')::text), ('block', pg_temp.send('second_coach')::text);
reset role;
update public.coach_clips set status = 'ready' where id in ((select v::uuid from kept where k = 'unlink'), (select v::uuid from kept where k = 'block'));
-- 2. Unlinking the coach.
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
select public.unlink_coach('rowan_edges');
-- 3. A block (by the coach, here). It takes the notes between them too.
reset role;
insert into public.coach_clip_notes (clip_id, coach, student, jump, level, frame, drawing, cues)
  values (null, '00000000-0000-0000-0000-0000000044a2', '00000000-0000-0000-0000-0000000044c1', 'loop', 1, 3, '[]', array['Look up']);
select pg_temp.act_as('00000000-0000-0000-0000-0000000044a2');
select public.block_user('glidepenguin');
reset role;
do $$
begin
  if exists (select 1 from public.coach_clips where id in ((select v::uuid from kept where k = 'unlink'), (select v::uuid from kept where k = 'block'))) then
    raise exception 'TEST FAILED: a clip outlived an unlink or a block';
  end if;
  if exists (select 1 from public.coach_clip_notes where coach = '00000000-0000-0000-0000-0000000044a2') then raise exception 'TEST FAILED: a note outlived a block'; end if;
  if (select count(*) from public.coach_clip_trash where path ~ ((select v from kept where k = 'unlink') || '|' || (select v from kept where k = 'block'))) <> 2 then
    raise exception 'TEST FAILED: an unlinked or blocked clip''s file isn''t on the list';
  end if;
end;
$$;
-- 4. Leaving the club, 5. the account deleted, 6. 30 days, 7. an upload never finished. Fresh links for each.
reset role;
delete from public.blocks;
delete from public.safety_tries;
insert into public.coach_links (coach, student, club_id) select u::uuid, '00000000-0000-0000-0000-0000000044c1', (select v::bigint from kept where k = 'club')
  from (values ('00000000-0000-0000-0000-0000000044b1'), ('00000000-0000-0000-0000-0000000044a2')) x(u) on conflict do nothing;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
insert into kept values ('days', pg_temp.send('rowan_edges')::text), ('stale', pg_temp.send('rowan_edges')::text), ('fresh', pg_temp.send('rowan_edges')::text),
  ('account', pg_temp.send('second_coach')::text);
reset role;
update public.coach_clips set status = 'ready', deletes_at = now() - interval '1 minute' where id = (select v::uuid from kept where k = 'days');
update public.coach_clips set sent_at = now() - interval '4 hours' where id = (select v::uuid from kept where k = 'stale');
select public.tidy_logs();
do $$
begin
  if exists (select 1 from public.coach_clips where id in ((select v::uuid from kept where k = 'days'), (select v::uuid from kept where k = 'stale'))) then
    raise exception 'TEST FAILED: the clean-up left a clip past 30 days or an old unfinished send';
  end if;
  if not exists (select 1 from public.coach_clips where id = (select v::uuid from kept where k = 'fresh')) then raise exception 'TEST FAILED: the clean-up took a fresh send'; end if;
  if (select count(*) from public.coach_clip_trash where path ~ ((select v from kept where k = 'days') || '|' || (select v from kept where k = 'stale'))) <> 2 then
    raise exception 'TEST FAILED: the clean-up''s files aren''t on the list';
  end if;
end;
$$;
delete from auth.users where id = '00000000-0000-0000-0000-0000000044a2';
do $$
begin
  if exists (select 1 from public.coach_clips where id = (select v::uuid from kept where k = 'account')) then raise exception 'TEST FAILED: a clip outlived its coach''s account'; end if;
  if not exists (select 1 from public.coach_clip_trash where path like '%' || (select v from kept where k = 'account') || '.mp4') then raise exception 'TEST FAILED: the deleted account''s clip file isn''t on the list'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
select public.leave_club((select v::bigint from kept where k = 'club'));
reset role;
do $$
begin
  if exists (select 1 from public.coach_clips where id = (select v::uuid from kept where k = 'fresh')) then raise exception 'TEST FAILED: a clip outlived leaving the club'; end if;
end;
$$;

-- The list: the server takes up to 100, and an entry goes only once its upload link is dead.
select pg_temp.as_job();
do $$
declare due text[] := public.clip_trash_due();
begin
  if cardinality(due) < 6 then raise exception 'TEST FAILED: the list had % paths', cardinality(due); end if;
  perform public.clip_trash_done(due);
end;
$$;
reset role;
do $$
begin
  -- Fresh sends' entries wait for their 3 hours; the old one's is gone.
  if exists (select 1 from public.coach_clip_trash where path like '%' || (select v from kept where k = 'stale') || '.mp4') then raise exception 'TEST FAILED: an old entry stayed'; end if;
  if not exists (select 1 from public.coach_clip_trash where path like '%' || (select v from kept where k = 'fresh') || '.mp4') then raise exception 'TEST FAILED: an entry went while its upload link could still work'; end if;
end;
$$;

-- ---------- the limits: 5 sends a day, 20 kept ----------
reset role;
delete from public.safety_tries;
insert into public.coach_links (coach, student, club_id) values ('00000000-0000-0000-0000-0000000044b1', '00000000-0000-0000-0000-0000000044c1', (select v::bigint from kept where k = 'club')) on conflict do nothing;
insert into public.club_members (club_id, user_id, role) values ((select v::bigint from kept where k = 'club'), '00000000-0000-0000-0000-0000000044c1', 'skater') on conflict do nothing;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
declare n integer;
begin
  for n in 1..5 loop perform pg_temp.send('rowan_edges'); end loop;
  if (public.clip_start('rowan_edges', 'video', 1000, 4, 60, '{"jump":"loop","level":"1"}', null) ->> 'why') <> 'today' then raise exception 'TEST FAILED: a sixth send today'; end if;
end;
$$;
reset role;
delete from public.safety_tries;
insert into public.coach_clips (student, coach, kind, status, jump, level, points)
  select '00000000-0000-0000-0000-0000000044c1', '00000000-0000-0000-0000-0000000044b1', 'skeleton', 'ready', 'loop', 1, '{"frames":[]}' from generate_series(1, 15);
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
begin
  if (public.clip_start('rowan_edges', 'video', 1000, 4, 60, '{"jump":"loop","level":"1"}', null) ->> 'why') <> 'kept' then raise exception 'TEST FAILED: a 21st clip kept'; end if;
end;
$$;
reset role;

-- ---------- "Download everything" has what was sent and written, and only this account's ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000044c1');
do $$
declare d jsonb := public.my_coach_clips();
begin
  if jsonb_array_length(d -> 'sent') < 1 or jsonb_array_length(d -> 'notes_got') < 1 then raise exception 'TEST FAILED: the download: %', left(d::text, 200); end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000044e1');
do $$
declare d jsonb := public.my_coach_clips();
begin
  if jsonb_array_length(d -> 'sent') <> 0 or jsonb_array_length(d -> 'notes_got') <> 0 or jsonb_array_length(d -> 'notes_written') <> 0 then
    raise exception 'TEST FAILED: a stranger''s download had clips';
  end if;
end;
$$;
reset role;
