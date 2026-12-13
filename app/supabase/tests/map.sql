-- Tries to break the rink map (0036) in a real Postgres (CI runs it after the other checks): each rule of SECURITY.md
-- section 1 that the map's functions enforce. Made-up emails and names only.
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
end;
$$;
-- "I am here" with a reading taken at the rink's door (20 m accuracy), as the page sends it at a check-in.
create function pg_temp.here(p_rink text, p_audience text, p_status text, p_minutes integer default 60) returns jsonb language sql as $$
  select public.start_presence(p_rink, p_audience, p_status, p_minutes,
    (select r.lat from public.rinks r where r.id = p_rink), (select r.lng from public.rinks r where r.id = p_rink), 20::double precision);
$$;
-- The usernames in a list of people, sorted, for short checks.
create function pg_temp.names(v jsonb) returns text language sql as $$
  select coalesce(string_agg(x ->> 'username', ',' order by x ->> 'username'), '') from jsonb_array_elements(coalesce(v, '[]'::jsonb)) x;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000013a1', 'map.a@example.com'), ('00000000-0000-0000-0000-0000000013b1', 'map.b@example.com'),
  ('00000000-0000-0000-0000-0000000013c1', 'map.c@example.com'), ('00000000-0000-0000-0000-0000000013d1', 'map.d@example.com'),
  ('00000000-0000-0000-0000-0000000013e1', 'map.e@example.com'), ('00000000-0000-0000-0000-0000000013f1', 'map.f@example.com');
update public.kill_switches set enabled = false where name = 'signups';
-- mia and max: adults who will share with each other. noa: an adult stranger who shares with everyone. tia: 13 to 17,
-- mia's friend. kit: mia's friend who never approves sharing. pip: an adult whose account gets paused.
insert into public.profiles (id, username, age_band) values
  ('00000000-0000-0000-0000-0000000013a1', 'mia_map', '18+'), ('00000000-0000-0000-0000-0000000013b1', 'max_map', '18+'),
  ('00000000-0000-0000-0000-0000000013c1', 'noa_map', '18+'), ('00000000-0000-0000-0000-0000000013d1', 'tia_map', '13-17'),
  ('00000000-0000-0000-0000-0000000013e1', 'kit_map', '18+'), ('00000000-0000-0000-0000-0000000013f1', 'pip_map', '18+');
select public.make_friends('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013b1');
select public.make_friends('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013d1');
select public.make_friends('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013e1');

-- ---------- a visitor, and a session without two-step sign-in, can do nothing ----------
select pg_temp.act_as(null);
do $$
begin
  begin
    perform public.rink_map();
    raise exception 'TEST FAILED: a visitor saw the map';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.who_is_here('kent');
    raise exception 'TEST FAILED: a visitor asked who is at a rink';
  exception when insufficient_privilege then null;
  end;
  begin
    perform pg_temp.here('kent', 'everyone', 'skating', 60);
    raise exception 'TEST FAILED: a visitor said "I am here"';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ask_rink_share('mia_map');
    raise exception 'TEST FAILED: a visitor asked to share';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1', 'aal1');
do $$
begin
  begin
    perform public.rink_map();
    raise exception 'TEST FAILED: the map opened without two-step sign-in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.my_rink_sharing();
    raise exception 'TEST FAILED: sharing opened without two-step sign-in';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- the switch: off unless the owner turns it on ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if public.rink_map() <> '{"on": false}' then raise exception 'TEST FAILED: the map answered with its switch off'; end if;
  if public.ask_rink_share('max_map') ->> 'why' is distinct from 'off' then raise exception 'TEST FAILED: asked to share with the map off'; end if;
  if pg_temp.here('kent', 'friends', 'skating', 60) ->> 'why' is distinct from 'off' then raise exception 'TEST FAILED: "I am here" with the map off'; end if;
  if public.who_is_here('kent') <> '[]' then raise exception 'TEST FAILED: who is here answered with the map off'; end if;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'rink_map';
-- "Everyone" has its own switch, off unless turned on ("Friends only for now", the owner, 2026-12-12).
do $$
begin
  if exists (select 1 from public.kill_switches where name = 'rink_map_everyone' and enabled) then
    raise exception 'TEST FAILED: sharing with everyone starts switched on';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if (public.rink_map() -> 'everyone')::boolean is not false then raise exception 'TEST FAILED: the map offered everyone with its switch off'; end if;
  if pg_temp.here('kent', 'everyone', 'skating', 60) ->> 'why' is distinct from 'everyone_off' then
    raise exception 'TEST FAILED: an 18+ chose everyone with its switch off';
  end if;
