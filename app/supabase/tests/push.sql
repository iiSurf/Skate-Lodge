-- Checks lock-screen alerts (0020) in a real Postgres: a phone saves only a push service's address and only for itself,
-- nobody signed in can read phones or ask what's due, and the server's claim sends each alert once, one push per skater,
-- never old ones, never past the daily cap, never with the switch off. CI runs it after the ice tests. Made-up names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
-- A push address and keys of the right shape (made up).
create function pg_temp.addr(n integer) returns text language sql as $$ select 'https://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds' || n $$;
create function pg_temp.p256() returns text language sql as $$ select 'B' || repeat('A', 86) $$;
create function pg_temp.auth() returns text language sql as $$ select repeat('Q', 22) $$;
create function pg_temp.due() returns jsonb language plpgsql as $$
declare out jsonb;
begin
  perform set_config('role', 'service_role', false);
  out := public.push_due();
  reset role;
  return out;
end;
$$;
create function pg_temp.has(j jsonb, n integer) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(j) x where x ->> 'endpoint' = pg_temp.addr(n)) $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000931', 'push.a@example.com'), ('00000000-0000-0000-0000-000000000932', 'push.b@example.com'),
  ('00000000-0000-0000-0000-000000000933', 'push.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000931', 'pu_pam_pivot', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000932', 'pu_ben_bauer', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000933', 'pu_cy_camel', '13-17', now() - interval '20 days');
-- Whatever the ice tests left unsent is sent, so this file starts clean.
select pg_temp.due();

