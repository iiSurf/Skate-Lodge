-- 0086: a coach's name leaves their students' plans with their account. Run after sweep_six.sql, on the same database.
\set ON_ERROR_STOP 1
create function pg_temp.pid(n text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000086' || n)::uuid $$;
create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(who), 'role', 'authenticated', 'aal', 'aal2')::text, false);
end; $$;
create function pg_temp.must(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.names(who text) returns text language sql security definer as $$
  select string_agg(coalesce(x ->> 'coach', '-') || ':' || coalesce(x #>> '{cues,0}', ''), ' ' order by n) from public.practice_plans t, jsonb_array_elements(t.items) with ordinality i(x, n) where t.user_id = pg_temp.pid(who) $$;
create function pg_temp.line(coach text, cue text) returns jsonb language sql as $$ select jsonb_strip_nulls(jsonb_build_object('skillId', 'basic-1.march', 'target', null, 'cues', jsonb_build_array(cue), 'coach', coach)) $$;
grant execute on all functions in schema pg_temp to public;
set session_replication_role = replica;
insert into auth.users (id, email) select pg_temp.pid(x), 'plan.' || x || '@example.com' from unnest(array['c1', 'c2', 'c3', '51', '52']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.pid(x), 'plan_' || x, '18+', now() - interval '60 days' from unnest(array['c1', 'c2', 'c3', '51', '52']) x;
set session_replication_role = default;
insert into public.clubs (name, status, asked_by, checked_at) values ('Plan Club', 'approved', pg_temp.pid('c3'), now());
insert into public.coach_links (coach, student, club_id) select pg_temp.pid(c), pg_temp.pid('51'), (select id from public.clubs where name = 'Plan Club') from unnest(array['c1', 'c2']) c;
insert into public.coach_clip_notes (coach, student, jump, level, frame, drawing, cues) values (pg_temp.pid('c1'), pg_temp.pid('52'), 'waltz', 1, 3, '[]', array['Tall']);

select pg_temp.as_user('51');
insert into public.practice_plans (booked_min, items, updated_at) values (60, jsonb_build_array(pg_temp.line('plan_c1', 'Knees'), pg_temp.line('plan_c2', 'Arms'), pg_temp.line(null, 'Mine')), now() - interval '1 hour');
select pg_temp.must(pg_temp.names('51') = 'plan_c1:Knees plan_c2:Arms -:Mine', 'names stay while the coaches are there');
select pg_temp.as_user('52');
insert into public.practice_plans (booked_min, items) values (45, jsonb_build_array(pg_temp.line('plan_c1', 'Tall'), pg_temp.line('plan_c3', 'Hi'), pg_temp.line('nobody_here', 'Hey')));
select pg_temp.must(pg_temp.names('52') = 'plan_c1:Tall -:Hi -:Hey', 'a note is enough, and a stranger''s name reads the same as no one''s');
-- Odd things in a plan neither stop the save nor get lost.
update public.practice_plans set items = '["odd", 7, null, {"coach": 5}, {"coach": {"a": 1}}]'::jsonb || jsonb_build_array(pg_temp.line('plan_c1', 'Tall'));
select pg_temp.must((select jsonb_array_length(items) = 6 and items -> 0 = '"odd"' and items -> 5 ->> 'coach' = 'plan_c1' from public.practice_plans), 'odd lines are left alone');
update public.practice_plans set items = '[]';
select pg_temp.must((select items = '[]'::jsonb from public.practice_plans), 'an empty plan stays empty');
update public.practice_plans set items = jsonb_build_array(pg_temp.line('plan_c1', 'Tall'));

reset role;
create temp table was as select user_id, updated_at from public.practice_plans;
delete from auth.users where id = pg_temp.pid('c1');
select pg_temp.must(pg_temp.names('51') = '-:Knees plan_c2:Arms -:Mine' and pg_temp.names('52') = '-:Tall', 'the coach''s name goes from both plans, the cues and the other coach stay');
select pg_temp.must(not exists (select 1 from was join public.practice_plans p using (user_id) where p.updated_at <> was.updated_at), 'and the plan''s own time doesn''t move');
-- A phone that still has the name sends it again.
select pg_temp.as_user('51');
insert into public.practice_plans (user_id, booked_min, items, updated_at) values (pg_temp.pid('51'), 60, jsonb_build_array(pg_temp.line('plan_c1', 'Knees'), pg_temp.line('plan_c2', 'Arms')), now())
  on conflict (user_id) do update set items = excluded.items, updated_at = excluded.updated_at;
select pg_temp.must(pg_temp.names('51') = '-:Knees plan_c2:Arms', 'an old phone can''t put it back');
-- Whoever takes the name next isn't named on it either.
reset role;
set session_replication_role = replica;
insert into auth.users (id, email) values (pg_temp.pid('99'), 'plan.99@example.com');
insert into public.profiles (id, username, age_band) values (pg_temp.pid('99'), 'plan_c1', '18+');
set session_replication_role = default;
select pg_temp.as_user('51');
update public.practice_plans set items = jsonb_build_array(pg_temp.line('plan_c1', 'Knees'));
select pg_temp.must(pg_temp.names('51') = '-:Knees', 'the name''s next owner isn''t taken for the coach');
-- A plan from before 0067 with a number it would refuse doesn't stop a coach from going.
reset role;
set session_replication_role = replica;
update public.practice_plans set items = '[{"skillId": "s", "coach": "plan_c2", "cues": ["k"], "target": {"of": 0e-500}}]' where user_id = pg_temp.pid('51');
set session_replication_role = default;
delete from auth.users where id = pg_temp.pid('c2');
select pg_temp.must(not exists (select 1 from auth.users where id = pg_temp.pid('c2')), 'an old plan''s odd number doesn''t stop the deletion');
-- Nobody calls the two by hand.
reset role;
select pg_temp.must(not has_function_privilege('authenticated', 'public.on_plan_names()', 'execute') and not has_function_privilege('anon', 'public.on_plan_names()', 'execute'), 'no skater runs it');
delete from public.practice_plans where user_id in (pg_temp.pid('51'), pg_temp.pid('52'));
delete from public.clubs where name = 'Plan Club';
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000086%';
select 'plan_coach_name: all passed' as result;
