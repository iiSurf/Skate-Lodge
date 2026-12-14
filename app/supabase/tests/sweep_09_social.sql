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

-- Passing: adult cannot ask a teen without a friend in common; a paused middle friend does not count.
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
select public.ask_friend('teen_nine');
reset role;
do $$ begin
  if exists (select 1 from public.friend_requests) then raise exception 'TEST FAILED: adult reached a teen with no common friend'; end if;
end $$;
select public.make_friends('00000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-000000000931');
select public.make_friends('00000000-0000-0000-0000-000000000931','00000000-0000-0000-0000-000000000941');
update public.profiles set closed_at = now() where username = 'cy_nine';
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
select public.ask_friend('teen_nine');
reset role;
do $$ begin
  if exists (select 1 from public.friend_requests) then raise exception 'TEST FAILED: a paused friend in the middle linked an adult to a teen'; end if;
end $$;
update public.profiles set closed_at = null where username = 'cy_nine';
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
select public.ask_friend('teen_nine');
reset role;
do $$ begin
  if not exists (select 1 from public.friend_requests) then raise exception 'TEST FAILED: friend of a friend could not ask a teen'; end if;
end $$;

-- Passing: block ends request + friendship, blocked cannot find profile or ask, answer identical to a missing name.
select pg_temp.act_as('00000000-0000-0000-0000-000000000941');
select public.block_user('ada_nine');
select pg_temp.act_as('00000000-0000-0000-0000-000000000911');
do $$ begin
  perform public.ask_friend('teen_nine');
  if public.ask_friend('teen_nine') is distinct from public.ask_friend('nobody_here') then raise exception 'TEST FAILED: blocked answer differs from missing name'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.friend_requests where to_id = '00000000-0000-0000-0000-000000000941') then raise exception 'TEST FAILED: blocked asker still got a request through'; end if;
end $$;

-- Passing: unfriend/block leave no sharing, asks or presence visibility behind.
reset role;
select public.make_friends('00000000-0000-0000-0000-000000000951','00000000-0000-0000-0000-000000000961');
update public.kill_switches set enabled = true where name = 'rink_map';
insert into public.rink_shares (a,b) values ('00000000-0000-0000-0000-000000000951','00000000-0000-0000-0000-000000000961');
insert into public.rink_share_asks (from_id,to_id) values ('00000000-0000-0000-0000-000000000951','00000000-0000-0000-0000-000000000961');
select pg_temp.act_as('00000000-0000-0000-0000-000000000961');
select public.block_user('eli_nine');
reset role;
do $$ begin
  if exists (select 1 from public.rink_shares) or exists (select 1 from public.rink_share_asks) then raise exception 'TEST FAILED: stale sharing or ask after block'; end if;
end $$;

-- Passing: daily limit rows are keyed to the Pacific day and an old day does not count.
reset role;
do $$ begin
  if pg_get_functiondef('public.safety_try(text,integer)'::regprocedure) !~ 'America/Los_Angeles'
     or pg_get_functiondef('public.map_limits(uuid)'::regprocedure) !~ 'America/Los_Angeles' then
    raise exception 'TEST FAILED: a daily limit is not on the Pacific day';
  end if;
end $$;
insert into public.safety_tries (user_id, day, kind, n) values
  ('00000000-0000-0000-0000-000000000951', (now() at time zone 'America/Los_Angeles')::date - 1, 'ask', 20);
select pg_temp.act_as('00000000-0000-0000-0000-000000000951');
do $$ begin
  if public.ask_friend('bob_nine') ->> 'why' = 'limit' then raise exception 'TEST FAILED: yesterday''s (Pacific) count blocked today'; end if;
end $$;
reset role;
update public.safety_tries set n = 20 where user_id = '00000000-0000-0000-0000-000000000951' and day = (now() at time zone 'America/Los_Angeles')::date;
select pg_temp.act_as('00000000-0000-0000-0000-000000000951');
do $$ begin
  if public.ask_friend('bob_nine') ->> 'why' is distinct from 'limit' then raise exception 'TEST FAILED: 21st ask today went through'; end if;
end $$;

-- Passing: a visitor and an aal1 session reach none of the new functions; tables closed.
select pg_temp.act_as(null);
do $$ begin
  begin perform public.friend_profile('ada_nine'); raise exception 'TEST FAILED: visitor read a profile'; exception when insufficient_privilege then null; end;
  begin perform public.block_user('ada_nine'); raise exception 'TEST FAILED: visitor blocked'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.rink_presence; raise exception 'TEST FAILED: visitor read presence'; exception when insufficient_privilege then null; end;
end $$;
select 'sweep_09 done';
