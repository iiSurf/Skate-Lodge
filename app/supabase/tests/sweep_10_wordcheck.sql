-- Sweep 10 (BUG: the word check on cue cards and club names is beaten by separators and hidden characters). Made-up names. Run on a fresh clone of the migrated database.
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
select pg_temp.act_as('00000000-0000-0000-0000-00000000a102');
do $$
declare t text; bad text := '';
begin
  foreach t in array array['sl.ut', 's l u t', E'sl​ut', E'​', E'‮abc'] loop
    if (public.send_cue_card('sw10_student', array[t]) ->> 'ok')::boolean then bad := bad || quote_literal(t) || ' '; end if;
  end loop;
  if bad <> '' then raise exception 'TEST FAILED: BUG 10-a: cue cards accepted blocked words hidden by separators or zero-width characters, or invisible/flip characters: %', bad; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000a107');
do $$
begin
  if (public.ask_for_club('S.l.u.t Club') ->> 'ok')::boolean then raise exception 'TEST FAILED: BUG 10-a: club name with a separated blocked word accepted'; end if;
end;
$$;
select 'ok' as result;
