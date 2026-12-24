-- Tries to break 0073 in a real Postgres (CI runs it after the other checks): a coach sees only their own students' last
-- seven days, and only what each one's switches allow; the jumps someone landed on film show to accepted friends only, only
-- while the skater has turned it on, and as names alone. Made-up names.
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
create function pg_temp.id(p text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000073' || p)::uuid $$;
create function pg_temp.is(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'TEST FAILED: %', what; end if;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(u.k), 'jumps.' || u.k || '@example.com' from unnest(array['a1', 'b1', 'b2', 'c1', 'c2', 'd1', 'e1']) u(k);
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x.k), x.n, x.a, now() - interval '40 days' from (values
  ('a1', 'jj_admin', '18+'), ('b1', 'jj_coach', '18+'), ('b2', 'jj_other_coach', '18+'), ('c1', 'jj_teen', '13-17'), ('c2', 'jj_quiet', '18+'), ('d1', 'jj_friend', '18+'), ('e1', 'jj_stranger', '18+')) x(k, n, a);
insert into public.clubs (name, status, asked_by) values ('Jumptown FSC', 'approved', pg_temp.id('a1'));
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.id(m.u), m.r from public.clubs c, (values
  ('a1', 'admin'), ('b1', 'coach'), ('b2', 'coach'), ('c1', 'skater'), ('c2', 'skater')) m(u, r) where c.name = 'Jumptown FSC';
insert into public.coach_links (coach, student, club_id) select pg_temp.id('b1'), pg_temp.id(s), k.id from public.clubs k, unnest(array['c1', 'c2']) s where k.name = 'Jumptown FSC';
insert into public.coach_shares (student, coach) values (pg_temp.id('c1'), pg_temp.id('b1')), (pg_temp.id('c2'), pg_temp.id('b1')) on conflict do nothing;
update public.coach_shares set sessions = true, landed = true, skills = false, homework = false, notes = false where student = pg_temp.id('c1');
update public.coach_shares set sessions = false, landed = false, skills = false, homework = false, notes = false where student = pg_temp.id('c2');
insert into public.friends (a, b) values (least(pg_temp.id('c1'), pg_temp.id('d1')), greatest(pg_temp.id('c1'), pg_temp.id('d1')));
-- Two sessions in the last 7 days, one today, one 8 days ago; the same for the one who shares nothing.
insert into public.practice_sessions (user_id, id, date, minutes, note, saved_at)
  select pg_temp.id(u), 's' || n, (now() at time zone 'America/Los_Angeles')::date - n, 45, '', now() from unnest(array['c1', 'c2']) u, unnest(array[0, 1, 7, 8]) n;
insert into public.practice_entries (user_id, session_id, skill_id, position, landed, fell)
  select pg_temp.id(u), 's' || n, 'pre-free-skate.waltz-jump', 0, 4, 2 from unnest(array['c1', 'c2']) u, unnest(array[0, 1, 7, 8]) n;
insert into public.jump_results (user_id, id, jump, level, tried, outcome, note, rink_name, saved_at)
  select pg_temp.id('c1'), 'j' || row_number() over (), x.j, 1, 1, x.o, 'My secret note', 'A rink', now() from (values
    ('salchow', 'landed'), ('salchow', 'landed'), ('waltz', 'landed'), ('flip', 'fell'), ('other', 'landed')) x(j, o);

-- ---------- 1. the Coach page ----------
do $$
declare r jsonb;
begin
  perform pg_temp.act_as(pg_temp.id('b1'));
  r := public.my_students();
  perform pg_temp.is(jsonb_array_length(r) = 2 and r -> 1 ->> 'username' = 'jj_teen', 'the coach sees their two students');
  perform pg_temp.is(r -> 1 -> 'week' = '{"sessions": 2, "landed": 8, "tries": 12}', 'the last seven days: not today, and not the eighth');
  perform pg_temp.is(r -> 0 -> 'week' = '{"sessions": null, "landed": null, "tries": null}', 'nothing of a student who shares nothing');
  perform pg_temp.is(position('date' in r::text) = 0 and position('rink' in r::text) = 0 and position('note' in r::text) = 0, 'no day, rink or note');
  perform pg_temp.act_as(pg_temp.id('b2'));
  perform pg_temp.is(public.my_students() = '[]', 'another coach in the same club sees none of them');
  perform pg_temp.act_as(pg_temp.id('e1'));
  perform pg_temp.is(public.my_students() = '[]', 'nor does a stranger');
end;
$$;

-- ---------- 2. landed jumps, for friends ----------
do $$
declare r jsonb;
begin
  perform pg_temp.act_as(null);
  begin perform public.show_jumps(true); raise exception 'TEST FAILED: signed out could turn it on'; exception when insufficient_privilege then null; end;
  perform pg_temp.act_as(pg_temp.id('c1'), 'aal1');
  begin perform public.show_jumps(true); raise exception 'TEST FAILED: turned on without the code'; exception when insufficient_privilege then null; end;
  begin perform public.landed_jumps(pg_temp.id('c1')); raise exception 'TEST FAILED: the list can be asked for directly'; exception when insufficient_privilege then null; end;
  -- Off until the skater turns it on.
  perform pg_temp.act_as(pg_temp.id('d1'));
  r := public.friend_profile('jj_teen');
  perform pg_temp.is((r ->> 'ok')::boolean and jsonb_typeof(r -> 'jumps') = 'null', 'a friend sees none before it is on');
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform pg_temp.is(public.show_jumps() = '{"ok": true, "on": false}', 'asking changes nothing');
  perform pg_temp.is(public.show_jumps(true) = '{"ok": true, "on": true}', 'the skater turns it on');
  begin update public.profiles set jumps_shown = true where id = pg_temp.id('c1'); raise exception 'TEST FAILED: the switch can be written directly'; exception when insufficient_privilege then null; end;
  -- A friend: the names, once each, landed ones only.
  perform pg_temp.act_as(pg_temp.id('d1'));
  r := public.friend_profile('jj_teen');
  perform pg_temp.is(r -> 'jumps' = '["salchow", "waltz"]', 'a friend sees the names of the ones landed');
  perform pg_temp.is(position('secret' in r::text) = 0 and position('A rink' in r::text) = 0, 'no note and no rink');
  -- A clubmate who isn't a friend, and a stranger.
  perform pg_temp.act_as(pg_temp.id('c2'));
  r := public.friend_profile('jj_teen');
  perform pg_temp.is((r ->> 'ok')::boolean and jsonb_typeof(r -> 'jumps') = 'null', 'a clubmate who isn''t a friend sees none');
  perform pg_temp.act_as(pg_temp.id('e1'));
  perform pg_temp.is(public.friend_profile('jj_teen') = '{"ok": false}', 'a stranger sees nothing at all');
  -- Turned off, it's gone at once.
  perform pg_temp.act_as(pg_temp.id('c1'));
  perform public.show_jumps(false);
  perform pg_temp.act_as(pg_temp.id('d1'));
  perform pg_temp.is(jsonb_typeof(public.friend_profile('jj_teen') -> 'jumps') = 'null', 'turned off, a friend sees none again');
end;
$$;

reset role;
delete from auth.users where id in (select pg_temp.id(k) from unnest(array['a1', 'b1', 'b2', 'c1', 'c2', 'd1', 'e1']) k);
select 'shared jumps: all good' as result;