end;
$$;
reset role;
-- The tests of "everyone" below switch it on first.
update public.kill_switches set enabled = true where name = 'rink_map_everyone';

-- ---------- the tables are closed; only the functions reach them ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  begin
    perform 1 from public.rink_presence;
    raise exception 'TEST FAILED: a skater read the presence table';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.rink_presence (user_id, rink_id, audience, until) values (auth.uid(), 'kent', 'everyone', now() + interval '1 hour');
    raise exception 'TEST FAILED: a skater wrote "I am here" without a check-in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.rink_shares;
    raise exception 'TEST FAILED: a skater read who shares with whom';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.rink_shares (a, b) values ('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013c1');
    raise exception 'TEST FAILED: a skater approved sharing for a stranger';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.map_visible(auth.uid());
    raise exception 'TEST FAILED: a skater called the map''s inner rule';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- sharing is a second yes, both ways, friends only ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if public.ask_rink_share('max_map') <> '{"ok": true}' or public.ask_rink_share('noa_map') <> '{"ok": true}'
     or public.ask_rink_share('no_such_skater') <> '{"ok": true}' or public.ask_rink_share('tia_map') <> '{"ok": true}' then
    raise exception 'TEST FAILED: asking to share answered differently for different names';
  end if;
  if pg_temp.names(public.my_rink_sharing() -> 'i_asked') <> 'max_map,tia_map' then
    raise exception 'TEST FAILED: mia''s asks were %', public.my_rink_sharing() -> 'i_asked';
  end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.rink_share_asks where to_id = '00000000-0000-0000-0000-0000000013c1') then
    raise exception 'TEST FAILED: asked a skater who isn''t a friend to share';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
do $$
declare v jsonb := public.my_rink_sharing();
begin
  if pg_temp.names(v -> 'asked_me') <> 'mia_map' then raise exception 'TEST FAILED: max''s asks were %', v -> 'asked_me'; end if;
  if v::text ~ '13a1|map\.a@' then raise exception 'TEST FAILED: the sharing list showed an id or an email'; end if;
  perform public.answer_rink_share('mia_map', true);
  if pg_temp.names(public.my_rink_sharing() -> 'sharing') <> 'mia_map' then raise exception 'TEST FAILED: saying yes didn''t start sharing'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013d1');
