-- The level road to 50, Double XP, trophies earned again and again, buddies and sticker packs (0080). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000080' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000080' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
create function pg_temp.badge(b text) returns jsonb language sql as $$ select x from jsonb_array_elements(public.my_badges()) x where x ->> 'id' = b $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(x), 'lr.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), n, '18+', now() - interval '40 days' from (values ('a1','ada_lr'),('a2','ben_lr'),('a3','cal_lr'),('a4','dee_lr'),('a5','eli_lr'),('a6','fay_lr')) v(x, n);

-- ---------- levels ----------
select pg_temp.want(public.level_xp(2) = 100 and public.level_xp(15) = 5950 and public.level_xp(25) = 16200 and public.level_xp(26) = 17500 and public.level_xp(50) = 48700, 'what each level takes');
select pg_temp.want(bool_and((public.progress_state(pg_temp.id('a1'), array[(pg_temp.today(), 'page', 'x', public.level_xp(n) + 7, '{}'::jsonb, true)::public.xp_item])
    @> jsonb_build_object('level', n, 'into', 7, 'need', public.level_xp(n + 1) - public.level_xp(n)))), 'the same levels in your progress') from generate_series(1, 60) n;
select pg_temp.want((public.progress_state(pg_temp.id('a1'), array[(pg_temp.today(), 'page', 'x', public.level_xp(30) - 1, '{}'::jsonb, true)::public.xp_item]) ->> 'level')::integer = 29, 'one XP short is one level short');
select pg_temp.want((select array_agg(distinct l.level order by l.level) from public.level_rewards l) = (select array_agg(n::smallint) from generate_series(2, 50) n where n not in (22)), 'every level but 22, which gives an outfit');
select pg_temp.want((select count(*) from public.level_rewards where kind = 'buddy') = 20 and (select array_agg(level::integer order by level) from public.level_rewards where kind = 'token') = array[5,10,15,20,25,30,35,40,45,50], 'twenty buddies, and Double XP every fifth level');

-- ---------- minutes in the app ----------
select pg_temp.act_as('a1');
select pg_temp.want(public.minute_in_app() = '{"ok": true, "minutes": 1}'::jsonb and public.minute_in_app() = '{"ok": true, "minutes": 1}'::jsonb, 'asked twice at once, it counts one');
select pg_temp.want((pg_temp.badge('time-5') ->> 'progress')::integer = 0, 'no trophy yet');
reset role;
create function pg_temp.spend(who text, n integer) returns void language plpgsql as $$
begin
  for i in 1..n loop
    update public.app_time set at = now() - interval '61 seconds' where user_id = pg_temp.id(who);
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2')::text, false);
    perform public.minute_in_app();
  end loop;
end;
$$;
select pg_temp.spend('a1', 30);
select pg_temp.want(t.minutes = 25 and t.five = 1 and t.ten = 1 and t.twenty_five = 1 and t.first_twenty_five = pg_temp.today() and t.tenth_twenty_five is null, 'half an hour is 25 minutes, and one of each') from public.app_time t where t.user_id = pg_temp.id('a1');
-- Ten days of it: the snowman.
do $$ begin
  for i in 1..9 loop
    update public.app_time set day = day - 1 where user_id = pg_temp.id('a1');
    perform pg_temp.spend('a1', 25);
  end loop;
end $$;
select pg_temp.want(t.five = 10 and t.ten = 10 and t.twenty_five = 10 and t.tenth_twenty_five = pg_temp.today(), 'ten days of 25 minutes') from public.app_time t where t.user_id = pg_temp.id('a1');
select pg_temp.act_as('a1');
select pg_temp.want((pg_temp.badge('time-25') ->> 'times')::integer = 10 and pg_temp.badge('time-25') ->> 'earned' is not null, '25 minutes, ten times');
select pg_temp.want(pg_temp.badge('first-session') -> 'times' = 'null'::jsonb, 'a once only trophy has no count');
select pg_temp.want(jsonb_path_exists(public.my_extras(), '$.buddies[*] ? (@.id == "snowman" && @.hatched == false)'), 'the snowman is waiting in its egg');

