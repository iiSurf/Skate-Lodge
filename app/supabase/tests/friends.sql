-- Tries to break friends in a real Postgres (CI runs it after the other checks). Made-up emails and names only.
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
-- Names of one skater's friends, asked-me and I-asked lists, for short checks.
create function pg_temp.names(v jsonb, k text) returns text language sql as $$
  select coalesce(string_agg(x ->> 'username', ',' order by x ->> 'username'), '') from jsonb_array_elements(v -> k) x;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000005a1', 'friend.a@example.com'), ('00000000-0000-0000-0000-0000000005b1', 'friend.b@example.com'),
  ('00000000-0000-0000-0000-0000000005c1', 'friend.c@example.com'), ('00000000-0000-0000-0000-0000000005d1', 'friend.d@example.com'),
  ('00000000-0000-0000-0000-0000000005e1', 'friend.e@example.com'), ('00000000-0000-0000-0000-0000000005f1', 'friend.f@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values
  ('00000000-0000-0000-0000-0000000005a1', 'ann_axel', '18+'), ('00000000-0000-0000-0000-0000000005b1', 'ben_biel', '18+'),
  ('00000000-0000-0000-0000-0000000005c1', 'cal_camel', '18+'), ('00000000-0000-0000-0000-0000000005d1', 'dot_teen', '13-17'),
  ('00000000-0000-0000-0000-0000000005e1', 'eve_edge', '18+'), ('00000000-0000-0000-0000-0000000005f1', 'fay_flip', '18+');
-- Cal and the teen are friends already (as if by a code), so Ann becomes a friend of a friend once she and Cal are.
select public.make_friends('00000000-0000-0000-0000-0000000005c1', '00000000-0000-0000-0000-0000000005d1');

-- ---------- a visitor can do nothing ----------
select pg_temp.act_as(null);
do $$
begin
  begin
    perform public.ask_friend('ben_biel');
    raise exception 'TEST FAILED: a visitor could ask';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.use_friend_code('ABCDEFGH23');
    raise exception 'TEST FAILED: a visitor could use a code';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- asking by username ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1');
do $$
begin
  if public.ask_friend('ben_biel') <> '{"ok": true}' or public.ask_friend('no_such_skater') <> '{"ok": true}'
     or public.ask_friend('ann_axel') <> '{"ok": true}' or public.ask_friend('dot_teen') <> '{"ok": true}' then
    raise exception 'TEST FAILED: asking answered differently for different names';
  end if;
  begin
    perform 1 from public.friend_requests;
    raise exception 'TEST FAILED: a skater could read the requests table';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005b1');
do $$
declare v jsonb := public.my_friends();
begin
  if pg_temp.names(v, 'asked_me') <> 'ann_axel' then raise exception 'TEST FAILED: Ben''s requests were %', v -> 'asked_me'; end if;
  if v::text ~ '5a1|friend\.a@' then raise exception 'TEST FAILED: the list showed an id or an email'; end if;
  perform public.answer_request('ann_axel', true);
  if pg_temp.names(public.my_friends(), 'friends') <> 'ann_axel' then raise exception 'TEST FAILED: accepting didn''t make friends'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where to_id = '00000000-0000-0000-0000-0000000005d1') then
    raise exception 'TEST FAILED: an adult who isn''t a friend of a friend asked a teen';
  end if;
  if exists (select 1 from public.friend_requests where from_id = to_id) then raise exception 'TEST FAILED: asked themselves'; end if;
end;
$$;

-- ---------- who may ask; under 18, friends of friends only ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000005e1');
select public.set_who_may_ask('nobody');
select pg_temp.act_as('00000000-0000-0000-0000-0000000005d1');
do $$
begin
  perform public.set_who_may_ask('anyone');
  if (select who_may_ask from public.profiles where id = auth.uid()) <> 'fof' then raise exception 'TEST FAILED: a teen chose "anyone"'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1');