select public.answer_rink_share('mia_map', true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if pg_temp.names(public.my_rink_sharing() -> 'sharing') <> 'max_map,tia_map' then
    raise exception 'TEST FAILED: mia shares with %', public.my_rink_sharing() -> 'sharing';
  end if;
  if public.my_rink_sharing() -> 'presence' <> 'null' then raise exception 'TEST FAILED: presence without "I am here"'; end if;
end;
$$;

-- ---------- "I am here" needs a check-in at that rink in the last 45 minutes ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
declare r jsonb;
begin
  if pg_temp.here('kent', 'friends', 'jumps', 90) ->> 'why' is distinct from 'checkin' then
    raise exception 'TEST FAILED: "I am here" without a check-in';
  end if;
  if (public.check_in('kent') ->> 'ok')::boolean is not true then raise exception 'TEST FAILED: the check-in itself failed'; end if;
  if pg_temp.here('bremerton', 'friends', 'jumps', 90) ->> 'why' is distinct from 'checkin' then
    raise exception 'TEST FAILED: "I am here" at a rink other than the one checked in at';
  end if;
  if pg_temp.here('kent', 'friends', 'typed words', 90) ->> 'why' is distinct from 'status' then
    raise exception 'TEST FAILED: a status not on the menu';
  end if;
  if pg_temp.here('kent', 'the whole town', 'jumps', 90) ->> 'why' is distinct from 'audience' then
    raise exception 'TEST FAILED: an audience not on the list';
  end if;
  -- The server answers "at this rink?" from the phone's one reading. Kent is at 47.38604, -122.25817; Kraken is 36 km away.
  if public.start_presence('kent', 'everyone', 'jumps', 90, 47.70626, -122.32523, 20) ->> 'why' is distinct from 'far' then
    raise exception 'TEST FAILED: a reading at another rink was taken as here';
  end if;
  if public.start_presence('kent', 'everyone', 'jumps', 90, 47.39684, -122.25817, 500) ->> 'why' is distinct from 'far' then
    raise exception 'TEST FAILED: a reading 1.2 km away was taken as here (at most 1 km, however rough)';
  end if;
  if public.start_presence('kent', 'everyone', 'jumps', 90, 47.38604, -122.25817, 900) ->> 'why' is distinct from 'rough' then
    raise exception 'TEST FAILED: a reading rougher than 500 m was used';
  end if;
  if public.start_presence('kent', 'everyone', 'jumps', 90, null, null, null) ->> 'why' is distinct from 'rough'
     or public.start_presence('kent', 'everyone', 'jumps', 90, 'NaN', 'NaN', 'NaN') ->> 'why' is distinct from 'rough' then
    raise exception 'TEST FAILED: "I am here" with no reading';
  end if;
  -- 300 m from the rink with 50 m accuracy is here.
  r := public.start_presence('kent', 'friends', 'jumps', 90, 47.38874, -122.25817, 50);
  if (r ->> 'ok')::boolean is not true then raise exception 'TEST FAILED: "I am here" after a check-in: %', r; end if;
  if (r ->> 'until')::timestamptz > now() + interval '91 minutes' then raise exception 'TEST FAILED: it lasts longer than asked'; end if;
  -- It can't be stretched: while one is on, another can't start.
  if pg_temp.here('kent', 'friends', 'jumps', 180) ->> 'why' is distinct from 'already' then
    raise exception 'TEST FAILED: "I am here" was extended';
  end if;
end;
$$;
reset role;
-- The reading is kept nowhere: no rink map table has a column that could hold one.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public'
             and table_name in ('rink_presence', 'rink_map_limits', 'rink_shares', 'rink_share_asks', 'checkins')
             and column_name ~ 'lat|lng|lon|accura|where|place|coord') then
    raise exception 'TEST FAILED: a rink map table can hold coordinates';
  end if;
  if (select starts from public.rink_map_limits where user_id = '00000000-0000-0000-0000-0000000013a1') <> 1 then
    raise exception 'TEST FAILED: refused starts were counted, or the one that worked wasn''t';
  end if;
end;
$$;
reset role;
-- A check-in 50 minutes ago is too old; 10 minutes ago is fine. A check-in 2.5 hours ago can't give 3 more hours.
insert into public.checkins (user_id, rink_id, at) values ('00000000-0000-0000-0000-0000000013b1', 'kent', now() - interval '50 minutes');
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
do $$
begin
  if pg_temp.here('kent', 'friends', 'spins', 60) ->> 'why' is distinct from 'checkin' then
    raise exception 'TEST FAILED: "I am here" from a check-in 50 minutes old';
  end if;
end;
$$;
reset role;
update public.checkins set at = now() - interval '10 minutes' where user_id = '00000000-0000-0000-0000-0000000013b1';

-- ---------- not sharing sees no one ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
do $$
declare v jsonb := public.rink_map();
begin
  if v -> 'me' <> 'null' or v -> 'people' <> '[]' then raise exception 'TEST FAILED: max saw people without sharing: %', v; end if;
  if public.who_is_here('kent') <> '[]' then raise exception 'TEST FAILED: max saw who is here without sharing'; end if;
  if (v ->> 'friends_sharing')::int <> 1 then raise exception 'TEST FAILED: max shares with % friends, not 1', v ->> 'friends_sharing'; end if;
end;
$$;

