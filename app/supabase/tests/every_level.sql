-- Every level in the record book (0077). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000077' || who)::uuid $$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- It can be run twice.
\ir ../migrations/0077_every_level.sql

-- Cora coaches Stu, who shares with Cora.
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(x), 'el.' || x || '@example.com' from unnest(array['c1', 'a1']) x;
insert into public.profiles (id, username, age_band) values (pg_temp.id('c1'), 'cora_el', '18+'), (pg_temp.id('a1'), 'stu_el', '18+');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.clubs (name, status, asked_by, checked_at) values ('Every Level Club', 'approved', pg_temp.id('c1'), now());
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.id(x), r from public.clubs c, (values ('c1', 'coach'), ('a1', 'skater')) v(x, r) where c.name = 'Every Level Club';
insert into public.coach_links (coach, student, club_id) select pg_temp.id('c1'), pg_temp.id('a1'), c.id from public.clubs c where c.name = 'Every Level Club';
insert into public.coach_shares (student, coach) values (pg_temp.id('a1'), pg_temp.id('c1'));

select set_config('role', 'authenticated', false), set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('c1'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
do $$
declare
  wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  s text;
begin
  -- Landings only for a jump, stars only for the rest, and never a skill of the caller's own.
  perform pg_temp.want(not (public.give_homework('stu_el', 'dance-1.kilian', 3, 5, null, wk) ->> 'ok')::boolean, 'a landings target on a hold');
  perform pg_temp.want(not (public.give_homework('stu_el', 'axel-on.standstill', null, null, 4, wk) ->> 'ok')::boolean, 'stars on an Axel');
  perform pg_temp.want(not (public.give_homework('stu_el', 'dance-7.waltz', null, null, null, wk) ->> 'ok')::boolean, 'a level that is on no list');
  perform pg_temp.want((public.give_homework('stu_el', 'axel-on.standstill', 3, 5, null, wk) ->> 'ok')::boolean, 'landings on an Axel');
  foreach s in array array['sam-1.march-in-place', 'hockey-1.stance', 'badge-1.stand', 'speed-1.basic-position', 'synchro-1.circle', 'dance-6.fiesta-tango',
    'pairs-3.spirals', 'theatre-2.canon', 'artistry-3.connecting'] loop
    perform pg_temp.want((public.give_homework('stu_el', s, null, null, 4, wk) ->> 'ok')::boolean, 'homework: ' || s);
  end loop;
end $$;
reset role;
select pg_temp.want((select count(*) from public.homework where student = pg_temp.id('a1')) = 10, 'ten kept');

-- The same jump in two programs is one jump, and so is a hop; a skill that isn't one of them has no jump.
select pg_temp.want(public.jump_of('pairs-4.toe-loops') = public.jump_of('free-skate-1.toe-loop') and public.jump_of('badge-12.waltz-jump') = 'waltz', 'one toe loop, one waltz jump');
select pg_temp.want(public.jump_of('sam-4.two-foot-hop') = public.jump_of('basic-1.two-foot-hop'), 'one two foot hop');
select pg_temp.want(public.jump_of('dance-1.kilian') is null and public.jump_of(null) is null, 'a hold is no jump');
select pg_temp.want(not public.is_jump_skill(null) and not public.is_skill(null) and not public.is_skill(''), 'nothing is not a skill');

-- Two hops landed in two programs: the first pays, the second doesn't.
insert into public.practice_sessions (id, user_id, date, minutes, saved_at, first_synced_at)
values ('el-1', pg_temp.id('a1'), current_date - 1, 45, now(), now() - interval '1 day'), ('el-2', pg_temp.id('a1'), current_date, 45, now(), now());
insert into public.practice_entries (session_id, user_id, skill_id, position, landed)
values ('el-1', pg_temp.id('a1'), 'basic-1.two-foot-hop', 0, 1), ('el-2', pg_temp.id('a1'), 'speed-1.two-foot-hop', 0, 1);
select pg_temp.want((select sum((x.parts ->> 'firsts')::integer) from public.xp_items(pg_temp.id('a1')) x where x.kind = 'session') = 1, 'the second hop is not a first');

select pg_temp.want(not has_function_privilege(r, f, 'execute'), 'the lists are for our own functions') from unnest(array['anon', 'authenticated']) r, unnest(array['public.is_skill(text)', 'public.is_jump_skill(text)', 'public.jump_of(text)']) f;
