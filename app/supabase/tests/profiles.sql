-- Tries to break profiles in a real Postgres (CI runs it after the friends checks). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000006a1', 'prof.a@example.com'), ('00000000-0000-0000-0000-0000000006b1', 'prof.b@example.com'),
  ('00000000-0000-0000-0000-0000000006c1', 'prof.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000006a1', 'pia_pivot', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000006b1', 'quinn_quad', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000006c1', 'ray_rocker', '18+', now() - interval '2 days');
select public.make_friends('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006b1');
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values ('00000000-0000-0000-0000-0000000006b1', 'kent', current_date, 1);

-- ---------- choosing: our own pictures only, and only what's unlocked ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000006a1');
do $$
declare v jsonb;
begin
  if (public.set_profile(p_picture => 'selfie') ->> 'ok')::boolean then raise exception 'TEST FAILED: a picture that isn''t ours was saved'; end if;
  if (public.set_profile(p_picture => 'https://example.com/me.jpg') ->> 'ok')::boolean then raise exception 'TEST FAILED: an address was saved as a picture'; end if;
  if not (public.set_profile(p_picture => 'pond') ->> 'ok')::boolean then raise exception 'TEST FAILED: one of our pictures was refused'; end if;
  if (public.set_profile(p_charm => 'skate') ->> 'ok')::boolean then raise exception 'TEST FAILED: a level-2 charm at level 1'; end if;
  if (public.set_profile(p_charm => 'bunny') ->> 'ok')::boolean then raise exception 'TEST FAILED: the bunny before its badge'; end if;
  if (public.set_profile(p_ring => '#9fd3f5') ->> 'ok')::boolean then raise exception 'TEST FAILED: a level-2 ring colour at level 1'; end if;
  if (public.set_profile(p_charm => 'dragon') ->> 'ok')::boolean then raise exception 'TEST FAILED: a charm that doesn''t exist'; end if;
  v := public.my_look();
  if v ->> 'picture' <> 'pond' or jsonb_array_length(v -> 'charms') <> 0 or (v ->> 'level')::int <> 1 then raise exception 'TEST FAILED: my look was %', v; end if;
  begin
    update public.profiles set charm = 'moon' where id = auth.uid();
    raise exception 'TEST FAILED: a skater set a charm by hand';
  exception when insufficient_privilege then null;
  end;
end;
$$;
-- A first session earns the bunny.
insert into public.practice_sessions (id, date, minutes, saved_at) values ('p1', (now() at time zone 'America/Los_Angeles')::date, 30, now());
insert into public.practice_entries (session_id, position, skill_id, stars) values ('p1', 0, 'spin', 3);
do $$
begin
  if not (public.my_look() -> 'charms' ? 'bunny') then raise exception 'TEST FAILED: the first session didn''t unlock the bunny: %', public.my_look(); end if;
  if not (public.set_profile(p_charm => 'bunny') ->> 'ok')::boolean then raise exception 'TEST FAILED: an unlocked charm was refused'; end if;
  perform public.set_profile(p_charm => 'none');
end;
$$;
-- In its own statement, after the change above.
do $$
begin
  if public.my_look() ->> 'charm' is not null then raise exception 'TEST FAILED: none didn''t clear'; end if;
  perform public.set_profile(p_charm => 'bunny');
end;
$$;

-- ---------- looking: friends only, the same answer for anyone else ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000006b1');
do $$
declare v jsonb := public.friend_profile('pia_pivot');
begin
  if not (v ->> 'ok')::boolean or v ->> 'picture' <> 'pond' or v ->> 'charm' <> 'bunny' or (v ->> 'badge_count')::int < 1 then raise exception 'TEST FAILED: a friend''s profile was %', v; end if;
  if v::text ~ '6a1|prof\.a@|kent|created' then raise exception 'TEST FAILED: the profile showed an id, an email or a rink'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000006a1');
do $$
begin
  if (public.friend_profile('quinn_quad') ->> 'stamps')::int <> 1 then raise exception 'TEST FAILED: stamps weren''t a count'; end if;
  if public.friend_profile('quinn_quad')::text ~ 'kent' then raise exception 'TEST FAILED: a friend''s rink showed'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000006c1');
do $$
begin
  if public.friend_profile('pia_pivot') <> '{"ok": false}' or public.friend_profile('no_such_skater') <> '{"ok": false}' or public.friend_profile('ray_rocker') <> '{"ok": false}' then
    raise exception 'TEST FAILED: a stranger, a missing name and yourself didn''t all get the same answer';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000006b1');
select public.block_user('pia_pivot');
select pg_temp.act_as('00000000-0000-0000-0000-0000000006a1');
do $$
begin
  if public.friend_profile('quinn_quad') <> '{"ok": false}' then raise exception 'TEST FAILED: a profile showed after a block'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

select 'all profile checks passed' as result;
