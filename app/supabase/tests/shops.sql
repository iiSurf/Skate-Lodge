-- Tries to break shop suggestions (0031) in a real Postgres: only skaters with a rink's stamp suggest and confirm, a
-- suggestion goes live only when someone else confirms it, nothing about who is ever shown, nowhere to type an address,
-- and "This is wrong" hides it. Made-up emails, names and shops.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
create function pg_temp.say(r jsonb, want boolean, what text) returns void language plpgsql as $$
begin
  if coalesce((r ->> 'ok')::boolean, false) <> want then raise exception 'TEST FAILED: %: %', what, r; end if;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000da1', 'shops.a@example.com'), ('00000000-0000-0000-0000-000000000db1', 'shops.b@example.com'),
  ('00000000-0000-0000-0000-000000000dc1', 'shops.c@example.com'), ('00000000-0000-0000-0000-000000000dd1', 'shops.d@example.com'),
  ('00000000-0000-0000-0000-000000000de1', 'shops.e@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000da1', 'ada_edges', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000db1', 'ben_blades', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000dc1', 'cy_checker', '13-17', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000dd1', 'dot_nostamp', '18+', now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000000de1', 'eve_elsewhere', '18+', now() - interval '20 days');
-- A, B and C have Kent's stamp (visits on two days, more than a week ago). E has only Bremerton's. D has none.
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select u::uuid, 'kent', current_date - 10, 2 from unnest(array[
  '00000000-0000-0000-0000-000000000da1', '00000000-0000-0000-0000-000000000db1', '00000000-0000-0000-0000-000000000dc1']) u;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values ('00000000-0000-0000-0000-000000000de1', 'bremerton', current_date - 10, 2);
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps
  where user_id::text like '00000000-0000-0000-0000-000000000d%' on conflict do nothing;

-- ---------- suggesting ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1');
do $$
begin
  perform pg_temp.say(public.suggest_shop('Edgewise Test Works', 'kent', true, array['sharpening', 'fitting'], 'https://edgewise.example.com/sharpening'), true, 'a good suggestion');
  -- Nowhere to put a way to reach someone, and only the choices on the list.
  perform pg_temp.say(public.suggest_shop('Call 253 555 0199', 'kent', true, array['sharpening']), false, 'a phone number in the name');
  perform pg_temp.say(public.suggest_shop('me@example.com', 'kent', true, array['sharpening']), false, 'an email in the name');
  perform pg_temp.say(public.suggest_shop('www.example.com', 'kent', true, array['sharpening']), false, 'a link in the name');
  perform pg_temp.say(public.suggest_shop('Kims garage 12 Elm St', 'kent', false, array['sharpening']), false, 'a street address in the name');
  perform pg_temp.say(public.suggest_shop('Edges 400 Main Street', 'kent', false, array['sharpening']), false, 'a street address, spelled out');
  perform pg_temp.say(public.suggest_shop(E'Good \u202eemaN', 'kent', true, array['sharpening']), false, 'a character that flips the text');
  perform pg_temp.say(public.suggest_shop(E'Good\u200bName', 'kent', true, array['sharpening']), false, 'a hidden character');
  perform pg_temp.say(public.suggest_shop('Good Name', 'kent', true, array['sharpening'], 'https://10.0.0.1/sharp'), false, 'a link to an address made of numbers');
  perform pg_temp.say(public.suggest_shop('Good Name', 'kent', true, array['tattoos']), false, 'a service not on the list');
  perform pg_temp.say(public.suggest_shop('Good Name', 'kent', true, '{}'), false, 'no service');
  perform pg_temp.say(public.suggest_shop('Good Name', 'kent', true, array['sharpening'], 'http://example.com'), false, 'a link that isn''t https');
  perform pg_temp.say(public.suggest_shop('Good Name', 'kent', true, array['sharpening'], 'javascript:alert(1)'), false, 'a script for a link');
  perform pg_temp.say(public.suggest_shop('Good Name', 'kent', true, array['sharpening'], 'https://example.com/?next=evil'), false, 'a link with a query');
  perform pg_temp.say(public.suggest_shop('Good Name', 'nowhere', true, array['sharpening']), false, 'a rink not on the list');
  perform pg_temp.say(public.suggest_shop('x', 'kent', true, array['sharpening']), false, 'a name too short');
  perform pg_temp.say(public.suggest_shop('edgewise test works', 'kent', false, array['sharpening']), false, 'the same name twice');
  -- Not at a rink whose stamp you don't have.
  perform pg_temp.say(public.suggest_shop('Other Shop', 'bremerton', true, array['sharpening']), false, 'a rink without the stamp');
  -- The table can't be read or written directly.
  begin
    perform 1 from public.shop_suggestions;
    raise exception 'TEST FAILED: suggestions read directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.shop_suggestions (name, rink_id, at_rink, services, status) values ('Sneaky', 'kent', true, array['sharpening'], 'live');
    raise exception 'TEST FAILED: a suggestion written straight in as live';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- No stamp anywhere: no suggesting, nothing waiting to see.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000dd1');
