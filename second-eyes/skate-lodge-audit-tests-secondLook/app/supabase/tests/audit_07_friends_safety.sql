-- Audit 07: friends, block and report, profiles. Made-up emails and names only.
-- Tests whose message starts with "BUG:" are expected to FAIL against the current code (each is in its own DO block,
-- run with ON_ERROR_STOP off so the rest still runs; a summary at the end lists which failed).
\set ON_ERROR_STOP 0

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
create function pg_temp.names(v jsonb, k text) returns text language sql as $$
  select coalesce(string_agg(x ->> 'username', ',' order by x ->> 'username'), '') from jsonb_array_elements(v -> k) x;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000007a1', 'a07.adult@example.com'),  -- adult stranger
  ('00000000-0000-0000-0000-0000000007b1', 'a07.bea@example.com'),    -- adult, takes requests from anyone
  ('00000000-0000-0000-0000-0000000007c1', 'a07.mid@example.com'),    -- adult in the middle (friend of both)
  ('00000000-0000-0000-0000-0000000007d1', 'a07.teen@example.com'),   -- 13 to 17
  ('00000000-0000-0000-0000-0000000007e1', 'a07.blk@example.com'),    -- will block the stranger
  ('00000000-0000-0000-0000-0000000007f1', 'a07.club@example.com');   -- clubmate of the teen in a pending club
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values
  ('00000000-0000-0000-0000-0000000007a1', 'aud_stranger', '18+'),
  ('00000000-0000-0000-0000-0000000007b1', 'aud_bea', '18+'),
  ('00000000-0000-0000-0000-0000000007c1', 'aud_mid', '18+'),
  ('00000000-0000-0000-0000-0000000007d1', 'aud_teen', '13-17'),
  ('00000000-0000-0000-0000-0000000007e1', 'aud_blocker', '18+'),
  ('00000000-0000-0000-0000-0000000007f1', 'aud_clubby', '18+');

create table pg_temp.results (name text, failed text);
grant all on pg_temp.results to public;

-- =====================================================================================================================
-- 1. Under 18: an adult who is neither a clubmate (of an approved club) nor a friend of a friend can't ask.
-- =====================================================================================================================
reset role;
insert into public.clubs (name, status) values ('Pending Audit Club', 'pending');
insert into public.club_members (club_id, user_id, role)
  select id, '00000000-0000-0000-0000-0000000007d1'::uuid, 'skater' from public.clubs where name = 'Pending Audit Club'
  union all select id, '00000000-0000-0000-0000-0000000007f1'::uuid, 'skater' from public.clubs where name = 'Pending Audit Club';
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$ begin perform public.ask_friend('aud_teen'); end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007f1');
do $$ begin perform public.ask_friend('aud_teen'); end $$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where to_id = '00000000-0000-0000-0000-0000000007d1') then
    raise exception 'TEST FAILED: an adult stranger, or a member of a club not yet approved, asked a teen';
  end if;
  insert into pg_temp.results values ('teen: stranger and pending-club member refused', null);
end $$;

-- =====================================================================================================================
-- 2. BUG: a paused (closed) account still makes two skaters "friends of friends", so an adult reaches a teen through it.
--    0012: "Closing an account pauses it at once (nothing in it works)"; my_friends already hides paused friends.
-- =====================================================================================================================
reset role;
select public.make_friends('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-0000000007c1');
select public.make_friends('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-0000000007d1');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000007c1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
begin
  if pg_temp.names(public.my_friends(), 'friends') <> '' then raise exception 'setup: paused friend showed'; end if;
  perform public.ask_friend('aud_teen');
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where from_id = '00000000-0000-0000-0000-0000000007a1' and to_id = '00000000-0000-0000-0000-0000000007d1') then
    raise exception 'BUG: an adult reached a 13-17 skater as a "friend of a friend" only through a paused account';
  end if;
end $$;
reset role;
delete from public.friend_requests;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-0000000007c1';
delete from public.friends;

-- =====================================================================================================================
-- 3. BUG: "the same answer whether or not the name exists, may be asked, or blocked you" (0013 ask_friend; LOG
--    2026-11-30 "Find out who uses Skate Lodge by trying names?"; SECURITY 1: a blocked person "is not told").
--    ask_friend answers the same, but my_friends().i_asked, which the page reloads straight after every ask, lists the
--    request only when the name exists, takes requests, and hasn't blocked you.
-- =====================================================================================================================
reset role;
insert into public.blocks (user_id, blocked) values ('00000000-0000-0000-0000-0000000007e1', '00000000-0000-0000-0000-0000000007a1');
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare v jsonb;
begin
  if public.ask_friend('aud_bea') <> '{"ok": true}' or public.ask_friend('aud_nobody_here') <> '{"ok": true}'
     or public.ask_friend('aud_blocker') <> '{"ok": true}' then
    raise exception 'setup: ask answered differently';
  end if;
  v := public.my_friends();
  -- The three asks answered the same; what the stranger can read back afterwards must not tell them apart either.
  if pg_temp.names(v, 'i_asked') = 'aud_bea' then
    raise exception 'BUG: after asking aud_bea, aud_nobody_here and aud_blocker, "You asked" lists only %: a stranger learns which names exist and take requests, and that aud_blocker blocked them', pg_temp.names(v, 'i_asked');
  end if;