-- ---------- the others start sharing ----------
reset role;
insert into public.checkins (user_id, rink_id, at) values
  ('00000000-0000-0000-0000-0000000013c1', 'kraken', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-0000000013d1', 'kent', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-0000000013e1', 'kent', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-0000000013f1', 'kraken', now() - interval '5 minutes');
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
select pg_temp.here('kent', 'friends', 'spins', 60);
select pg_temp.act_as('00000000-0000-0000-0000-0000000013c1');
select pg_temp.here('kraken', 'everyone', 'together', 60);
select pg_temp.act_as('00000000-0000-0000-0000-0000000013e1');
select pg_temp.here('kent', 'friends', 'skating', 60);
select pg_temp.act_as('00000000-0000-0000-0000-0000000013f1');
select pg_temp.here('kraken', 'everyone', 'skating', 60);

-- ---------- under 18: no "everyone", and never sees those who use it ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013d1');
do $$
begin
  if pg_temp.here('kent', 'everyone', 'skating', 60) ->> 'why' is distinct from 'adult' then
    raise exception 'TEST FAILED: a skater under 18 shared with everyone';
  end if;
  if (pg_temp.here('kent', 'friends', 'skating', 60) ->> 'ok')::boolean is not true then
    raise exception 'TEST FAILED: a skater under 18 couldn''t share with approved friends';
  end if;
end;
$$;

-- ---------- sharing with friends: approved friends only ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
declare v jsonb := public.rink_map();
begin
  if pg_temp.names(v -> 'people') <> 'max_map,tia_map' then
    raise exception 'TEST FAILED: sharing with friends, mia saw %', pg_temp.names(v -> 'people');
  end if;
  if exists (select 1 from jsonb_array_elements(v -> 'people') x where not (x ->> 'friend')::boolean) then
    raise exception 'TEST FAILED: someone not an approved friend was shown';
  end if;
  if exists (select 1 from jsonb_array_elements(v -> 'people') x
             where (select array_agg(k order by k) from jsonb_object_keys(x) k) <> array['colour', 'friend', 'rink', 'status', 'username']) then
    raise exception 'TEST FAILED: a person carried more than rink, username, colour, status and friend: %', v -> 'people';
  end if;
  if v::text ~ '0000-0000|@example|until.*until' then raise exception 'TEST FAILED: the map showed an id, an email or someone else''s end time'; end if;
  if v -> 'me' ->> 'rink' <> 'kent' or v -> 'me' ->> 'audience' <> 'friends' then raise exception 'TEST FAILED: mia''s own presence was %', v -> 'me'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013e1');
do $$
begin
  if public.rink_map() -> 'people' <> '[]' then raise exception 'TEST FAILED: a friend who never approved sharing saw someone'; end if;
end;
$$;

-- ---------- "everyone" switched off: friends only ----------
-- Switching it off ends every "I am here" shared with everyone, and nobody is seen through "everyone", even a row forced
-- to it. Approved friends still see each other.
reset role;
create temp table saved_everyone as select * from public.rink_presence where audience = 'everyone';
update public.kill_switches set enabled = false where name = 'rink_map_everyone';
do $$
begin
  if (select count(*) from saved_everyone) < 2 then raise exception 'TEST FAILED: nobody was sharing with everyone to begin with'; end if;
  if exists (select 1 from public.rink_presence where audience = 'everyone') then
    raise exception 'TEST FAILED: "everyone" outlived its switch going off';
  end if;
  if not exists (select 1 from public.rink_presence where user_id = '00000000-0000-0000-0000-0000000013a1' and audience = 'friends') then
    raise exception 'TEST FAILED: switching off everyone ended sharing with friends';
  end if;
end;
$$;
insert into public.rink_presence select * from saved_everyone;
update public.rink_presence set audience = 'everyone' where user_id = '00000000-0000-0000-0000-0000000013a1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
declare v jsonb := public.rink_map();
begin
  if (v -> 'everyone')::boolean is not false then raise exception 'TEST FAILED: everyone offered while off'; end if;
  if pg_temp.names(v -> 'people') <> 'max_map,tia_map' then
    raise exception 'TEST FAILED: with everyone off, an 18+ saw % (approved friends only)', pg_temp.names(v -> 'people');
  end if;
  if public.who_is_here('kraken') <> '[]' then raise exception 'TEST FAILED: strangers at a rink with everyone off'; end if;
  if pg_temp.here('kent', 'everyone', 'jumps', 60) ->> 'why' is distinct from 'everyone_off' then
    raise exception 'TEST FAILED: everyone chosen with its switch off';
  end if;
end;
$$;
reset role;
update public.rink_presence set audience = 'friends' where user_id = '00000000-0000-0000-0000-0000000013a1';
update public.kill_switches set enabled = true where name = 'rink_map_everyone';
delete from public.rink_presence where user_id in (select user_id from saved_everyone);
insert into public.rink_presence select * from saved_everyone;
drop table saved_everyone;

-- ---------- sharing with everyone, 18 and over: every rink ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
select public.end_presence();
select pg_temp.here('kent', 'everyone', 'jumps', 60);
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') <> 'max_map,noa_map,pip_map,tia_map' then
    raise exception 'TEST FAILED: sharing with everyone, mia saw %', pg_temp.names(public.rink_map() -> 'people');
  end if;
  if pg_temp.names(public.who_is_here('kraken')) <> 'noa_map,pip_map' then
    raise exception 'TEST FAILED: who is at kraken for mia: %', public.who_is_here('kraken');
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013c1');
do $$
begin
  -- noa sees the others sharing with everyone, never max (friends only), kit (friends only) or tia (under 18).
  if pg_temp.names(public.rink_map() -> 'people') <> 'mia_map,pip_map' then
    raise exception 'TEST FAILED: noa saw %', pg_temp.names(public.rink_map() -> 'people');
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013d1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') <> 'mia_map' or public.who_is_here('kraken') <> '[]' then
    raise exception 'TEST FAILED: the skater under 18 saw %', pg_temp.names(public.rink_map() -> 'people');
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
do $$
begin
  if public.who_is_here('kraken') <> '[]' then raise exception 'TEST FAILED: sharing with friends showed strangers at another rink'; end if;
end;
$$;
-- Someone of 18 and over sharing with everyone, and a skater under 18 who somehow had "everyone" kept (it can't be made
-- through the functions), is still never shown.
reset role;
update public.rink_presence set audience = 'everyone' where user_id = '00000000-0000-0000-0000-0000000013d1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013c1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') ~ 'tia_map' then raise exception 'TEST FAILED: a skater under 18 was shown to everyone'; end if;
end;
$$;
-- And that skater, with "everyone" forced on their own row, still sees no strangers: only mia, a friend who shares.
select pg_temp.act_as('00000000-0000-0000-0000-0000000013d1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') <> 'mia_map' then
    raise exception 'TEST FAILED: an under-18 with "everyone" forced saw %', pg_temp.names(public.rink_map() -> 'people');
  end if;
  if public.who_is_here('kraken') <> '[]' then
    raise exception 'TEST FAILED: an under-18 with "everyone" forced saw strangers at a rink: %', public.who_is_here('kraken');
  end if;
  if pg_temp.names(public.who_is_here('kent')) ~ 'max_map|kit_map|noa_map|pip_map' then
    raise exception 'TEST FAILED: an under-18 saw someone not sharing with them: %', public.who_is_here('kent');
  end if;
