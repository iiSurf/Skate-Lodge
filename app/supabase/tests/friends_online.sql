-- Tries to break friends online, the friend card and pond visits in a real Postgres (0052). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000052' || x)::uuid, 'on.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1']) x;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000052a1', 'onni_adult', '18+', now() - interval '2 days'), ('00000000-0000-0000-0000-0000000052b1', 'tia_teen', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000052c1', 'sid_stranger', '18+', now() - interval '2 days'), ('00000000-0000-0000-0000-0000000052d1', 'clem_clubmate', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000052e1', 'fay_friend', '18+', now() - interval '2 days');
select public.make_friends('00000000-0000-0000-0000-0000000052a1', '00000000-0000-0000-0000-0000000052b1'); select public.make_friends('00000000-0000-0000-0000-0000000052a1', '00000000-0000-0000-0000-0000000052e1');
with c as (insert into public.clubs (name, status, asked_by) values ('Online Test Club', 'approved', '00000000-0000-0000-0000-0000000052a1') returning id)
insert into public.club_members (club_id, user_id, role) select c.id, u.id::uuid, u.role from c, (values ('00000000-0000-0000-0000-0000000052a1', 'admin'), ('00000000-0000-0000-0000-0000000052d1', 'skater')) u(id, role);
create function pg_temp.friend(n text) returns jsonb language sql as $$ select x from jsonb_array_elements(public.my_friends() -> 'friends') x where x ->> 'username' = n $$;
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
grant execute on function pg_temp.friend(text), pg_temp.want(boolean, text) to public;

-- ---------- adults shown and told once; under 18 off, with nothing kept ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
select pg_temp.want(public.i_am_on() = '{"on": true, "shown": true, "tell": true}', 'an adult is shown and told');
reset role;
select pg_temp.want((select count(*) from public.last_on) = 0, 'nothing kept before the note is shown');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
select pg_temp.want((public.my_friends() ->> 'show_online')::boolean, 'an adult starts shown');
select public.online_told();
select pg_temp.want(public.i_am_on() = '{"on": true, "shown": true, "tell": false}', 'told only once');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052b1');
select pg_temp.want(public.i_am_on() = '{"on": true, "shown": false, "tell": false}', 'under 18 starts off');
select pg_temp.want(pg_temp.friend('onni_adult') -> 'on' = '{"step": "now"}', 'a friend sees now');
reset role;
select pg_temp.want((select count(*) from public.last_on where user_id = '00000000-0000-0000-0000-0000000052b1') = 0, 'nothing kept for a skater who is off');

-- ---------- rough steps, never the time ----------
do $$ declare h integer; m interval; got jsonb; want jsonb; begin
  update public.last_on set at = now() - interval '5 minutes' where user_id = '00000000-0000-0000-0000-0000000052a1';
  if public.online_step('00000000-0000-0000-0000-0000000052a1') <> '{"step": "now"}' then raise exception 'TEST FAILED: now'; end if;
  -- h clock hours ago, at its first and its last minute: the same answer, so the minute can't be learned.
  foreach h in array array[1, 2, 23, 24, 47, 48, 160, 168, 9600] loop
    want := case when h < 24 then jsonb_build_object('step', 'hours', 'n', h) when h < 168 then jsonb_build_object('step', 'days', 'n', h / 24) else '{"step": "week"}' end;
    foreach m in array array[interval '0', interval '30 minutes', interval '53 minutes'] loop
      update public.last_on set at = date_trunc('hour', now()) - make_interval(hours => h) + m where user_id = '00000000-0000-0000-0000-0000000052a1';
      got := public.online_step('00000000-0000-0000-0000-0000000052a1');
      if got <> want and not (h = 1 and got = '{"step": "now"}') then raise exception 'TEST FAILED: % hours ago at % gave %', h, m, got; end if;
    end loop;
  end loop;
end $$;
-- Even if a row were left behind, a skater who is off isn't shown.
insert into public.last_on values ('00000000-0000-0000-0000-0000000052b1');
select pg_temp.want(public.online_step('00000000-0000-0000-0000-0000000052b1') is null, 'off means off');
delete from public.last_on where user_id = '00000000-0000-0000-0000-0000000052b1';