end $$;
reset role;
delete from public.friend_requests;
delete from public.blocks;
delete from public.safety_tries;

-- =====================================================================================================================
-- 4. Blocked: can't send a request, can't see a profile, can't scan a code; unblocking leaves nothing behind.
-- =====================================================================================================================
reset role;
select public.make_friends('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-0000000007b1');
insert into public.friend_requests (from_id, to_id) values ('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-0000000007b1');
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$
begin
  if (public.friend_profile('aud_stranger') ->> 'ok')::boolean is not true then raise exception 'setup: friend profile hidden'; end if;
  perform public.block_user('aud_stranger');
  perform public.make_friend_code();
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare c text;
begin
  if (public.friend_profile('aud_bea') ->> 'ok')::boolean then raise exception 'TEST FAILED: a blocked skater still saw the profile'; end if;
  perform public.ask_friend('aud_bea');
  reset role;
  select code into c from public.friend_codes where user_id = '00000000-0000-0000-0000-0000000007b1';
  perform pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
  if (public.use_friend_code(c) ->> 'ok')::boolean then raise exception 'TEST FAILED: a blocked skater scanned the code'; end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.friends where a = '00000000-0000-0000-0000-0000000007a1' or b = '00000000-0000-0000-0000-0000000007a1')
     or exists (select 1 from public.friend_requests where from_id = '00000000-0000-0000-0000-0000000007a1') then
    raise exception 'TEST FAILED: the block left a friendship or a request';
  end if;
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$ begin perform public.unblock_user('aud_stranger'); perform public.answer_request('aud_mid', false); end $$;
reset role;
do $$
begin
  if exists (select 1 from public.blocks) or exists (select 1 from public.friends) or exists (select 1 from public.friend_requests) then
    raise exception 'TEST FAILED: unblocking or declining left stale rows';
  end if;
  insert into pg_temp.results values ('blocked: no request, no profile, no code; unblock leaves nothing', null);
end $$;
delete from public.friend_codes;

-- =====================================================================================================================
-- 5. Daily limit on asking: 20 a Pacific day, and yesterday's count doesn't carry over (the day boundary).
-- =====================================================================================================================
reset role;
delete from public.safety_tries;
insert into public.safety_tries (user_id, day, kind, n)
  values ('00000000-0000-0000-0000-0000000007a1', (now() at time zone 'America/Los_Angeles')::date - 1, 'ask', 20);
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare r jsonb;
begin
  for i in 1..20 loop
    r := public.ask_friend('aud_nobody_' || i);
    if r ->> 'why' = 'limit' then raise exception 'TEST FAILED: yesterday''s asks counted today (refused at %)', i; end if;
  end loop;
  r := public.ask_friend('aud_bea');
  if r ->> 'why' is distinct from 'limit' then raise exception 'TEST FAILED: the 21st ask today went in: %', r; end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where from_id = '00000000-0000-0000-0000-0000000007a1') then
    raise exception 'TEST FAILED: the refused 21st ask still made a request';
  end if;
  insert into pg_temp.results values ('daily ask limit at the day boundary', null);
end $$;
delete from public.safety_tries;

-- =====================================================================================================================
-- 6. Nobody reads another's reports, blocks or friend lists; a club invite code isn't a friend code.
-- =====================================================================================================================
reset role;
select public.make_friends('00000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007c1');
select pg_temp.act_as('00000000-0000-0000-0000-0000000007b1');
do $$ begin perform public.report_account('aud_teen', 'unkind', 'audit note', false); end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare t text;
begin
  foreach t in array array['account_reports', 'blocks', 'friends', 'friend_requests', 'friend_codes', 'safety_tries', 'owner_actions'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'TEST FAILED: a skater read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
  begin
    perform public.review_reports();
    raise exception 'TEST FAILED: a skater read the owner''s review page';
  exception when insufficient_privilege then null;
  end;
  if pg_temp.names(public.my_friends(), 'friends') <> '' then raise exception 'TEST FAILED: saw someone else''s friends'; end if;
  begin
    perform public.is_blocked_between('00000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007c1');
    raise exception 'TEST FAILED: a skater could ask about two other accounts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
insert into public.clubs (name, status) values ('Approved Audit Club', 'approved');
insert into public.club_invites (code, club_id, role, made_by, expires_at)
  select 'CLUBCDE234', id, 'skater', '00000000-0000-0000-0000-0000000007b1', now() + interval '1 day' from public.clubs where name = 'Approved Audit Club';
select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
begin
  if (public.use_friend_code('CLUBCDE234') ->> 'ok')::boolean then raise exception 'TEST FAILED: a club invite worked as a friend code'; end if;
  if (public.use_friend_code('clubcde234') ->> 'ok')::boolean then raise exception 'TEST FAILED: a lower-case code worked'; end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.friends where a = '00000000-0000-0000-0000-0000000007a1' or b = '00000000-0000-0000-0000-0000000007a1') then
    raise exception 'TEST FAILED: a club code made friends';
  end if;
  insert into pg_temp.results values ('reports, blocks, lists out of reach; club code is not a friend code', null);
end $$;

reset role;
select name as passed from pg_temp.results;