-- Only for them: a friend, and a clubmate who isn't a friend, see no trophy for time in the app, and no count that moves with it (the review, 2026-12-25).
reset role;
insert into public.friends (a, b) values (least(pg_temp.id('a1'), pg_temp.id('a4')), greatest(pg_temp.id('a1'), pg_temp.id('a4')));
insert into public.clubs (name, status) values ('Level Road Club', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, pg_temp.id(x), 'skater' from public.clubs c, unnest(array['a1', 'a3']) x where c.name = 'Level Road Club';
do $$ declare who text; r jsonb; begin
  foreach who in array array['a3', 'a4'] loop
    perform pg_temp.act_as(who);
    r := public.friend_profile('ada_lr');
    perform pg_temp.want((r ->> 'ok')::boolean and r ->> 'badge_count' = '0' and r -> 'badges' = '[]'::jsonb and r::text not like '%time-%', who || ' sees nothing about time in the app');
  end loop;
end $$;
reset role;
delete from public.clubs where name = 'Level Road Club';
delete from public.friends where pg_temp.id('a1') in (a, b);

-- Ten warm ups in one day, or on days to come, hatch nothing; ten different days do.
insert into public.warmups (user_id, done, updated_at) select pg_temp.id('a3'), jsonb_agg(jsonb_build_object('date', d, 'kind', 'warm', 'routine', 'r1', 'sec', 1)), now()
  from (select '2099-12-31'::date as d from generate_series(1, 10) union all select pg_temp.today() from generate_series(1, 10) union all select pg_temp.today() - g from generate_series(1, 8) g) x;
select pg_temp.want(not exists (select 1 from public.buddy_days(pg_temp.id('a3'), '{}', '{"levels": []}'::jsonb) b where b.id = 'axolotl'), 'nine days is not ten');
update public.warmups set done = done || jsonb_build_object('date', pg_temp.today() - 20, 'kind', 'warm', 'routine', 'r1', 'sec', 1) where user_id = pg_temp.id('a3');
select pg_temp.want(exists (select 1 from public.buddy_days(pg_temp.id('a3'), '{}', '{"levels": []}'::jsonb) b where b.id = 'axolotl' and b.day = pg_temp.today()), 'ten days is, on the tenth');

-- ---------- trophies earned again and again ----------
reset role;
-- Four days, a long session and a shorter one each, as they'd be had the phone sent them that day.
set session_replication_role = replica;
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at) select pg_temp.id('a2'), 's' || i || m, pg_temp.today() - i, m, now(), now() - make_interval(days => i) from generate_series(0, 3) i, unnest(array[95, 60]) m;
set session_replication_role = origin;
insert into public.warmups (user_id, done, updated_at) values (pg_temp.id('a2'), jsonb_build_array(
  jsonb_build_object('date', pg_temp.today(), 'kind', 'warm', 'routine', 'r1', 'sec', 300), jsonb_build_object('date', pg_temp.today(), 'kind', 'warm', 'routine', 'r2', 'sec', 300),
  jsonb_build_object('date', pg_temp.today() - 1, 'kind', 'cool', 'routine', 'r1', 'sec', 300), jsonb_build_object('date', pg_temp.today() - 9, 'kind', 'warm', 'routine', 'r1', 'sec', 300)), now());
select pg_temp.act_as('a2');
select pg_temp.want((pg_temp.badge('long-90') ->> 'times')::integer = 4, 'four sessions of 90 minutes');
select pg_temp.want((pg_temp.badge('warm-1') ->> 'times')::integer = 1, 'warmed up first on one day you skated: a cool down, a second go and a day off the ice don''t count');
select pg_temp.want((pg_temp.badge('double-1') ->> 'times')::integer = 0 and pg_temp.badge('double-1') ->> 'earned' is null, 'no Double XP day yet');

-- ---------- Double XP ----------
reset role;
create function pg_temp.claim(who text, items public.xp_item[]) returns text[] language plpgsql as $$
begin
  perform public.claim_double(pg_temp.id(who), items, public.progress_state(pg_temp.id(who), items));
  return (select coalesce(array_agg(split_part(key, ':', 1) || ':' || split_part(key, ':', 2) order by key), '{}') from public.double_earned where user_id = pg_temp.id(who) and key not like 'saturday:%');