end;
$$;
reset role;
update public.rink_presence set audience = 'friends' where user_id = '00000000-0000-0000-0000-0000000013d1';

-- ---------- a status from the menu ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013c1');
do $$
begin
  if public.set_map_status('anything I like') ->> 'why' is distinct from 'status' then raise exception 'TEST FAILED: a typed status'; end if;
  if (public.set_map_status('coach') ->> 'ok')::boolean is not true then raise exception 'TEST FAILED: a status from the menu'; end if;
end;
$$;

-- ---------- a paused account is refused, and never shown ----------
reset role;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000013f1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013f1');
do $$
begin
  begin
    perform public.rink_map();
    raise exception 'TEST FAILED: a paused account saw the map';
  exception when insufficient_privilege then null;
  end;
  begin
    perform pg_temp.here('kraken', 'everyone', 'skating', 60);
    raise exception 'TEST FAILED: a paused account said "I am here"';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') ~ 'pip_map' then raise exception 'TEST FAILED: a paused account was shown'; end if;
end;
$$;

-- ---------- blocked, either way, is never seen ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013c1');
select public.block_user('mia_map');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') ~ 'mia_map' then raise exception 'TEST FAILED: noa still saw mia after blocking her'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') ~ 'noa_map' or pg_temp.names(public.who_is_here('kraken')) ~ 'noa_map' then
    raise exception 'TEST FAILED: mia still saw noa, who blocked her';
  end if;
end;
$$;
-- A block between approved friends ends the friendship, and the sharing with it.
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
select public.block_user('mia_map');
reset role;
do $$
begin
  if exists (select 1 from public.rink_shares where a = '00000000-0000-0000-0000-0000000013a1' and b = '00000000-0000-0000-0000-0000000013b1') then
    raise exception 'TEST FAILED: sharing outlived a block';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') ~ 'max_map' then raise exception 'TEST FAILED: mia still saw max, who blocked her'; end if;
end;
$$;

