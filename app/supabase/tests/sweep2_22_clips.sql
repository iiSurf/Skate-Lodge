-- Sweep 2, slice 22: the database side of "send a jump to your coach" (0044), attacked as signed-in users.
-- Run WITHOUT ON_ERROR_STOP on a fresh clone of the migrated template, so each block reports on its own:
--   createdb -T sweep_tmpl3 sweep2_22 && psql -d sweep2_22 -q -f supabase/tests/sweep2_22_clips.sql
-- Blocks whose message starts "BUG 22-x" are expected to FAIL against the current code (each is one finding). The
-- other blocks are passing tests for behaviour that had none. Made-up names and emails only.

\o /dev/null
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
  ('00000000-0000-0000-0000-0000000022a1', 's22.admin@example.com'), ('00000000-0000-0000-0000-0000000022b1', 's22.coach@example.com'),
  ('00000000-0000-0000-0000-0000000022c1', 's22.skater@example.com'), ('00000000-0000-0000-0000-0000000022d1', 's22.other@example.com'),
  ('00000000-0000-0000-0000-0000000022e1', 's22.coach2@example.com'), ('00000000-0000-0000-0000-0000000022f1', 's22.pausedcoach@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000022a1', 's22_admin', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000022b1', 's22_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000022c1', 's22_skater', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000022d1', 's22_other', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000022e1', 's22_coach2', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000022f1', 's22_paused', '18+', now() - interval '3 days');
insert into public.clubs (name, status, asked_by) values ('S22 FSC', 'approved', '00000000-0000-0000-0000-0000000022a1');
insert into kept values ('club', (select id::text from public.clubs where name = 'S22 FSC'));
insert into public.club_members (club_id, user_id, role) select c.id, m.u::uuid, m.r from public.clubs c, (values
  ('00000000-0000-0000-0000-0000000022a1', 'admin'), ('00000000-0000-0000-0000-0000000022b1', 'coach'),
  ('00000000-0000-0000-0000-0000000022e1', 'coach'), ('00000000-0000-0000-0000-0000000022f1', 'coach'),
  ('00000000-0000-0000-0000-0000000022c1', 'skater'), ('00000000-0000-0000-0000-0000000022d1', 'skater')) m(u, r) where c.name = 'S22 FSC';
insert into public.coach_links (coach, student, club_id) select u::uuid, '00000000-0000-0000-0000-0000000022c1', c.id
  from public.clubs c, (values ('00000000-0000-0000-0000-0000000022b1'), ('00000000-0000-0000-0000-0000000022e1'), ('00000000-0000-0000-0000-0000000022f1')) x(u)
  where c.name = 'S22 FSC';
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000022f1';

-- A skeleton-only send, for the tests below (no upload needed).
create function pg_temp.skel(coach text) returns uuid language plpgsql as $$
declare r jsonb;
begin
  r := public.clip_start(coach, 'skeleton', null, null, null, '{"jump":"loop","level":"1"}',
    jsonb_build_object('frames', (select jsonb_agg('[[0.5,0.5,1],[0.5,0.6,1]]'::jsonb) from generate_series(1, 12))));
  if not coalesce((r ->> 'ok')::boolean, false) then raise exception 'setup send failed: %', r; end if;
  return (r ->> 'id')::uuid;
end;
$$;
grant execute on function pg_temp.skel(text) to authenticated;

-- ---------- passing: every one of the 14 callable clip functions is gated (aal1, paused, visitor) ----------
create function pg_temp.calls() returns text[] language sql as $$
  select array[
    'select public.clip_coaches()',
    $q$select public.clip_start('s22_coach', 'video', 1000, 4, 60, '{"jump":"loop","level":"1"}', null)$q$,
    $q$select public.clip_pending('00000000-0000-0000-0000-000000000001')$q$,
    'select public.my_clips()',
    $q$select public.clip_detail('00000000-0000-0000-0000-000000000001')$q$,
    $q$select public.clip_access('00000000-0000-0000-0000-000000000001')$q$,
    $q$select public.clip_delete('00000000-0000-0000-0000-000000000001')$q$,
    $q$select public.clip_answer(1, 'plan')$q$,
    $q$select public.clip_reply('00000000-0000-0000-0000-000000000001', 'hi')$q$,
    'select public.report_clip_note(1)',
    'select public.clips_for_coach()',
    $q$select public.clip_note('00000000-0000-0000-0000-000000000001', 1, null, '[]', array['Look up'])$q$,
    'select public.report_clip_reply(1)',
    'select public.my_coach_clips()'];