do $$
begin
  perform pg_temp.say(public.suggest_shop('Any Shop', 'kent', true, array['sharpening']), false, 'a skater with no stamp');
  if jsonb_array_length(public.shops_waiting()) <> 0 then raise exception 'TEST FAILED: a skater without the stamp saw what''s waiting'; end if;
end;
$$;

-- Not live yet: anyone (even with no account) sees nothing.
reset role;
set role anon;
do $$
begin
  if jsonb_array_length(public.shops_live() -> 'shops') <> 0 then raise exception 'TEST FAILED: a suggestion was live before anyone confirmed it'; end if;
  begin
    perform public.shops_waiting();
    raise exception 'TEST FAILED: no account could see what''s waiting';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- confirming ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1');
do $$
declare
  w jsonb := public.shops_waiting();
begin
  if jsonb_array_length(w) <> 1 or not (w -> 0 ->> 'mine')::boolean then raise exception 'TEST FAILED: my own suggestion wasn''t shown as mine: %', w; end if;
  perform pg_temp.say(public.confirm_shop(w -> 0 ->> 'id'), false, 'confirming my own suggestion');
end;
$$;
reset role;
select set_config('test.shop_id', (select 's-' || max(id) from public.shop_suggestions), false);
select pg_temp.act_as('00000000-0000-0000-0000-000000000de1');
do $$
begin
  if jsonb_array_length(public.shops_waiting()) <> 0 then raise exception 'TEST FAILED: a skater from another rink saw Kent''s suggestions'; end if;
  perform pg_temp.say(public.confirm_shop(current_setting('test.shop_id')), false, 'confirming at a rink without the stamp');
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000db1');
do $$
declare
  w jsonb := public.shops_waiting();
begin
  if jsonb_array_length(w) <> 1 or (w -> 0 ->> 'mine')::boolean then raise exception 'TEST FAILED: B didn''t see A''s suggestion to confirm'; end if;
  if w::text ~* 'by_user|confirmed|ada_edges|0da1' then raise exception 'TEST FAILED: who suggested it was shown'; end if;
  perform pg_temp.say(public.confirm_shop(w -> 0 ->> 'id'), true, 'a second skater confirming');
  perform pg_temp.say(public.confirm_shop(w -> 0 ->> 'id'), false, 'confirming twice');
  perform pg_temp.say(public.confirm_shop('s-1; drop table public.rinks'), false, 'a made-up id');
end;
$$;

reset role;
set role anon;
do $$
declare
  live jsonb := public.shops_live();
begin
  if jsonb_array_length(live -> 'shops') <> 1 then raise exception 'TEST FAILED: the confirmed shop isn''t live'; end if;
  if (select array_agg(k order by k) from jsonb_object_keys(live -> 'shops' -> 0) k) is distinct from array['atRink', 'id', 'name', 'rink', 'services', 'site'] then
    raise exception 'TEST FAILED: a live shop carried more than its own facts: %', live;
  end if;
end;
$$;

-- ---------- this is wrong ----------
reset role;
-- A coach of an approved club hides a live one at once; before that, two skaters' reports only count.
insert into public.clubs (name, status) values ('Shops Test FSC', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, '00000000-0000-0000-0000-000000000dd1', 'coach' from public.clubs c where c.name = 'Shops Test FSC';
select pg_temp.act_as('00000000-0000-0000-0000-000000000dc1');
do $$
declare
  id text := public.shops_live() -> 'shops' -> 0 ->> 'id';
begin
  if (public.report_shop(id) ->> 'done') <> 'counted' then raise exception 'TEST FAILED: one report hid a live shop'; end if;
  perform pg_temp.say(public.report_shop(id), true, 'reporting twice is fine and still one');
  -- A listed shop is checked against its own rink, kept in the database, never one the caller names.
  perform pg_temp.say(public.report_shop('l-not-on-the-list'), false, 'a listed shop that isn''t on the list');
  perform pg_temp.say(public.report_shop('l-play-it-again-lynnwood'), false, 'a listed shop near a rink without the stamp');
  perform pg_temp.say(public.report_shop('l-kent-pro-shop'), true, 'a listed shop at your rink');
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.shop_reports where shop like 's-%') <> 1 then raise exception 'TEST FAILED: a report counted twice'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000dd1');
do $$
declare
  id text := public.shops_live() -> 'shops' -> 0 ->> 'id';