-- ---------- ending sharing: at once, and silently ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000013d1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') <> 'mia_map' then raise exception 'TEST FAILED: tia should still see mia here'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if public.end_rink_share('tia_map') <> '{"ok": true}' then raise exception 'TEST FAILED: ending sharing'; end if;
  if pg_temp.names(public.rink_map() -> 'people') ~ 'tia_map' then raise exception 'TEST FAILED: mia still saw tia after ending'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013d1');
do $$
declare v jsonb := public.my_rink_sharing();
begin
  if v -> 'sharing' <> '[]' or v -> 'asked_me' <> '[]' or v -> 'i_asked' <> '[]' then
    raise exception 'TEST FAILED: tia''s sharing after mia ended it: %', v;
  end if;
  if public.rink_map() -> 'people' <> '[]' then raise exception 'TEST FAILED: tia still saw mia after mia ended sharing'; end if;
end;
$$;
-- Removing a friend ends sharing too.
select pg_temp.act_as('00000000-0000-0000-0000-0000000013e1');
select public.ask_rink_share('mia_map');
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
select public.ask_rink_share('kit_map');
select public.remove_friend('kit_map');
reset role;
do $$
begin
  if exists (select 1 from public.rink_shares where b = '00000000-0000-0000-0000-0000000013e1' or a = '00000000-0000-0000-0000-0000000013e1')
     or exists (select 1 from public.rink_share_asks where from_id = '00000000-0000-0000-0000-0000000013e1' or to_id = '00000000-0000-0000-0000-0000000013e1') then
    raise exception 'TEST FAILED: sharing outlived a friendship';
  end if;
end;
$$;
-- Becoming friends again doesn't bring sharing back: it is a new yes, both ways.
select public.make_friends('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013e1');
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
declare v jsonb := public.my_rink_sharing();
begin
  if pg_temp.names(v -> 'sharing') ~ 'kit_map' or pg_temp.names(v -> 'asked_me') ~ 'kit_map' or pg_temp.names(v -> 'i_asked') ~ 'kit_map' then
    raise exception 'TEST FAILED: becoming friends again brought sharing back: %', v;
  end if;
end;
$$;
-- And sharing can't be written for two skaters who aren't friends, even by the database owner.
reset role;
do $$
begin
  begin
    insert into public.rink_shares (a, b) values ('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013c1');
    raise exception 'TEST FAILED: sharing without a friendship';
  exception when foreign_key_violation then null;
  end;
end;
$$;
reset role;

-- ---------- "I am here" ends by itself, and with End now ----------
reset role;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-0000000013f1';
delete from public.blocks where blocked = '00000000-0000-0000-0000-0000000013a1';
update public.rink_presence set until = now() - interval '1 second' where user_id = '00000000-0000-0000-0000-0000000013f1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if pg_temp.names(public.rink_map() -> 'people') ~ 'pip_map' then raise exception 'TEST FAILED: an ended "I am here" was shown'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.rink_presence where user_id = '00000000-0000-0000-0000-0000000013f1') then
    raise exception 'TEST FAILED: an ended "I am here" was kept';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  -- Separate statements: a stable function in the same statement as End now would still read the row before it.
  if public.end_presence() <> '{"ok": true}' then raise exception 'TEST FAILED: End now'; end if;
end;
$$;
do $$
begin
  if public.my_rink_sharing() -> 'presence' <> 'null' then raise exception 'TEST FAILED: End now kept the presence'; end if;
  if public.rink_map() -> 'people' <> '[]' then raise exception 'TEST FAILED: mia still saw people after End now'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.rink_presence where user_id = '00000000-0000-0000-0000-0000000013a1') then
    raise exception 'TEST FAILED: End now kept the row';
  end if;
end;
$$;
-- And never more than 3 hours after the check-in: from a check-in 40 minutes old, asking for 3 hours gives 2 hours 20.
update public.checkins set at = now() - interval '40 minutes' where user_id = '00000000-0000-0000-0000-0000000013a1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
declare
  r jsonb := pg_temp.here('kent', 'friends', 'skating', 180);
  checked timestamptz;
begin
  if (r ->> 'ok')::boolean is not true then raise exception 'TEST FAILED: the third start of the day was refused: %', r; end if;
  checked := now() - interval '40 minutes';
  if (r ->> 'until')::timestamptz > checked + interval '3 hours' then raise exception 'TEST FAILED: it ran past 3 hours from the check-in: %', r; end if;
  -- At most 3 starts a day: End now, then a fourth is refused.
  perform public.end_presence();
  if pg_temp.here('kent', 'friends', 'skating', 60) ->> 'why' is distinct from 'day' then
    raise exception 'TEST FAILED: a fourth start in a day';
  end if;