$$;
grant execute on function pg_temp.calls() to authenticated, anon;
create function pg_temp.all_refused(who text) returns void language plpgsql as $$
declare q text; ok text[] := '{}';
begin
  foreach q in array pg_temp.calls() loop
    begin
      execute q;
      ok := ok || q;
    exception when insufficient_privilege then null;
    end;
  end loop;
  if cardinality(ok) > 0 then raise exception 'TEST FAILED: % ran: %', who, ok; end if;
end;
$$;
grant execute on function pg_temp.all_refused(text) to authenticated, anon;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1', 'aal1');
select pg_temp.all_refused('a one-step sign-in');
select pg_temp.act_as('00000000-0000-0000-0000-0000000022f1');
select pg_temp.all_refused('a paused account');
select pg_temp.act_as(null);
select pg_temp.all_refused('a visitor');
reset role;

-- ---------- passing: null and junk arguments give a plain "no", never an error ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
do $$
declare q text; bad text[] := '{}';
begin
  foreach q in array array[
    'select public.clip_start(null, null, null, null, null, null, null)',
    $q$select public.clip_start('s22_coach', null, null, null, null, null, null)$q$,
    $q$select public.clip_start('s22_coach', 'video', 1000, 4, 60, '"a string"', '[1,2]')$q$,
    $q$select public.clip_start('s22_coach', 'video', 1000, 4, 60, '[]', '{"frames":"x"}')$q$,
    $q$select public.clip_start('s22_coach', 'skeleton', null, null, null, '{"jump":"loop","level":"1"}', '{"frames":[[["1e400",1]]]}')$q$,
    $q$select public.clip_start('s22_coach', 'video', 1000, 'NaN', 'NaN', '{"jump":"loop","level":"1"}', null)$q$,
    'select public.clip_pending(null)', 'select public.clip_detail(null)', 'select public.clip_access(null)',
    'select public.clip_delete(null)', 'select public.clip_answer(null, null)', 'select public.clip_reply(null, null)',
    'select public.report_clip_note(null)', 'select public.report_clip_reply(null)',
    'select public.clip_note(null, null, null, null, null)'] loop
    begin
      execute q;
    exception when others then
      bad := bad || (q || ' -> ' || sqlerrm);
    end;
  end loop;
  if cardinality(bad) > 0 then raise exception 'TEST FAILED: junk arguments raised: %', bad; end if;
end;
$$;

-- ---------- passing: sending tells nobody whether a username exists, is linked, is paused or is a skater ----------
do $$
declare r text; f jsonb := '{"jump":"loop","level":"1"}';
begin
  foreach r in array array[
    public.clip_start('nobody_by_this_name', 'video', 1000, 4, 60, f, null)::text,
    public.clip_start('s22_other', 'video', 1000, 4, 60, f, null)::text,
    public.clip_start('s22_admin', 'video', 1000, 4, 60, f, null)::text,
    public.clip_start('s22_paused', 'video', 1000, 4, 60, f, null)::text,
    public.clip_start('s22_skater', 'video', 1000, 4, 60, f, null)::text] loop
    if r <> '{"ok": false, "why": "coach"}' then raise exception 'TEST FAILED: a send to someone not a linked coach answered differently: %', r; end if;
  end loop;
end;
$$;
reset role;

