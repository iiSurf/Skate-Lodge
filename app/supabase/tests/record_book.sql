-- The record book's adult skills as homework (0065). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000065' || who)::uuid $$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Cora coaches Stu, who shares with Cora.
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(x), 'rb.' || x || '@example.com' from unnest(array['c1', 'a1']) x;
insert into public.profiles (id, username, age_band) values (pg_temp.id('c1'), 'cora_rb', '18+'), (pg_temp.id('a1'), 'stu_rb', '18+');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.clubs (name, status, asked_by, checked_at) values ('Record Book Club', 'approved', pg_temp.id('c1'), now());
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.id(x), r from public.clubs c, (values ('c1', 'coach'), ('a1', 'skater')) v(x, r) where c.name = 'Record Book Club';
insert into public.coach_links (coach, student, club_id) select pg_temp.id('c1'), pg_temp.id('a1'), c.id from public.clubs c where c.name = 'Record Book Club';
insert into public.coach_shares (student, coach) values (pg_temp.id('a1'), pg_temp.id('c1'));

select set_config('role', 'authenticated', false), set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('c1'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
do $$
declare
  wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  s text;
begin
  -- Stars, as for every skill that isn't a jump, and never words of the caller's own. Asked first: ten lines a week is the
  -- most there can be, and after that everything is refused.
  perform pg_temp.want(not (public.give_homework('stu_rb', 'adult-5.fwd-swing-rolls', 3, 5, null, wk) ->> 'ok')::boolean, 'a landings target on swing rolls');
  perform pg_temp.want(not (public.give_homework('stu_rb', 'adult-5.swing', null, null, null, wk) ->> 'ok')::boolean, 'a skill that is on no list');
  foreach s in array array['adult-1.sit-stand', 'adult-1.rocking-horse', 'adult-1.dip', 'adult-2.two-foot-turns', 'adult-3.moving-two-foot-turns',
    'adult-4.bkwd-half-swizzle-pumps', 'adult-5.fwd-swing-rolls', 'adult-6.power-pull', 'pre-free-skate.fi-open-mohawk', 'adult-2.bkwd-skating'] loop
    perform pg_temp.want((public.give_homework('stu_rb', s, null, null, 4, wk) ->> 'ok')::boolean, 'homework: ' || s);
  end loop;
end $$;
reset role;
select pg_temp.want((select count(*) from public.homework where student = pg_temp.id('a1')) = 10, 'ten kept');
select pg_temp.want(not has_function_privilege('authenticated', 'public.is_skill(text)', 'execute') and not has_function_privilege('anon', 'public.is_skill(text)', 'execute'), 'the list is for our own functions');
select pg_temp.want(not public.is_skill(null) and not public.is_skill(''), 'nothing is not a skill');