end;
$$;

-- ---------- at most 4 hours of "everyone" a day ----------
reset role;
update public.rink_map_limits set everyone_minutes = 200 where user_id = '00000000-0000-0000-0000-0000000013b1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013b1');
do $$
declare r jsonb;
begin
  perform public.end_presence();
  r := pg_temp.here('kent', 'everyone', 'jumps', 180);
  if (r ->> 'ok')::boolean is not true then raise exception 'TEST FAILED: everyone with 40 minutes left: %', r; end if;
  if (r ->> 'until')::timestamptz > now() + interval '41 minutes' then raise exception 'TEST FAILED: everyone ran past 4 hours today: %', r; end if;
  perform public.end_presence();
  if pg_temp.here('kent', 'everyone', 'jumps', 60) ->> 'why' is distinct from 'everyone_day' then
    raise exception 'TEST FAILED: a fifth hour of everyone';
  end if;
  if (public.my_rink_sharing() -> 'today' ->> 'everyone_minutes')::int < 240 then
    raise exception 'TEST FAILED: the minutes used weren''t counted: %', public.my_rink_sharing() -> 'today';
  end if;
end;
$$;

-- ---------- looking at the map: at most 60 looks in 10 minutes ----------
reset role;
update public.rink_map_limits set looks = 58, window_start = now() where user_id = '00000000-0000-0000-0000-0000000013e1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013e1');
do $$
begin
  if public.rink_map() ? 'why' then raise exception 'TEST FAILED: the 59th look was refused'; end if;
  if public.who_is_here('kent') ? 'why' then raise exception 'TEST FAILED: the 60th look was refused'; end if;
  if public.rink_map() ->> 'why' is distinct from 'limit' or public.who_is_here('kent') ->> 'why' is distinct from 'limit' then
    raise exception 'TEST FAILED: a 61st look in 10 minutes';
  end if;
  if public.rink_map() ? 'people' then raise exception 'TEST FAILED: a refused look still showed people'; end if;
end;
$$;
reset role;
update public.rink_map_limits set window_start = now() - interval '11 minutes' where user_id = '00000000-0000-0000-0000-0000000013e1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013e1');
do $$
begin
  if public.rink_map() ? 'why' then raise exception 'TEST FAILED: looks didn''t come back after 10 minutes'; end if;
end;
$$;
reset role;

-- ---------- a deleted account takes everything with it ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000013c1';
do $$
begin
  if exists (select 1 from public.rink_presence where user_id = '00000000-0000-0000-0000-0000000013c1')
     or exists (select 1 from public.rink_share_asks where from_id = '00000000-0000-0000-0000-0000000013c1' or to_id = '00000000-0000-0000-0000-0000000013c1')
     or exists (select 1 from public.rink_shares where a = '00000000-0000-0000-0000-0000000013c1' or b = '00000000-0000-0000-0000-0000000013c1') then
    raise exception 'TEST FAILED: a deleted account left something on the map';
  end if;
end;
$$;

-- ---------- with the switch off again, ending still works ----------
update public.kill_switches set enabled = false where name = 'rink_map';
-- Switching off ended every "I am here", so switching back on brings nobody back.
do $$
begin
  if exists (select 1 from public.rink_presence) then raise exception 'TEST FAILED: "I am here" outlived the switch going off'; end if;
end;
$$;
update public.kill_switches set enabled = true where name = 'rink_map';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if public.rink_map() -> 'me' <> 'null' then raise exception 'TEST FAILED: "I am here" came back with the switch'; end if;
end;
$$;
reset role;
update public.kill_switches set enabled = false where name = 'rink_map';
-- Back to how the project ships: "everyone" off.
update public.kill_switches set enabled = false where name = 'rink_map_everyone';
select pg_temp.act_as('00000000-0000-0000-0000-0000000013a1');
do $$
begin
  if public.rink_map() <> '{"on": false}' then raise exception 'TEST FAILED: the map answered after being switched off'; end if;
  if public.end_presence() <> '{"ok": true}' or public.end_rink_share('tia_map') <> '{"ok": true}' then
    raise exception 'TEST FAILED: ending didn''t work with the switch off';
  end if;
end;
$$;
reset role;