end;
$$;
-- The first Saturday of the month, for everyone who was here.
select pg_temp.claim('a3', '{}');
select pg_temp.want((select count(*) from public.double_earned where user_id = pg_temp.id('a3')) = (case when s between pg_temp.today() - 14 and pg_temp.today() then 1 else 0 end), 'the first Saturday, for two weeks after it')
  from (select d::date as s from generate_series(date_trunc('month', pg_temp.today()), date_trunc('month', pg_temp.today()) + interval '6 days', interval '1 day') d where extract(dow from d) = 6) x;
delete from public.double_earned where user_id = pg_temp.id('a3');
update public.profiles set created_at = now() + interval '1 day' where id = pg_temp.id('a3');
select pg_temp.want(pg_temp.claim('a3', array[(pg_temp.today() - 20, 'page', 'x', 1500, '{}'::jsonb, true)::public.xp_item]) = '{}', 'level 5 reached three weeks ago is too late');
select pg_temp.want(pg_temp.claim('a3', array[(pg_temp.today() - 20, 'page', 'x', 699, '{}'::jsonb, true), (pg_temp.today(), 'page', 'y', 1, '{}'::jsonb, true)]::public.xp_item[]) = array['level:5'], 'level 5 reached today gives one');
select pg_temp.want(pg_temp.claim('a3', array[(pg_temp.today() - 20, 'page', 'x', 699, '{}'::jsonb, true), (pg_temp.today(), 'page', 'y', 1, '{}'::jsonb, true)]::public.xp_item[]) = array['level:5'], 'and only one');
-- Rinks: three a week, three held, and one that doesn't count.
select pg_temp.want(cardinality(pg_temp.claim('a3', array[(pg_temp.today(), 'stamp', 'kent', 40, '{}'::jsonb, true), (pg_temp.today(), 'stamp', 'bremerton', 40, '{}'::jsonb, false), (pg_temp.today(), 'stamp', 'kraken', 40, '{}'::jsonb, true),
  (pg_temp.today(), 'stamp', 'sprinker', 40, '{}'::jsonb, true)]::public.xp_item[])) = 3, 'three in one week and no more');
select pg_temp.want(not exists (select 1 from public.double_earned where user_id = pg_temp.id('a3') and key = 'rink:bremerton'), 'a stamp that doesn''t count gives none');
select pg_temp.want(public.double_held(pg_temp.id('a3')) = 3 and public.double_this_week(pg_temp.id('a3')) = 3, 'three held');
update public.double_earned set at = now() - interval '9 days' where user_id = pg_temp.id('a3');
select pg_temp.want(cardinality(pg_temp.claim('a3', array[(pg_temp.today(), 'stamp', 'everett', 40, '{}'::jsonb, true)::public.xp_item])) = 3, 'with three held, a new week gives no more');
select pg_temp.act_as('a3');
select pg_temp.want((public.my_fresh_ice() ->> 'held')::integer = 3 and public.my_fresh_ice() -> 'got' = '[]'::jsonb, 'the page says three, none of them this week');
select pg_temp.want((public.use_fresh_ice(pg_temp.today()) ->> 'ok')::boolean, 'one used');
select pg_temp.want((public.my_fresh_ice() ->> 'held')::integer = 2 and (public.my_progress() ->> 'fresh_today')::boolean, 'one used on today');
select pg_temp.want(not (public.use_fresh_ice(pg_temp.today()) ->> 'ok')::boolean, 'not twice');
select pg_temp.want((public.my_fresh_ice() ->> 'held')::integer = 2, 'a day is doubled once');
select pg_temp.want((pg_temp.badge('double-1') ->> 'times')::integer = 1, 'and the trophy for it');
reset role;
select pg_temp.want(cardinality(pg_temp.claim('a3', array[(pg_temp.today(), 'stamp', 'everett', 40, '{}'::jsonb, true)::public.xp_item])) = 4, 'one used leaves room for one more');
select pg_temp.act_as('a3');
select pg_temp.want(public.my_fresh_ice() -> 'got' = '["rink"]'::jsonb, 'and says which way gave it');
-- Homework: only when the whole week's is done.
reset role;
insert into public.homework (coach, student, skill_id, week) select pg_temp.id('a5'), pg_temp.id('a4'), s, date_trunc('week', pg_temp.today())::date from unnest(array['basic-1.march', 'basic-1.two-foot-hop']) s;
update public.profiles set created_at = now() + interval '1 day' where id = pg_temp.id('a4');
select pg_temp.want(pg_temp.claim('a4', array(select (pg_temp.today(), 'homework', min(h.id)::text, 15, '{}'::jsonb, true)::public.xp_item from public.homework h where h.student = pg_temp.id('a4'))) = '{}', 'half the homework');
select pg_temp.want(pg_temp.claim('a4', array(select (pg_temp.today(), 'homework', h.id::text, 15, '{}'::jsonb, true)::public.xp_item from public.homework h where h.student = pg_temp.id('a4'))) = array['homework:' || to_char(date_trunc('week', pg_temp.today()), 'YYYY-MM-DD')], 'all of it');
-- Finishing your week, by the page's own door.
select pg_temp.act_as('a2');
select public.my_progress();
reset role;
select pg_temp.want((select count(*) from public.double_earned where user_id = pg_temp.id('a2') and key like 'week:%') >= 1, 'a finished week gives one');
select pg_temp.act_as('a2');
select pg_temp.want(jsonb_path_exists(public.my_inbox(), '$.items[*] ? (@.title == "You earned Double XP" && @.detail == "You finished your week")') , 'and the inbox says so');