select public.ask_friend('eve_edge');
select public.ask_friend('cal_camel');
select pg_temp.act_as('00000000-0000-0000-0000-0000000005c1');
select public.answer_request('ann_axel', true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1');
select public.ask_friend('dot_teen');
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where to_id = '00000000-0000-0000-0000-0000000005e1') then raise exception 'TEST FAILED: asked someone who chose nobody'; end if;
  if not exists (select 1 from public.friend_requests where from_id = '00000000-0000-0000-0000-0000000005a1' and to_id = '00000000-0000-0000-0000-0000000005d1') then
    raise exception 'TEST FAILED: a friend of a friend couldn''t ask a teen';
  end if;
end;
$$;

-- ---------- asking both ways makes friends; the daily limit ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000005f1');
select public.ask_friend('ann_axel');
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1');
do $$
declare r jsonb;
begin
  perform public.ask_friend('fay_flip');
  if pg_temp.names(public.my_friends(), 'friends') <> 'ben_biel,cal_camel,fay_flip' then raise exception 'TEST FAILED: friends were %', public.my_friends() -> 'friends'; end if;
  -- Ann has asked 8 times today; 12 more make 20.
  for k in 1..12 loop
    r := public.ask_friend('no_such_' || k);
  end loop;
  r := public.ask_friend('one_too_many');
  if r ->> 'why' is distinct from 'limit' then raise exception 'TEST FAILED: the 21st ask in a day went in (%)', r; end if;
end;
$$;

-- ---------- codes: in person, at any age, once, for 10 minutes ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000005d1');
create temp table code_made as select public.make_friend_code() ->> 'code' as code;
grant select on code_made to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005e1');
do $$
declare c text := (select code from code_made); r jsonb;
begin
  if c !~ '^[A-HJ-NP-Z2-9]{10}$' then raise exception 'TEST FAILED: a code looked like %', c; end if;
  r := public.use_friend_code(c);
  if not (r ->> 'ok')::boolean or r ->> 'username' <> 'dot_teen' then raise exception 'TEST FAILED: an adult couldn''t use a teen''s shown code: %', r; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005f1');
do $$
declare c text := (select code from code_made); r jsonb;
begin
  r := public.use_friend_code(c);
  if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a code worked twice'; end if;
  r := public.use_friend_code('<script>');
  if (r ->> 'ok')::boolean or r ->> 'why' <> 'code' then raise exception 'TEST FAILED: a bad code answered %', r; end if;
  r := public.make_friend_code();
  if (public.use_friend_code(r ->> 'code') ->> 'why') <> 'own' then raise exception 'TEST FAILED: own code used'; end if;
end;
$$;
reset role;
update public.friend_codes set expires_at = now() - interval '1 second';
create temp table old_code as select code from public.friend_codes limit 1;
grant select on old_code to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005b1');
do $$
begin
  if (select count(*) from old_code) <> 1 then raise exception 'TEST FAILED: no code to try'; end if;
  if (public.use_friend_code((select code from old_code)) ->> 'ok')::boolean then raise exception 'TEST FAILED: an old code worked'; end if;
  begin
    perform 1 from public.friend_codes;
    raise exception 'TEST FAILED: a skater could read the codes table';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- blocks end friendships and stop new ones ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1');
select public.block_user('ben_biel');
create temp table ann_code as select public.make_friend_code() ->> 'code' as code;
grant select on ann_code to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005b1');
do $$
begin
  if pg_temp.names(public.my_friends(), 'friends') <> '' then raise exception 'TEST FAILED: blocking didn''t end the friendship'; end if;
  perform public.ask_friend('ann_axel');
  if (public.use_friend_code((select code from ann_code)) ->> 'ok')::boolean then raise exception 'TEST FAILED: a blocked skater used a code'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.friend_requests where from_id = '00000000-0000-0000-0000-0000000005b1') then raise exception 'TEST FAILED: a blocked skater sent a request'; end if;
  update public.profiles set closed_at = now() where username = 'fay_flip';
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1');
do $$
begin
  if pg_temp.names(public.my_friends(), 'friends') <> 'cal_camel' then raise exception 'TEST FAILED: a paused friend still showed: %', public.my_friends() -> 'friends'; end if;
  perform public.remove_friend('cal_camel');
  if pg_temp.names(public.my_friends(), 'friends') <> '' then raise exception 'TEST FAILED: remove didn''t'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

select 'all friends checks passed' as result;
