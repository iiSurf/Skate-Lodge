-- Sweep 09: friends, blocks, profiles, rink map. Each DO block reports on its own. Made-up names only.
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
end; $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000009' || i || '1')::uuid, 'sw09.' || i || '@example.com' from generate_series(1,6) i;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values
 ('00000000-0000-0000-0000-000000000911','ada_nine','18+'), ('00000000-0000-0000-0000-000000000921','bob_nine','18+'),
 ('00000000-0000-0000-0000-000000000931','cy_nine','18+'), ('00000000-0000-0000-0000-000000000941','teen_nine','13-17'),
 ('00000000-0000-0000-0000-000000000951','eli_nine','18+'), ('00000000-0000-0000-0000-000000000961','fox_nine','18+');

-- BUG 09-a: a paused account's waiting request can still be accepted (answer_request never looks at closed_at).
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
select public.ask_friend('bob_nine');
reset role;
update public.profiles set closed_at = now() where username = 'ada_nine';
select pg_temp.act_as('00000000-0000-0000-0000-000000000921');
select public.answer_request('ada_nine', true);
reset role;
do $$ begin
  if exists (select 1 from public.friends) then
    raise exception 'TEST FAILED (BUG 09-a): a request from a paused account was accepted and a friendship with it made';
  end if;
end $$;
update public.profiles set closed_at = null where username = 'ada_nine';
delete from public.friend_requests; delete from public.friends;

select 'done';