-- ---------- the switch, both ways ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000052b1');
select public.set_show_online(true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
select pg_temp.want(pg_temp.friend('tia_teen') -> 'on' = '{"step": "now"}', 'a young skater can turn it on');
select public.set_show_online(false);
select public.i_am_on();
select pg_temp.act_as('00000000-0000-0000-0000-0000000052e1');
select pg_temp.want(pg_temp.friend('onni_adult') -> 'on' = 'null', 'hidden from friends');
select pg_temp.want(public.friend_card('onni_adult') -> 'on' = 'null', 'hidden on the card');
reset role;
select pg_temp.want((select count(*) from public.last_on where user_id = '00000000-0000-0000-0000-0000000052a1') = 0, 'off forgets the time');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
select public.set_show_online(true);
-- The owner's switch turns it all off.
reset role;
update public.kill_switches set enabled = false where name = 'online';
select pg_temp.want(public.online_step('00000000-0000-0000-0000-0000000052a1') is null, 'the kill switch hides everyone');
update public.kill_switches set enabled = true where name = 'online';

-- ---------- only friends: not strangers, not clubmates ----------
do $$ declare u text; begin
  foreach u in array array['00000000-0000-0000-0000-0000000052c1', '00000000-0000-0000-0000-0000000052d1'] loop
    perform pg_temp.act_as(u::uuid);
    if public.friend_card('onni_adult') <> '{"ok": false}' then raise exception 'TEST FAILED: % saw the card', u; end if;
    if public.visit_pond('onni_adult') <> '{"ok": false}' then raise exception 'TEST FAILED: % visited', u; end if;
    if public.leave_sticker('onni_adult', 'star') <> '{"ok": false}' then raise exception 'TEST FAILED: % left a sticker', u; end if;
    if public.friend_card('nobody_here') <> '{"ok": false}' then raise exception 'TEST FAILED: a missing name answers differently'; end if;
  end loop;
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000052d1');
select pg_temp.want(not (public.friend_profile('onni_adult') ? 'on'), 'a clubmate''s profile view says nothing of being on');
do $$ begin perform 1 from public.last_on; raise exception 'TEST FAILED: last_on can be read'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.pond_stickers; raise exception 'TEST FAILED: stickers can be read'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.online_step('00000000-0000-0000-0000-0000000052a1'); raise exception 'TEST FAILED: anyone''s last on by id'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.profiles set show_online = false where id = '00000000-0000-0000-0000-0000000052a1'; raise exception 'TEST FAILED: the switch by hand'; exception when insufficient_privilege then null; end $$;

-- ---------- stickers ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000052e1');
select pg_temp.want((public.leave_sticker('onni_adult', 'star') ->> 'ok')::boolean, 'a friend leaves one');
select public.leave_sticker('onni_adult', 'heart');
select pg_temp.want(public.leave_sticker('onni_adult', 'call me') = '{"ok": false}', 'only the six');
select pg_temp.want(public.leave_sticker('onni_adult', null) = '{"ok": false}', 'not nothing');
select pg_temp.want(public.leave_sticker('fay_friend', 'star') = '{"ok": false}', 'not on your own');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052b1');
select pg_temp.want(public.visit_pond('onni_adult') -> 'stickers' = '["heart"]' and public.visit_pond('onni_adult')::text not like '%fay%', 'one a day, and never who left it');
select public.leave_sticker('onni_adult', 'pine');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
select pg_temp.want(jsonb_array_length(public.my_pond() -> 'stickers') = 2 and public.my_pond()::text like '%fay_friend%', 'your own pond says who');
select pg_temp.want(public.my_pond()::text !~ '[0-9]:[0-9]' and (public.my_online_kept() -> 'stickers_on_your_pond')::text !~ '[0-9]:[0-9]', 'a sticker says the day, never the time');
select pg_temp.want(jsonb_array_length(public.my_online_kept() -> 'stickers_on_your_pond') = 2 and public.my_online_kept() ->> 'last_on' is not null, 'the download');
-- A block ends the friendship, the stickers and the visits, both ways.
select public.block_user('fay_friend');
select pg_temp.want(public.my_pond()::text not like '%fay_friend%', 'a blocked friend''s sticker goes');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052e1');
select pg_temp.want(public.visit_pond('onni_adult') = '{"ok": false}' and public.friend_card('onni_adult') = '{"ok": false}' and pg_temp.friend('onni_adult') is null, 'a blocked friend sees nothing');
-- A paused friend is gone from view.
reset role;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000052b1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
select pg_temp.want(public.visit_pond('tia_teen') = '{"ok": false}' and public.friend_card('tia_teen') = '{"ok": false}' and public.my_pond() -> 'stickers' = '[]', 'a paused friend');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052b1');
do $$ begin perform public.i_am_on(); raise exception 'TEST FAILED: a paused account is on'; exception when insufficient_privilege then null; end $$;
reset role;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-0000000052b1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1');
reset role;
update public.pond_stickers set at = now() - interval '61 days';
select public.forget_old_stickers();
select pg_temp.want((select count(*) from public.pond_stickers) = 0, 'gone after 60 days');
-- Removing a friend takes their sticker too.
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1'::uuid);
select public.leave_sticker('tia_teen', 'fire');
select public.remove_friend('tia_teen');
reset role;
select pg_temp.want((select count(*) from public.pond_stickers) = 0, 'an ended friendship clears stickers');
select public.make_friends('00000000-0000-0000-0000-0000000052a1', '00000000-0000-0000-0000-0000000052b1');
insert into public.pond_stickers (pond, from_id, day, sticker) values ('00000000-0000-0000-0000-0000000052a1', '00000000-0000-0000-0000-0000000052b1', current_date, 'fire');
select pg_temp.act_as('00000000-0000-0000-0000-0000000052a1'::uuid);
select public.sweep_pond();
select pg_temp.want(public.my_pond() -> 'stickers' = '[]', 'swept');
select pg_temp.want((public.friend_card('tia_teen') ->> 'level')::integer >= 1, 'the card has a level');
-- The level is the one kept when they last opened the app, the same as on the road (0080), so opening the card works nothing out.
do $$ begin for i in 1 .. 61 loop perform public.friend_card('tia_teen'); end loop; end $$;
select pg_temp.want(public.friend_card('tia_teen') -> 'level' = (select x -> 'level' from jsonb_array_elements(public.my_friends() -> 'friends') x where x ->> 'username' = 'tia_teen'), 'the card and the road say the same level');

-- ---------- nobody without two-step sign-in, and no visitors ----------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000052a1', 'role', 'authenticated', 'aal', 'aal1')::text, false);
do $$ begin perform public.visit_pond('tia_teen'); raise exception 'TEST FAILED: no two-step'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.i_am_on(); raise exception 'TEST FAILED: no two-step'; exception when insufficient_privilege then null; end $$;
reset role;
set role anon;
do $$ begin perform public.friend_card('tia_teen'); raise exception 'TEST FAILED: a visitor'; exception when insufficient_privilege then null; end $$;
reset role;

select 'all friends online checks passed' as result;