-- ---------- buddies, trails and moves ----------
select pg_temp.act_as('a2');
select pg_temp.want((r ->> 'level')::integer = (public.my_progress() ->> 'level')::integer and (r ->> 'level')::integer between 5 and 9 and r -> 'buddy' = 'null'::jsonb, 'a few days in') from (select public.my_extras() r) x;
select pg_temp.want(jsonb_path_exists(public.my_extras(), '$.buddies[*] ? (@.id == "penguin" && @.hatched == false)') and not jsonb_path_exists(public.my_extras(), '$.buddies[*] ? (@.id == "dragon")'), 'the penguin is in its egg, and no dragon');
select pg_temp.want(jsonb_path_exists(public.my_inbox(), '$.items[*] ? (@.key == "egg:penguin")'), 'the inbox says an egg is waiting');
select pg_temp.want(public.hatch_buddy(x) = '{"ok": false}'::jsonb, 'no egg to open: ' || coalesce(left(x, 12), 'null')) from unnest(array['dragon', 'axolotl', 'nobody', '', repeat('penguin', 9000), null]) x;
select pg_temp.want(public.hatch_buddy('penguin') = '{"ok": true, "new": true}'::jsonb and public.hatch_buddy('penguin') = '{"ok": true, "new": false}'::jsonb, 'an egg opens once');
select pg_temp.want(not jsonb_path_exists(public.my_inbox(), '$.items[*] ? (@.key == "egg:penguin")') and jsonb_path_exists(public.my_extras(), '$.buddies[*] ? (@.id == "penguin" && @.hatched == true)'), 'and it''s gone from the inbox');
select pg_temp.want((public.pick_extra('buddy', 'penguin') ->> 'ok')::boolean, 'picked');
select pg_temp.want(public.my_extras() ->> 'buddy' = 'penguin', 'it skates with you');
select pg_temp.want((public.pick_extra('buddy', 'bunny') ->> 'ok')::boolean, 'another');
select pg_temp.want(jsonb_path_exists(public.my_extras(), '$.buddies[*] ? (@.id == "bunny" && @.hatched == true)'), 'picking one opens its egg too');
select pg_temp.want(not (public.pick_extra(k, v) ->> 'ok')::boolean, 'not yours, or not a thing: ' || coalesce(k, 'null') || ' ' || coalesce(left(v, 12), 'null'))
  from (values ('buddy', 'dragon'), ('trail', 'aurora'), ('move', 'axel'), ('trail', 'penguin'), ('colour', '#a33b72'), ('hatched', 'x'), (null, 'penguin'), ('buddy', repeat('x', 100000)), ('buddy', ''), ('buddy', '<b>')) v(k, v);