begin
  if (public.report_shop(id) ->> 'done') <> 'hidden' then raise exception 'TEST FAILED: a coach''s report didn''t hide it'; end if;
  if jsonb_array_length(public.shops_live() -> 'shops') <> 0 then raise exception 'TEST FAILED: a hidden shop stayed live'; end if;
  -- A coach's report hides one the app lists, too.
  perform pg_temp.say(public.report_shop('l-breakaway'), true, 'a coach reporting a listed shop');
  if not (public.shops_live() -> 'hidden') ? 'l-breakaway' then raise exception 'TEST FAILED: a coach''s report didn''t hide a listed shop'; end if;
  if (public.shops_live() -> 'hidden') ? 'l-kent-pro-shop' then raise exception 'TEST FAILED: one skater''s report hid a listed shop'; end if;
end;
$$;

-- A waiting suggestion turned down by two skaters with the stamp; and your own, taken back.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000db1');
select pg_temp.say(public.suggest_shop('Second Test Shop', 'kent', false, array['sharpening', 'while_you_skate']), true, 'B suggests one');
select pg_temp.say(public.suggest_shop('Third Test Shop', 'kent', true, array['heat_moulding']), true, 'B suggests another');
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1');
do $$
declare
  w jsonb := public.shops_waiting();
  second text := (select x ->> 'id' from jsonb_array_elements(w) x where x ->> 'name' = 'Second Test Shop');
begin
  if (public.report_shop(second) ->> 'done') <> 'counted' then raise exception 'TEST FAILED: one skater turned a waiting suggestion down alone'; end if;
  perform set_config('test.second', second, false);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000dc1');
do $$
begin
  if (public.report_shop(current_setting('test.second')) ->> 'done') <> 'declined' then raise exception 'TEST FAILED: two skaters didn''t turn a waiting suggestion down'; end if;
  perform pg_temp.say(public.confirm_shop(current_setting('test.second')), false, 'confirming one turned down');
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000db1');
do $$
declare
  third text := (select x ->> 'id' from jsonb_array_elements(public.shops_waiting()) x where x ->> 'name' = 'Third Test Shop');
begin
  if (public.report_shop(third) ->> 'done') <> 'declined' then raise exception 'TEST FAILED: my own suggestion wasn''t taken back'; end if;
  -- 5 a day at most.
  perform pg_temp.say(public.suggest_shop('Shop Four', 'kent', true, array['sharpening']), true, 'the third today');
  perform pg_temp.say(public.suggest_shop('Shop Five', 'kent', true, array['sharpening']), true, 'the fourth today');
  perform pg_temp.say(public.suggest_shop('Shop Six', 'kent', true, array['sharpening']), true, 'the fifth today');
  perform pg_temp.say(public.suggest_shop('Shop Seven', 'kent', true, array['sharpening']), false, 'the sixth today');
end;
$$;

-- A suggestion nobody answered in 60 days drops off, and its name can be suggested again.
reset role;
insert into public.shop_suggestions (name, rink_id, at_rink, services, by_user, created_at)
  values ('Old Waiting Shop', 'kent', true, array['sharpening'], '00000000-0000-0000-0000-000000000db1', now() - interval '61 days');
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1');
select pg_temp.say(public.suggest_shop('Old Waiting Shop', 'kent', true, array['sharpening']), true, 'a name held only by an old suggestion');
reset role;
do $$
begin
  if (select count(*) from public.shop_suggestions where name = 'Old Waiting Shop' and status = 'declined') <> 1 then
    raise exception 'TEST FAILED: a 61-day-old suggestion was still waiting';
  end if;
end;
$$;

-- The four shops added later (0078) can be reported like the first four, by someone with that rink's stamp and no one else.
do $$
begin
  if (select count(*) from public.listed_shops where (id, rink_id) in (('l-sprinker-sharpening', 'sprinker'), ('l-icelink', 'lynnwood'), ('l-northwest-skates', 'snoking-snoqualmie'), ('l-highland', 'olympicview'))) <> 4 then
    raise exception 'TEST FAILED: Sprinker, ICELINK, Northwest Skates or Highland is missing, or at the wrong rink';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1');
select pg_temp.say(public.report_shop('l-icelink'), false, 'reporting a Lynnwood shop without its stamp');
reset role;

-- The off switch: nothing suggested shows, no report hides anything, and nothing new can be suggested.
update public.kill_switches set enabled = false where name = 'shop_suggestions';
set role anon;
do $$
begin
  if public.shops_live() <> '{"shops": [], "hidden": []}'::jsonb then raise exception 'TEST FAILED: suggested shops showed with the switch off'; end if;
end;
$$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1');
select pg_temp.say(public.suggest_shop('Switch Off Shop', 'kent', true, array['sharpening']), false, 'suggesting with the switch off');
select pg_temp.say(public.report_shop('l-kent-pro-shop'), false, 'reporting with the switch off');
reset role;
update public.kill_switches set enabled = true where name = 'shop_suggestions';

-- Not before two-step sign-in.
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-000000000da1', 'aal1');
do $$
begin
  perform public.suggest_shop('Any Shop', 'kent', true, array['sharpening']);
  raise exception 'TEST FAILED: a suggestion without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
reset role;