-- 1. Only a push service's address, in the right shape, and only for yourself.
select pg_temp.act_as('00000000-0000-0000-0000-000000000931');
do $$
begin
  if (public.save_phone('https://evil.example.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds1', pg_temp.p256(), pg_temp.auth()) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: saved an address that isn''t a push service';
  end if;
  if (public.save_phone('http://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds1', pg_temp.p256(), pg_temp.auth()) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: saved an http address';
  end if;
  if (public.save_phone('https://web.push.apple.com.evil.example.com/QGuQyavXutnMH6bTMkM', pg_temp.p256(), pg_temp.auth()) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: saved a look-alike address';
  end if;
  if (public.save_phone(pg_temp.addr(1), 'short', pg_temp.auth()) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: saved a key of the wrong shape';
  end if;
  if not (public.save_phone(pg_temp.addr(1), pg_temp.p256(), pg_temp.auth()) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: a real-shaped address was refused';
  end if;
  if not (public.phone_saved(pg_temp.addr(1)) ->> 'saved')::boolean then raise exception 'TEST FAILED: the phone isn''t saved'; end if;
  -- Six phones: the oldest goes.
  for i in 2..6 loop perform public.save_phone(pg_temp.addr(i), pg_temp.p256(), pg_temp.auth()); end loop;
  if (public.phone_saved(pg_temp.addr(1)) ->> 'saved')::boolean then raise exception 'TEST FAILED: more than 5 phones kept'; end if;
  if not (public.phone_saved(pg_temp.addr(6)) ->> 'saved')::boolean then raise exception 'TEST FAILED: the newest phone went'; end if;
  begin
    perform 1 from public.push_phones;
    raise exception 'TEST FAILED: a skater read the phones table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.push_due();
    raise exception 'TEST FAILED: a skater asked what''s due';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.forget_dead_phone(pg_temp.addr(6));
    raise exception 'TEST FAILED: a skater forgot a phone through the server''s function';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- 2. B can't see A's phone; saving the same address moves it to B (the phone is B's now); forgetting is only your own.
select pg_temp.act_as('00000000-0000-0000-0000-000000000932');
do $$
begin
  perform public.forget_phone(pg_temp.addr(5));
  perform public.save_phone(pg_temp.addr(6), pg_temp.p256(), pg_temp.auth());
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000931');
do $$
begin
  if not (public.phone_saved(pg_temp.addr(5)) ->> 'saved')::boolean then raise exception 'TEST FAILED: B forgot A''s phone'; end if;
  if (public.phone_saved(pg_temp.addr(6)) ->> 'saved')::boolean then raise exception 'TEST FAILED: the phone stayed with A after B signed in on it'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000933');
select public.save_phone(pg_temp.addr(7), pg_temp.p256(), pg_temp.auth());
reset role;

-- 3. What's due: one push per skater with a phone, once.
insert into public.schedule_alerts (user_id, change_id, what)
select u::uuid, (select min(id) from public.session_changes), w from unnest(array[
  '00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000932', '00000000-0000-0000-0000-000000000933']) u,
  unnest(array['live', 'undone']) w
on conflict do nothing;
do $$
declare j jsonb := pg_temp.due();
begin
  if not pg_temp.has(j, 5) or not pg_temp.has(j, 6) or not pg_temp.has(j, 7) then raise exception 'TEST FAILED: a phone wasn''t sent to: %', j; end if;
  if (select count(*) from jsonb_array_elements(j) x where x ->> 'endpoint' = pg_temp.addr(5)) <> 1 then raise exception 'TEST FAILED: two alerts made two pushes to one phone'; end if;
  if jsonb_array_length(pg_temp.due()) <> 0 then raise exception 'TEST FAILED: the same alerts were sent twice'; end if;
end;
$$;

-- 4. Never alerts more than a day old.
update public.schedule_alerts set pushed_at = null, at = now() - interval '2 days' where user_id = '00000000-0000-0000-0000-000000000931';
do $$
begin
  if pg_temp.has(pg_temp.due(), 5) then raise exception 'TEST FAILED: an old alert was pushed'; end if;
  if exists (select 1 from public.schedule_alerts where user_id = '00000000-0000-0000-0000-000000000931' and pushed_at is null) then
    raise exception 'TEST FAILED: an old alert was left to pile up';
  end if;
end;
$$;

-- 5. At most 10 a day: the 10th goes, the 11th doesn't.
update public.push_sends set n = 9 where user_id = '00000000-0000-0000-0000-000000000932';
update public.schedule_alerts set pushed_at = null, at = now() where user_id = '00000000-0000-0000-0000-000000000932';
do $$
begin
  if not pg_temp.has(pg_temp.due(), 6) then raise exception 'TEST FAILED: the 10th push of the day didn''t go'; end if;
end;
$$;
update public.schedule_alerts set pushed_at = null, at = now() where user_id = '00000000-0000-0000-0000-000000000932';
do $$
begin
  if pg_temp.has(pg_temp.due(), 6) then raise exception 'TEST FAILED: an 11th push in a day'; end if;
end;
$$;

-- 6. The switch off: nothing sent, nothing saved, and what was due doesn't pile up for later.
update public.kill_switches set enabled = false where name = 'push';
update public.schedule_alerts set pushed_at = null, at = now() where user_id = '00000000-0000-0000-0000-000000000933';
do $$
begin
  if jsonb_array_length(pg_temp.due()) <> 0 then raise exception 'TEST FAILED: sent with the switch off'; end if;
  perform pg_temp.act_as('00000000-0000-0000-0000-000000000931');
  if (public.save_phone(pg_temp.addr(8), pg_temp.p256(), pg_temp.auth()) ->> 'ok')::boolean then raise exception 'TEST FAILED: saved a phone with the switch off'; end if;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'push';
do $$
begin
  if pg_temp.has(pg_temp.due(), 7) then raise exception 'TEST FAILED: alerts from while the switch was off went out when it came on'; end if;
end;
$$;

-- 7. A gone phone is forgotten, and a closed account's phones get nothing.
select pg_temp.due();
set role service_role;
select public.forget_dead_phone(pg_temp.addr(7));
reset role;
do $$
begin
  if exists (select 1 from public.push_phones where endpoint = pg_temp.addr(7)) then raise exception 'TEST FAILED: a gone phone stayed'; end if;
end;
$$;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-000000000931';
update public.schedule_alerts set pushed_at = null, at = now() where user_id = '00000000-0000-0000-0000-000000000931';
do $$
begin
  if pg_temp.has(pg_temp.due(), 5) then raise exception 'TEST FAILED: a closed account''s phone got a push'; end if;
end;
$$;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-000000000931';

-- 8. Visitors and accounts that aren't ready can't save a phone or ring; ringing flushes at most every 5 seconds.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000934', 'push.d@example.com');
do $$
begin
  perform set_config('role', 'anon', false);
  begin
    perform public.save_phone(pg_temp.addr(9), pg_temp.p256(), pg_temp.auth());
    raise exception 'TEST FAILED: a visitor saved a phone';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.push_ring();
    raise exception 'TEST FAILED: a visitor rang';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act_as('00000000-0000-0000-0000-000000000934');
  begin
    perform public.save_phone(pg_temp.addr(9), pg_temp.p256(), pg_temp.auth());
    raise exception 'TEST FAILED: an account with no profile saved a phone';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.push_ring();
    raise exception 'TEST FAILED: an account with no profile rang';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
update public.push_rings set last_ring = '-infinity';
select pg_temp.act_as('00000000-0000-0000-0000-000000000932');
do $$
begin
  if not public.push_ring() then raise exception 'TEST FAILED: the first ring didn''t flush'; end if;
  if public.push_ring() then raise exception 'TEST FAILED: a second ring within 5 seconds flushed'; end if;
end;
$$;

-- 9. "Sign out everywhere" forgets only your own phones.
select public.forget_all_phones();
reset role;
do $$
begin
  if exists (select 1 from public.push_phones where user_id = '00000000-0000-0000-0000-000000000932') then raise exception 'TEST FAILED: B''s phones stayed'; end if;
  if not exists (select 1 from public.push_phones where user_id = '00000000-0000-0000-0000-000000000931') then raise exception 'TEST FAILED: B forgot A''s phones'; end if;
end;
$$;

select 'all push checks passed' as result;