select pg_temp.want(public.my_extras() ->> 'buddy' = 'bunny' and public.my_extras() -> 'trail' = 'null'::jsonb and public.my_extras() -> 'move' = 'null'::jsonb, 'and none of them changed a thing');
select pg_temp.want((public.pick_extra('buddy', null) ->> 'ok')::boolean, 'put away');
select pg_temp.want(public.my_extras() -> 'buddy' = 'null'::jsonb, 'and nobody, if you like');
select public.pick_extra('buddy', 'penguin');
-- Nothing here can be written around the functions.
do $$ begin update public.profiles set buddy = 'dragon' where id = auth.uid(); raise exception 'TEST FAILED: the profile was written to'; exception when insufficient_privilege then null; end $$;
do $$ declare t text; begin foreach t in array array['app_time', 'double_earned'] loop
  begin execute format('select 1 from public.%I', t); raise exception 'TEST FAILED: % is readable', t; exception when insufficient_privilege then null; end;
end loop; end $$;

-- ---------- friends on the road, and their stickers ----------
reset role;
insert into public.friends (a, b) values (least(pg_temp.id('a2'), pg_temp.id('a5')), greatest(pg_temp.id('a2'), pg_temp.id('a5')));
select pg_temp.act_as('a5');
select pg_temp.want((f ->> 'level')::integer between 5 and 9 and f ->> 'buddy' = 'penguin' and not f ? 'hatched' and not f ? 'minutes', 'a friend''s level and buddy, and no more') from (select x as f from jsonb_array_elements(public.my_friends() -> 'friends') x where x ->> 'username' = 'ben_lr') y;
select pg_temp.want(public.visit_pond('ben_lr') ->> 'buddy' = 'penguin', 'and it''s on their pond');
select pg_temp.want(not (public.leave_sticker('ben_lr', 'snowman') ->> 'ok')::boolean and not (public.leave_sticker('ben_lr', 'nope') ->> 'ok')::boolean and (public.leave_sticker('ben_lr', 'star') ->> 'ok')::boolean, 'a pack you don''t have is refused');
select pg_temp.act_as('a2');
select pg_temp.want((public.leave_sticker('eli_lr', 'snowman') ->> 'ok')::boolean and not (public.leave_sticker('eli_lr', 'aurora') ->> 'ok')::boolean, 'level 4''s pack is yours at level 5, level 18''s isn''t');
-- The kept level is a visit behind: the pack works all the same (0081).
reset role;
select set_config('t.lv', (select level_now::text from public.profiles where id = pg_temp.id('a2')), false);
update public.profiles set level_now = 1 where id = pg_temp.id('a2');
select pg_temp.act_as('a2');
select pg_temp.want((public.leave_sticker('eli_lr', 'snowman') ->> 'ok')::boolean and not (public.leave_sticker('eli_lr', 'aurora') ->> 'ok')::boolean, 'just unlocked, it works at once');
reset role;
update public.profiles set level_now = current_setting('t.lv')::integer where id = pg_temp.id('a2');
select pg_temp.act_as('a2');
reset role;
select pg_temp.want(bool_and(public.sticker_pack(s) = 'all' or exists (select 1 from public.level_rewards r where r.kind = 'stickers' and r.value = public.sticker_pack(s))), 'every sticker is in a pack a level gives')
  from (select (regexp_matches(pg_get_constraintdef(c.oid), '''([a-z]+)''', 'g'))[1] as s from pg_catalog.pg_constraint c where c.conname = 'pond_stickers_sticker_check') x;
insert into public.blocks (user_id, blocked) values (pg_temp.id('a2'), pg_temp.id('a5'));
select pg_temp.act_as('a5');
select pg_temp.want(public.my_friends() -> 'friends' = '[]'::jsonb, 'a block takes them off the road');