-- ---------- passing: the helpers and the server-only steps stay out of reach; every clip function pins search_path ----------
do $$
declare x text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname ~ '^(clip|clips|my_clips|my_coach_clips|report_clip|clean_(points|drawing|pose)|on_(clip|link)_gone|on_block_clip_notes)')
     and (p.proconfig is null or not p.proconfig @> array['search_path=""']);
  if x is not null then raise exception 'TEST FAILED: clip functions without search_path = '''': %', x; end if;
  select string_agg(p.oid::regprocedure::text, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('clip_path', 'clip_pair', 'clip_for_me', 'clip_json', 'clean_points', 'clean_drawing', 'clean_pose',
       'on_clip_gone', 'on_link_gone', 'on_block_clip_notes', 'clip_ready', 'clip_refuse', 'clip_trash_due', 'clip_trash_done')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'));
  if x is not null then raise exception 'TEST FAILED: helpers or server-only clip steps callable by a skater: %', x; end if;
  if has_table_privilege('authenticated', 'public.coach_clip_notes', 'select, insert, update, delete')
     or has_table_privilege('anon', 'public.coach_clips', 'select, insert, update, delete') then
    raise exception 'TEST FAILED: a clip table is reachable directly';
  end if;
  if exists (select 1 from pg_catalog.pg_policies where schemaname = 'storage') then raise exception 'TEST FAILED: a storage policy exists'; end if;
  if exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename like 'coach_clip%') then
    raise exception 'TEST FAILED: a policy opens a clip table';
  end if;
end;
$$;

-- ---------- BUG 22-a: a paused coach's notes still reach the skater through the clip lists ----------
-- 0046 (10-b) made a paused coach's cue cards and homework disappear from the student's page. The same coach's cues,
-- sent as a note on a clip, are copied into cue_cards (now hidden) and are still shown by my_clips (live clip and kept
-- notes), with the coach's name.
reset role;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-0000000022f1';
delete from public.safety_tries;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
insert into kept values ('paused_live', pg_temp.skel('s22_paused')::text), ('paused_gone', pg_temp.skel('s22_paused')::text);
select pg_temp.act_as('00000000-0000-0000-0000-0000000022f1');
select public.clip_note((select v::uuid from kept where k = 'paused_live'), 3, null, '[]', array['Paused coach cue one']);
select public.clip_note((select v::uuid from kept where k = 'paused_gone'), 3, null, '[]', array['Paused coach cue two']);
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
select public.clip_delete((select v::uuid from kept where k = 'paused_gone'));
reset role;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000022f1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
do $$
declare m text := public.my_clips()::text;
begin
  if public.my_coaching() -> 'cues' @> '[{"coach":"s22_paused"}]' then raise exception 'setup: 0046 should hide the paused coach''s cue cards'; end if;
  if m ~ 'Paused coach cue' then
    raise exception 'BUG 22-a TEST FAILED: my_clips still shows a paused coach''s note (cue cards from the same coach are hidden since 0046): %',
      substring(m from '"cues": \[[^]]*Paused coach cue[^]]*\]');
  end if;
end;
$$;
reset role;

-- ---------- BUG 22-b: a new note pushes out another coach's note on a clip that is still live ----------
-- clip_note keeps "at most 20" notes per skater by age alone, so notes kept from deleted clips (clip_id null) that are
-- newer push out the note on a live clip, whatever coach wrote it: the clip then shows no note, and Got it / Report
-- on it are gone.
reset role;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-0000000022f1';
delete from public.safety_tries;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
insert into kept values ('live_a', pg_temp.skel('s22_coach')::text), ('new_b', pg_temp.skel('s22_coach2')::text);
select pg_temp.act_as('00000000-0000-0000-0000-0000000022b1');
select public.clip_note((select v::uuid from kept where k = 'live_a'), 3, null, '[]', array['Coach A on a live clip']);
reset role;
-- Coach A's note was written 10 days ago; since then 20 notes on clips the skater deleted were kept (as they are).
update public.coach_clip_notes set at = now() - interval '10 days' where clip_id = (select v::uuid from kept where k = 'live_a');
insert into public.coach_clip_notes (clip_id, coach, student, jump, level, frame, drawing, cues, at)
  select null, '00000000-0000-0000-0000-0000000022e1', '00000000-0000-0000-0000-0000000022c1', 'loop', 1, 3, '[]', array['Kept note ' || g], now() - interval '1 day' + g * interval '1 minute'
  from generate_series(1, 20) g;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022e1');
do $$
begin
  if not (public.clip_note((select v::uuid from kept where k = 'new_b'), 3, null, '[]', array['Coach B new']) ->> 'ok')::boolean then
    raise exception 'setup: coach B''s note';
  end if;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.coach_clip_notes where clip_id = (select v::uuid from kept where k = 'live_a')) then
    raise exception 'BUG 22-b TEST FAILED: coach B''s new note deleted coach A''s note on a live clip (the 20-note cap counts kept notes of deleted clips first by age)';
  end if;
end;
$$;

-- ---------- BUG 22-c: a clip shorter than 5 thousandths of a second is an error, not a "no" ----------
-- clip_start checks p_seconds > 0 but stores round(.., 2) into numeric(5,2) with check (seconds > 0): 0.004 passes the
-- function's check and fails the table's, so the call raises a check_violation (a 500 from the API) instead of
-- {"ok": false, "why": "length"}. clip_ready (the server's own reading of the file) has the same gap: a crafted file
-- claiming 0.004 s makes the server's "done" step throw, and the send stays half-made until the 3-hour clean-up.
reset role;
delete from public.safety_tries;
delete from public.coach_clips where student = '00000000-0000-0000-0000-0000000022c1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
do $$
declare r jsonb;
begin
  begin
    r := public.clip_start('s22_coach', 'video', 1000, 0.004, 60, '{"jump":"loop","level":"1"}', null);
  exception when check_violation then
    raise exception 'BUG 22-c TEST FAILED: clip_start with 0.004 seconds raised (%), expected {"ok": false, "why": "length"}', sqlerrm;
  end;
  if (r ->> 'ok')::boolean then raise exception 'BUG 22-c TEST FAILED: a 0.004-second clip was accepted'; end if;
end;
$$;
do $$
declare r jsonb := public.clip_start('s22_coach', 'video', 1000, 4, 60, '{"jump":"loop","level":"1"}', null);
begin
  insert into kept values ('tiny', r ->> 'id');
end;
$$;
select pg_temp.as_job();
do $$
declare r jsonb;
begin
  begin
    r := public.clip_ready((select v::uuid from kept where k = 'tiny'), 1000, 0.004, 60);
  exception when check_violation then
    raise exception 'BUG 22-c TEST FAILED: clip_ready with 0.004 seconds read from the file raised (%), expected {"ok": false} and the send refused', sqlerrm;
  end;
  if (r ->> 'ok')::boolean then raise exception 'BUG 22-c TEST FAILED: a 0.004-second clip was made ready'; end if;
end;
$$;
reset role;

-- ---------- passing: the skater can always take back a clip, even after the coach was paused or demoted ----------
reset role;
delete from public.safety_tries;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
insert into kept values ('demoted', pg_temp.skel('s22_coach')::text);
reset role;
update public.club_members set role = 'skater' where user_id = '00000000-0000-0000-0000-0000000022b1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000022b1');
do $$
begin
  if jsonb_array_length(public.clips_for_coach()) <> 0 then raise exception 'TEST FAILED: a coach who is no longer a coach still lists clips'; end if;
  if (public.clip_detail((select v::uuid from kept where k = 'demoted')) ->> 'ok')::boolean then raise exception 'TEST FAILED: a demoted coach read a clip'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
do $$
begin
  if not (public.clip_delete((select v::uuid from kept where k = 'demoted')) ->> 'ok')::boolean then raise exception 'TEST FAILED: the skater could not delete a clip to a demoted coach'; end if;
end;
$$;
reset role;
update public.club_members set role = 'coach' where user_id = '00000000-0000-0000-0000-0000000022b1';

-- ---------- passing: an account deleted puts every video it had on the delete list, and leaves no clip rows ----------
reset role;
delete from public.safety_tries;
select pg_temp.act_as('00000000-0000-0000-0000-0000000022c1');
do $$
declare r jsonb := public.clip_start('s22_coach2', 'video', 1000, 4, 60, '{"jump":"loop","level":"1"}', null);
begin
  insert into kept values ('acct', r ->> 'id');
end;
$$;
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000022c1';
do $$
begin
  if exists (select 1 from public.coach_clips where student = '00000000-0000-0000-0000-0000000022c1')
     or exists (select 1 from public.coach_clip_notes where student = '00000000-0000-0000-0000-0000000022c1')
     or exists (select 1 from public.coach_clip_replies where student = '00000000-0000-0000-0000-0000000022c1') then
    raise exception 'TEST FAILED: clip rows outlived the skater''s account';
  end if;
  if not exists (select 1 from public.coach_clip_trash where path = '00000000-0000-0000-0000-0000000022c1/' || (select v from kept where k = 'acct') || '.mp4') then
    raise exception 'TEST FAILED: the deleted account''s waiting video is not on the delete list';
  end if;
end;
$$;