reset role;
select pg_temp.want((select p.level_now from public.profiles p where p.id = pg_temp.id('a4')) = 1, 'someone who has never opened it stands at level 1, not nowhere');
-- A change undone as wrong takes its token back while one is held, though the day used was paid for by another way.
insert into public.shared_sessions (id, rink_id, day, start_time, end_time, kind) values ('00000000-0000-0000-0000-0000000080d1', 'kent', pg_temp.today() + 3, '10:00', '11:00', 'public');
delete from public.fresh_ice_days where user_id = pg_temp.id('a4'); delete from public.double_earned where user_id = pg_temp.id('a4');
with c as (insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, status, by_user, live_at) values ('kent', '00000000-0000-0000-0000-0000000080d1', 'add', 'public', pg_temp.today() + 3, '10:00', '11:00', 'live', pg_temp.id('a4'), now()) returning id)
insert into public.fresh_ice_earned (change_id, user_id) select id, pg_temp.id('a4') from c;
insert into public.double_earned (user_id, key) values (pg_temp.id('a4'), 'rink:kent');
insert into public.fresh_ice_days (user_id, day) values (pg_temp.id('a4'), pg_temp.today());
select pg_temp.want(public.double_held(pg_temp.id('a4')) = 1, 'two earned, one used');
select public.revert_change(max(c.id), 'wrong', null) from public.session_changes c where c.by_user = pg_temp.id('a4');
select pg_temp.want(public.double_held(pg_temp.id('a4')) = 0, 'and the one from the wrong change goes back');

-- ---------- download, a fresh start, and leaving ----------
select pg_temp.act_as('a2');
select pg_temp.want(r -> 'picked' ->> 'buddy' = 'penguin' and r -> 'picked' -> 'hatched' = '["penguin", "bunny"]'::jsonb and jsonb_array_length(r -> 'double_xp' -> 'earned') >= 1 and not r::text like '%' || auth.uid() || '%', 'the download has it') from (select public.my_extras_kept() r) x;
-- Signed in without the code, paused, and signed out.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a2'), 'role', 'authenticated', 'aal', 'aal1')::text, false);
create function pg_temp.all_shut(what text) returns void language plpgsql as $$ declare q text; begin
  foreach q in array array['minute_in_app()', 'my_extras()', 'pick_extra(''buddy'', ''penguin'')', 'hatch_buddy(''penguin'')', 'my_extras_kept()', 'my_fresh_ice()'] loop
    begin execute 'select public.' || q; raise exception 'TEST FAILED: % could ask %', what, q; exception when insufficient_privilege then null; end;
  end loop; end $$;
select pg_temp.all_shut('someone without the code');
reset role;
update public.profiles set closed_at = now() where id = pg_temp.id('a6');
select pg_temp.act_as('a6');
select pg_temp.all_shut('a paused account');
reset role;
select pg_temp.want(not has_function_privilege('anon', f, 'execute'), 'signed out: ' || f) from unnest(array['public.minute_in_app()', 'public.my_extras()', 'public.pick_extra(text,text)', 'public.hatch_buddy(text)', 'public.my_extras_kept()']) f;
select pg_temp.want(not has_function_privilege(r, f, 'execute'), 'only our own functions: ' || f) from unnest(array['anon', 'authenticated']) r, unnest(array['public.level_days(jsonb)', 'public.double_held(uuid)', 'public.double_this_week(uuid)',
  'public.claim_double(uuid,public.xp_item[],jsonb)', 'public.buddy_days(uuid,public.xp_item[],jsonb)']) f;
select pg_temp.want(p.prosrc like '%delete from public.double_earned where user_id = uid;%' and p.prosrc like '%delete from public.app_time where user_id = uid;%' and p.prosrc like '%hatched = ''{}'', level_now = 1 where id = uid;%', 'a fresh start clears it') from pg_catalog.pg_proc p where p.oid = 'public.start_fresh()'::regprocedure;
delete from auth.users where id::text like '%0000000080a_';
select pg_temp.want((select count(*) from public.app_time) = 0 and not exists (select 1 from public.double_earned where user_id::text like '%0000000080a_'), 'and it goes with the account');
update public.kill_switches set enabled = false where name = 'signups';
