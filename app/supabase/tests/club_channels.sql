-- Tries to break channels, titles, the club link, posting as the club, @ and photos in a real Postgres (0056). Made-up names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000056' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
create function pg_temp.lk(x text) returns text language sql as $$ select '1.1.' || rpad(x, 60, 'x') $$;
create function pg_temp.pic() returns text language sql as $$ select '1.1.' || rpad('p', 400, 'x') $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select ('56000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create temp table ch (k text primary key, id bigint);
create temp table codes (k text primary key, code text);
create function pg_temp.c(x text) returns bigint language sql as $$ select id from ch where k = x $$;
create function pg_temp.ok(j jsonb) returns boolean language sql as $$ select coalesce((j ->> 'ok')::boolean, false) $$;
grant all on ch, codes to public;
grant execute on function pg_temp.want(boolean, text), pg_temp.lk(text), pg_temp.pic(), pg_temp.mid(integer), pg_temp.c(text), pg_temp.ok(jsonb) to public;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
-- Pia the president, Bo ticked (Treasurer), Sam and Tess skaters, Kit under 18, Out in no club, Ned to be told no, Ray to be removed.
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000056' || x)::uuid, 'ch.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1','f1','a2','a3']) x;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) select ('00000000-0000-0000-0000-0000000056' || v.i)::uuid, v.n, case when v.i = 'e1' then (select (regexp_match(pg_get_constraintdef(oid), '1[34]-17'))[1] from pg_constraint where conname = 'profiles_age_band_check') else '18+' end
  from (values ('a1','pia_ch'),('b1','bo_ch'),('c1','sam_ch'),('d1','tess_ch'),('e1','kit_ch'),('f1','out_ch'),('a2','ned_ch'),('a3','ray_ch')) v(i, n);
with c as (insert into public.clubs (name, status, asked_by) values ('Channel Test Club', 'approved', '00000000-0000-0000-0000-0000000056a1') returning id)
insert into ch select 'club', id from c;
insert into public.club_members (club_id, user_id, role) select pg_temp.c('club'), ('00000000-0000-0000-0000-0000000056' || v.i)::uuid, v.r from (values ('a1','admin'),('b1','skater'),('c1','skater'),('d1','skater'),('e1','skater')) v(i, r);
insert into ch select 'gen', id from public.chats where club_id = pg_temp.c('club') and main;

-- ---------- titles ----------
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.set_title(pg_temp.c('club'), 'sam_ch', 'Treasurer', true)) and not pg_temp.ok(public.set_title(pg_temp.c('club'), 'bo_ch', 'Treasurer', true)), 'only the president gives titles');
select pg_temp.want(not pg_temp.ok(public.make_channel(pg_temp.c('club'), 'secret', true)), 'a skater makes no locked channel');
select pg_temp.want(not pg_temp.ok(public.set_club_sign(pg_temp.c('club'), 'CTC')) and not pg_temp.ok(public.make_club_link(pg_temp.c('club'))) and not pg_temp.ok(public.decide_asks(pg_temp.c('club'), array['out_ch'])), 'nor the rest');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.set_title(pg_temp.c('club'), 'bo_ch', ' Vice  President ', true)), 'the president does');
select pg_temp.want(public.set_title(pg_temp.c('club'), 'sam_ch', 'President', false) ->> 'why' = 'kept' and public.set_title(pg_temp.c('club'), 'sam_ch', 'P.r.e.s.i.d.e.n.t', false) ->> 'why' = 'kept'
  and public.set_title(pg_temp.c('club'), 'sam_ch', 'Skate Lodge Staff', false) ->> 'why' = 'kept' and public.set_title(pg_temp.c('club'), 'sam_ch', '<b>x</b>', false) ->> 'why' = 'title', 'some words are kept');
select pg_temp.want(not pg_temp.ok(public.set_title(pg_temp.c('club'), 'out_ch', 'Coach', false)) and not pg_temp.ok(public.set_title(pg_temp.c('club'), 'pia_ch', 'Queen', false)), 'only someone in the club, and not yourself');
select pg_temp.act_as('c1');
do $$ declare m jsonb := public.club_roster(pg_temp.c('club')) -> 'members'; begin
  if m #>> '{1,title}' <> 'Vice President' or m::text like '%can_lock%' or public.club_roster(pg_temp.c('club')) ->> 'asks' is not null or public.club_roster(pg_temp.c('club')) ->> 'link' is not null then raise exception 'TEST FAILED: the roster %', m; end if; end $$;

-- ---------- open channels: anyone ----------
insert into ch select 'open', (public.make_channel(pg_temp.c('club'), 'carpools') ->> 'chat')::bigint;
select pg_temp.want(pg_temp.c('open') is not null, 'a skater makes an open one');
select pg_temp.want(not pg_temp.ok(public.delete_channel(pg_temp.c('gen'))), 'never general');
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.send_message(pg_temp.c('open'), pg_temp.mid(1), pg_temp.lk('hi'))) and not pg_temp.ok(public.delete_channel(pg_temp.c('open'))), 'everyone writes, only its maker or the president deletes');
select pg_temp.want(not pg_temp.ok(public.make_channel(pg_temp.c('club'), 'two', false)) is not true, 'another one');
select pg_temp.act_as('f1');
select pg_temp.want(not pg_temp.ok(public.make_channel(pg_temp.c('club'), 'mine')) and public.channel_people(pg_temp.c('open')) = '{"ok": false}', 'a stranger makes and sees nothing');

-- ---------- locked ones ----------
select pg_temp.act_as('b1');
insert into ch select 'lock', (public.make_channel(pg_temp.c('club'), 'carpools', true, array['sam_ch', 'out_ch', 'nobody_ch']) ->> 'chat')::bigint;
select pg_temp.want(pg_temp.c('lock') is not null, 'the same name as an open one: nothing says it is taken');
select pg_temp.want(jsonb_array_length(public.channel_people(pg_temp.c('lock')) -> 'people') = 2, 'only people in the club are let in');
select pg_temp.want(not pg_temp.ok(public.send_message(pg_temp.c('lock'), pg_temp.mid(2), pg_temp.lk('x'))) and (public.read_chat(pg_temp.c('lock')) #>> '{chat,small}')::boolean, 'two people: closed, unless the owner opened the club');
select pg_temp.want(pg_temp.ok(public.add_to_channel(pg_temp.c('lock'), array['tess_ch', 'kit_ch'])) and pg_temp.ok(public.send_message(pg_temp.c('lock'), pg_temp.mid(2), pg_temp.lk('x'))), 'four: open');
-- the president, not invited, gets nothing at all, by any door
select pg_temp.act_as('a1');
do $$ declare l bigint := pg_temp.c('lock'); begin
  perform pg_temp.want(public.read_chat(l) = public.read_chat(987654321) and public.chat_stamp(l) is null and public.channel_people(l) = '{"ok": false}'
    and not pg_temp.ok(public.mark_chat_read(l, 9)) and not pg_temp.ok(public.send_message(l, pg_temp.mid(90), pg_temp.lk('x'))) and not pg_temp.ok(public.add_to_channel(l, array['pia_ch']))
    and not pg_temp.ok(public.leave_channel(l)) and not pg_temp.ok(public.leave_channel(l, 'bo_ch')) and not pg_temp.ok(public.delete_channel(l)) and not pg_temp.ok(public.delete_message(pg_temp.mid(2)))
    and not pg_temp.ok(public.react(pg_temp.mid(2), 'up', true)) and not pg_temp.ok(public.report_message(pg_temp.mid(2), 'other')) and not pg_temp.ok(public.read_photo(pg_temp.mid(2))), 'the president outside it');
  perform pg_temp.want(jsonb_array_length((select jsonb_agg(x) from jsonb_array_elements(public.my_chats() #> '{clubs,0,channels}') x where x ->> 'locked' = 'true')) is null, 'not in the list');
  perform pg_temp.want(public.send_message(pg_temp.c('gen'), pg_temp.mid(90), null, null, pg_temp.mid(2)) ->> 'why' = 'forward', 'nor by forwarding');
end $$;
reset role;
select pg_temp.want(not exists (select 1 from public.club_history where club_id = pg_temp.c('club') and actor = 'bo_ch'), 'and the history says nothing');
select pg_temp.act_as('c1');
select pg_temp.want(public.send_message(pg_temp.c('gen'), pg_temp.mid(90), null, null, pg_temp.mid(2)) ->> 'why' = 'forward', 'nobody inside forwards out of it');
select pg_temp.want(not pg_temp.ok(public.add_to_channel(pg_temp.c('lock'), array['pia_ch'])) and not pg_temp.ok(public.leave_channel(pg_temp.c('lock'), 'tess_ch')), 'only those who look after it invite or remove');
select public.mark_chat_read(pg_temp.c('lock'), 999);
select pg_temp.want(pg_temp.ok(public.leave_channel(pg_temp.c('lock'))), 'left');
select pg_temp.want(public.read_chat(pg_temp.c('lock')) = '{"ok": false}', 'closed at once');
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(2), 'other', false, false)), 'what they saw can still be reported');
select pg_temp.act_as('b1');
select public.add_to_channel(pg_temp.c('lock'), array['sam_ch']);
select pg_temp.want(not pg_temp.ok(public.send_message(pg_temp.c('lock'), pg_temp.mid(3), pg_temp.lk('x'), p_official => true)), 'nobody posts as the club in one');
-- leaving the club leaves its locked channels, and coming back does not open them
reset role;
delete from public.club_members where club_id = pg_temp.c('club') and user_id = '00000000-0000-0000-0000-0000000056d1';
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('club'), '00000000-0000-0000-0000-0000000056d1', 'skater');
select pg_temp.act_as('d1');
select pg_temp.want(public.read_chat(pg_temp.c('lock')) = '{"ok": false}' and pg_temp.ok(public.read_chat(pg_temp.c('gen'))), 'back in the club, not in the locked channel');
-- someone always looks after it
select pg_temp.act_as('b1');
select public.leave_channel(pg_temp.c('lock'));
select pg_temp.act_as('e1');
select pg_temp.want((public.channel_people(pg_temp.c('lock')) ->> 'runs')::boolean, 'the longest there takes over');
select public.leave_channel(pg_temp.c('lock'), 'sam_ch'), public.leave_channel(pg_temp.c('lock'));
reset role;
select pg_temp.want((select ended_at is not null from public.chats where id = pg_temp.c('lock')), 'the last one out closes it');
-- the switch, for a club the owner opened
update public.clubs set open_small = true where id = pg_temp.c('club');
select pg_temp.act_as('a1');
insert into ch select 'two', (public.make_channel(pg_temp.c('club'), 'two of us', true, array['kit_ch']) ->> 'chat')::bigint;
select pg_temp.want(pg_temp.ok(public.send_message(pg_temp.c('two'), pg_temp.mid(4), pg_temp.lk('x'))), 'any two, where the owner switched it on');
select pg_temp.act_as('e1');
select pg_temp.want(not pg_temp.ok(public.leave_channel(pg_temp.c('two'), 'pia_ch')), 'nobody puts the president out');
reset role;
update public.clubs set open_small = false where id = pg_temp.c('club');
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.ok(public.send_message(pg_temp.c('two'), pg_temp.mid(5), pg_temp.lk('x'))), 'and not once it is off');

-- ---------- as the club ----------
reset role;
update public.profiles set age_band = (select p.age_band from public.profiles p where p.username = 'kit_ch') where username = 'pia_ch';
select pg_temp.act_as('a1');
select pg_temp.want(public.set_club_sign(pg_temp.c('club'), 'CTC', pg_temp.pic()) ->> 'why' = 'age' and pg_temp.ok(public.set_club_sign(pg_temp.c('club'), 'CTC')), 'under 18: the short name, not a logo');
reset role;
update public.profiles set age_band = '18+' where username = 'pia_ch';
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.set_club_sign(pg_temp.c('club'), 'CTC', pg_temp.pic())) and public.set_club_sign(pg_temp.c('club'), 'Skate-Lodge') ->> 'why' = 'word' and public.set_club_sign(pg_temp.c('club'), 'CTC', 'plain') ->> 'why' = 'photo', 'its name and logo');
reset role;
insert into public.blocks (user_id, blocked, at) values ('00000000-0000-0000-0000-0000000056d1', '00000000-0000-0000-0000-0000000056a1', now() - interval '1 hour');
truncate public.message_alerts;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(10), pg_temp.lk('news'), p_official => true)), 'posted as the club');
select pg_temp.act_as('d1');
do $$ declare r jsonb := public.read_chat(pg_temp.c('gen')); m jsonb := r #> '{messages,-1}'; begin
  if m ->> 'body' <> pg_temp.lk('news') or not (m ->> 'official')::boolean or m ->> 'from' is not null or r -> 'people' ? 'pia_ch' or r::text like '%pia_ch%' or r #>> '{chat,sign,name}' <> 'CTC' then
    raise exception 'TEST FAILED: a post from the club, for someone who blocked its president %', r; end if; end $$;
select pg_temp.want(pg_temp.ok(public.react(pg_temp.mid(10), 'up', true)) and public.club_logo(pg_temp.c('club')) = pg_temp.pic(), 'and can react');
select pg_temp.want((public.my_chats() #>> '{clubs,0,channels,0,new}')::int >= 1, 'and it counts as new');
-- Who reacted (0095): never someone hidden by a block, from either side, and nothing about who posted as the club.
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.react(pg_temp.mid(10), U&'\+01F9AD', true)), 'any emoji');
select pg_temp.want(public.who_reacted(pg_temp.mid(10)) #> '{list,0,who}' = '["pia_ch"]' and jsonb_array_length(public.who_reacted(pg_temp.mid(10)) -> 'list') = 1, 'not the one who blocked her');
select pg_temp.act_as('d1');
select pg_temp.want(public.who_reacted(pg_temp.mid(10))::text not like '%pia_ch%' and jsonb_array_length(public.who_reacted(pg_temp.mid(10)) -> 'list') = 1, 'nor the one blocked');
-- The separate review, 2026-12-26: who reacted is only for a message you can see.
reset role;
update public.profiles set closed_at = now() where username = 'pia_ch';
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.who_reacted(pg_temp.mid(10))) and not pg_temp.ok(public.react(pg_temp.mid(10), 'up', true)), 'a post hidden by a pause says nothing');
reset role;
update public.profiles set closed_at = null where username = 'pia_ch';
insert into public.messages (id, chat_id, sender, body, parent) values
  (pg_temp.mid(901), pg_temp.c('gen'), '00000000-0000-0000-0000-0000000056a1', pg_temp.lk('hers'), null), (pg_temp.mid(902), pg_temp.c('gen'), '00000000-0000-0000-0000-0000000056b1', pg_temp.lk('reply'), pg_temp.mid(901));
insert into public.message_reactions (message_id, user_id, emoji) values (pg_temp.mid(902), '00000000-0000-0000-0000-0000000056b1', 'up');
select pg_temp.act_as('d1');
select pg_temp.want(not pg_temp.ok(public.read_chat(pg_temp.c('gen'), pg_temp.mid(901))) and not pg_temp.ok(public.who_reacted(pg_temp.mid(902))) and not pg_temp.ok(public.react(pg_temp.mid(902), 'up', true)), 'nor a reply in a thread hidden by a block');
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.ok(public.who_reacted(pg_temp.mid(902))), 'anyone else sees it');
-- 40 on a message, ten of them by someone hidden from her: she isn't told it's full.
reset role;
insert into public.message_reactions (message_id, user_id, emoji) select pg_temp.mid(902), ('00000000-0000-0000-0000-0000000056' || (array['a1','b1','c1','e1'])[1 + i / 10])::uuid, chr(128512 + i) from generate_series(0, 39) i;
delete from public.message_reactions where emoji = 'up' and message_id = pg_temp.mid(902);
insert into public.message_reactions (message_id, user_id, emoji) values (pg_temp.mid(10), '00000000-0000-0000-0000-0000000056b1', U&'\+01F98B');
update public.messages set parent = null where id = pg_temp.mid(902);
select pg_temp.act_as('d1');
select pg_temp.want(public.react(pg_temp.mid(902), U&'\+01F98B', true) = '{"ok": false}', 'full, and no word on why');
select pg_temp.act_as('f1');
select pg_temp.want(not pg_temp.ok(public.who_reacted(pg_temp.mid(902))), 'not for someone outside');
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.react(pg_temp.mid(10), U&'\+01F98B\FE0F', true)), 'the same picture written another way');
reset role;
select pg_temp.want((select count(*) = 2 and count(distinct r.emoji) = 1 from public.message_reactions r where r.message_id = pg_temp.mid(10) and r.emoji like U&'\+01F98B%'), 'counts as one');
-- One written the other way comes back the same whether or not someone hidden from you used it.
select pg_temp.want(not exists (select 1 from public.message_reactions r where r.emoji like U&'%\FE0F%'), 'always kept without it');
delete from public.messages where id in (pg_temp.mid(901), pg_temp.mid(902));
select pg_temp.act_as('c1');
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(10), 'other', false, true)), 'it can be reported');
-- The security review, 2026-12-22: reporting it, or asking name by name, told a member who wrote it.
select pg_temp.want(public.my_reports()::text not like '%pia_ch%' and public.my_reports() #>> '{club_posts,0,club}' = 'Channel Test Club', 'the reporter is not told who wrote it');
select pg_temp.want(not pg_temp.ok(public.report_closed_chat('pia_ch', 'other', pg_temp.c('gen'))) and not pg_temp.ok(public.report_closed_chat('tess_ch', 'other', pg_temp.c('gen'))), 'nor by asking name by name');
select pg_temp.want(pg_temp.ok(public.report_account('pia_ch', 'unkind', 'a note', false)), 'she can still be reported by name');
reset role;
update public.account_reports set at = at + interval '1 minute' where club_at is not null;
create temp table named as select reason, note, at from public.account_reports where club_at is not null;
set role authenticated;
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(10), 'other', false, true)), 'reported again');
select pg_temp.want(public.my_reports() -> 'accounts' @> '[{"username": "pia_ch", "reason": "unkind"}]' and jsonb_array_length(public.my_reports() -> 'club_posts') = 2, 'and a second club report changes nothing they can see about her');
reset role;
select pg_temp.want((select (reason, note, at) from named)::text = (select (reason, note, at) from public.account_reports where club_at is not null)::text, 'not its time either');
update public.profiles set closed_at = now() where username = 'pia_ch';
set role authenticated;
select pg_temp.want(not exists (select 1 from jsonb_array_elements(public.read_chat(pg_temp.c('gen')) -> 'messages') m where m ->> 'body' = pg_temp.lk('news')), 'pausing the writer hides it');
reset role;
update public.profiles set closed_at = null where username = 'pia_ch';
delete from public.account_reports where club_at is not null;
set role authenticated;
select pg_temp.act_as('b1');
select pg_temp.want(not pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(11), pg_temp.lk('fake'), p_official => true)), 'a vice president is not the president');
select pg_temp.act_as('f1');
select pg_temp.want(public.club_logo(pg_temp.c('club')) is null, 'a stranger sees no logo');
reset role;
select pg_temp.want(not exists (select 1 from public.blocks where user_id = '00000000-0000-0000-0000-0000000056c1'), 'without a block that would name them');
select pg_temp.want((select count(*) = 4 from public.message_alerts where chat_id = pg_temp.c('gen')), 'everyone else is alerted');

-- ---------- @ ----------
truncate public.message_alerts;
select pg_temp.act_as('c1');
select pg_temp.want(pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(20), pg_temp.lk('at'), p_at => array['BO_ch', 'out_ch', 'sam_ch', 'nobody_x', 'bo_ch'])), 'an @');
select pg_temp.act_as('b1');
select pg_temp.want((public.read_chat(pg_temp.c('gen')) #>> '{messages,-1,at_me}')::boolean and public.read_chat(pg_temp.c('gen')) #> '{messages,-1,at_names}' = '["bo_ch"]', 'only someone who can read it');
reset role;
select pg_temp.want((select array_agg(user_id) = array['00000000-0000-0000-0000-0000000056b1'::uuid] from public.message_alerts where mention) and not exists (select 1 from public.message_alerts where user_id = '00000000-0000-0000-0000-0000000056f1'), 'and only they are told they were named (0096: everyone gets an alert)');
update public.message_alerts set pushed_at = now() - interval '16 seconds', rang_at = now() - interval '16 seconds';
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(21), pg_temp.lk('at'), p_at => array['bo_ch']);
reset role;
select pg_temp.want((select bool_and(pushed_at is null and ring_at <= now()) from public.message_alerts), 'rings again after 15 seconds');
update public.message_alerts set pushed_at = now() - interval '5 seconds', rang_at = now() - interval '5 seconds';
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(22), pg_temp.lk('at'), p_at => array['bo_ch']);
reset role;
select pg_temp.want((select bool_and(ring_at > now() + interval '9 seconds') from public.message_alerts), 'but not sooner');

-- ---------- photos ----------
select pg_temp.act_as('c1');
select pg_temp.want(public.send_message(pg_temp.c('gen'), pg_temp.mid(30), null, p_photo => pg_temp.pic()) ->> 'why' = 'photos', 'off until the owner turns them on');
reset role;
update public.kill_switches set enabled = true where name = 'photos';
select public.make_friends('00000000-0000-0000-0000-0000000056c1', '00000000-0000-0000-0000-0000000056b1');
select pg_temp.act_as('c1');
insert into ch select 'dm', (public.chat_with('bo_ch') ->> 'chat')::bigint;
select pg_temp.want(pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(30), null, p_photo => pg_temp.pic())), 'a photo with no words');
select pg_temp.want((public.read_chat(pg_temp.c('gen')) -> 'chat' ->> 'photos')::boolean, 'and the button');
-- Under 18: sees them, adds none (0092).
select pg_temp.act_as('e1');
select pg_temp.want(public.send_message(pg_temp.c('gen'), pg_temp.mid(36), null, p_photo => pg_temp.pic()) ->> 'why' = 'age' and not (public.read_chat(pg_temp.c('gen')) -> 'chat' ->> 'photos')::boolean, 'no photo from under 18, and no button');
select pg_temp.want(public.read_photo(pg_temp.mid(30)) ->> 'body' = pg_temp.pic() and pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(37), pg_temp.lk('hi'))), 'but they see it, and can write');
select pg_temp.act_as('c1');
select pg_temp.want(public.send_message(pg_temp.c('gen'), pg_temp.mid(31), null, p_photo => 'not locked at all, and long enough to pass if only its length were checked') ->> 'why' = 'photo', 'one our server did not lock');
select pg_temp.want(public.send_message(pg_temp.c('dm'), pg_temp.mid(31), null, p_photo => pg_temp.pic()) ->> 'why' = 'photos' and public.send_message(pg_temp.c('dm'), pg_temp.mid(31), null, null, pg_temp.mid(30)) ->> 'why' = 'forward', 'never between friends, by forwarding either');
select pg_temp.want(pg_temp.ok(public.send_message(pg_temp.c('open'), pg_temp.mid(32), null, null, pg_temp.mid(30))), 'to another channel of the club');
select pg_temp.act_as('b1');
select pg_temp.want(public.read_photo(pg_temp.mid(30)) ->> 'body' = pg_temp.pic(), 'a member opens it');
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(30), 'other', false, false)), 'and reports it');
select pg_temp.act_as('f1');
select pg_temp.want(public.read_photo(pg_temp.mid(30)) = '{"ok": false}', 'a stranger does not');
do $$ begin perform 1 from public.message_photos; raise exception 'TEST FAILED: the photos are open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.owner_photo(pg_temp.mid(30)); raise exception 'TEST FAILED: anyone opens reported photos'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.owner_keep_photo(pg_temp.mid(30)); raise exception 'TEST FAILED: anyone keeps one'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(33), null, p_photo => pg_temp.pic());
select public.delete_message(pg_temp.mid(30)), public.delete_message(pg_temp.mid(33));
select pg_temp.act_as('b1');
select pg_temp.want(public.read_photo(pg_temp.mid(30)) = '{"ok": false}', 'deleted: gone at once');
-- One line stays where a photo was (0093), for its writer too, and nobody but the writer or the president deletes.
select pg_temp.want((select count(*) from jsonb_array_elements(public.read_chat(pg_temp.c('gen')) -> 'messages') m where m ->> 'photo_gone' = 'writer' and m ->> 'from' = 'sam_ch') = 2, 'who deleted the photo');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(38), null, p_photo => pg_temp.pic());
select pg_temp.act_as('c1');
select pg_temp.want((select count(*) from jsonb_array_elements(public.read_chat(pg_temp.c('gen')) -> 'messages') m where m ->> 'photo_gone' = 'writer' and (m ->> 'mine')::boolean) = 2, 'its writer sees the line too');
select pg_temp.want(not pg_temp.ok(public.delete_message(pg_temp.mid(38))) and not (public.read_chat(pg_temp.c('gen')) -> 'chat' ->> 'can_remove')::boolean, 'not someone else''s');
select pg_temp.act_as('a1');
select pg_temp.want((public.read_chat(pg_temp.c('gen')) -> 'chat' ->> 'can_remove')::boolean, 'the president can');
select pg_temp.want(pg_temp.ok(public.delete_message(pg_temp.mid(38))), 'and does');
select pg_temp.act_as('b1');
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.read_chat(pg_temp.c('gen')) -> 'messages') m where m ->> 'photo_gone' = 'president' and m ->> 'id' = pg_temp.mid(38)::text), 'the president deleted it, said as that');
-- 60 deleted after it, and a photo in a thread whose start is gone too: still found to report (0093).
select pg_temp.act_as('c1');
select public.send_message(pg_temp.c('gen'), pg_temp.mid(39), pg_temp.lk('start')), public.send_message(pg_temp.c('gen'), pg_temp.mid(40), null, pg_temp.mid(39), p_photo => pg_temp.pic());
select public.delete_message(pg_temp.mid(40));
select public.delete_message(pg_temp.mid(39));
reset role;
insert into public.messages (id, chat_id, sender, body, gone_at) select gen_random_uuid(), pg_temp.c('gen'), '00000000-0000-0000-0000-0000000056c1', pg_temp.lk('filler'), now() from generate_series(1, 60);
select pg_temp.act_as('b1');
select pg_temp.want((public.deleted_messages(pg_temp.c('gen')) ->> 'more')::boolean and (select count(*) from jsonb_array_elements(public.deleted_messages(pg_temp.c('gen'), (public.deleted_messages(pg_temp.c('gen')) #>> '{messages,49,seq}')::bigint) -> 'messages') m
  where m ->> 'id' in (pg_temp.mid(39)::text, pg_temp.mid(40)::text)) = 2, 'deleting more never hides one');
reset role;
delete from public.messages where chat_id = pg_temp.c('gen') and (body = pg_temp.lk('filler') or id = pg_temp.mid(39) or id = pg_temp.mid(40));
-- Deleted, and then its writer blocks the reader: still found to report, with nothing changed that shows the block. The president sees no name (0094).
select pg_temp.act_as('b1');
create temporary table list_before as select public.deleted_messages(pg_temp.c('gen')) as j;
select pg_temp.act_as('c1');
select public.block_user('bo_ch'), public.block_user('pia_ch');
select pg_temp.act_as('b1');
select pg_temp.want(jsonb_array_length((select j from list_before) -> 'messages') > 0 and public.deleted_messages(pg_temp.c('gen')) = (select j from list_before), 'a block takes nothing off the list');
select pg_temp.want((public.read_chat(pg_temp.c('gen')) ->> 'deleted')::boolean, 'and the way to it stays');
select pg_temp.act_as('a1');
select pg_temp.want((public.read_chat(pg_temp.c('gen')) ->> 'deleted')::boolean and exists (select 1 from jsonb_array_elements(public.deleted_messages(pg_temp.c('gen')) -> 'messages') m
  where m ->> 'id' = pg_temp.mid(33)::text and (m ->> 'can_report')::boolean and (m ->> 'nameless')::boolean) and public.deleted_messages(pg_temp.c('gen'))::text not like '%sam_ch%', 'the president finds it, with no name');
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(33), 'unkind', false, false)), 'and can report it');
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(30), 'unkind', false, true)) and public.my_reports()::text not like '%sam_ch%', 'which tells them no name either, nor blocks anyone');
reset role;
select pg_temp.want(exists (select 1 from public.message_reports where reporter = '00000000-0000-0000-0000-0000000056a1' and reported = '00000000-0000-0000-0000-0000000056c1') and not exists (select 1 from public.blocks where user_id = '00000000-0000-0000-0000-0000000056a1' and blocked = '00000000-0000-0000-0000-0000000056c1'), 'and the owner knows whose it is');
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000056c1';
select pg_temp.act_as('b1');
select pg_temp.want(jsonb_array_length(public.deleted_messages(pg_temp.c('gen')) -> 'messages') = 0, 'a paused account stays out, as before');
reset role;
update public.profiles set closed_at = null where id = '00000000-0000-0000-0000-0000000056c1';
-- Reported by name first, then with no name as under 13: the owner still learns it, and a later report by name says nothing of it.
delete from public.account_reports where reporter = '00000000-0000-0000-0000-0000000056a1';
insert into public.account_reports (reporter, reported, reason, at) values ('00000000-0000-0000-0000-0000000056a1', '00000000-0000-0000-0000-0000000056c1', 'unkind', now() - interval '3 days');
create temporary table spikes_before as select (public.spike_counts(now() - interval '1 hour') ->> 'under13')::int as n;
grant select on spikes_before to authenticated;
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.report_message(pg_temp.mid(33), 'under-13', false, false)), 'under 13, with no name');
select pg_temp.want(public.my_reports() #>> '{accounts,0,reason}' = 'unkind', 'their own file says only what they said by name');
reset role;
select pg_temp.want((public.spike_counts(now() - interval '1 hour') ->> 'under13')::int = (select n + 1 from spikes_before), 'the owner is alerted');
select pg_temp.want(prosrc like '%public.message_reports%', 'and can see and act on it: ' || proname) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('review_reports', 'delete_under_13');
delete from public.account_reports where reporter = '00000000-0000-0000-0000-0000000056a1';
select pg_temp.act_as('a1');
select public.report_message(pg_temp.mid(33), 'under-13', false, false);
select pg_sleep(0.02); -- two reports in one tick of a coarse clock look like one (a local Postgres in WebAssembly)
select public.report_account('sam_ch', 'other', null, false);
select pg_temp.want(public.my_reports() #>> '{accounts,0,reason}' = 'other', 'a report by name never carries the other''s reason');
reset role;
-- A full report drops its oldest messages, never the one reported as under 13.
update public.message_reports r set items = (select jsonb_agg('{"picked": false, "uid": null}'::jsonb) from generate_series(1, 59))
    || (select jsonb_agg(i) from jsonb_array_elements(r.items) i where i ->> 'reason' = 'under-13')
  where r.reporter = '00000000-0000-0000-0000-0000000056a1';
select pg_temp.want((select jsonb_array_length(items) = 60 from public.message_reports where reporter = '00000000-0000-0000-0000-0000000056a1'), 'a full report');
delete from public.safety_tries where user_id = '00000000-0000-0000-0000-0000000056a1';
select pg_temp.act_as('a1');
select public.report_message(pg_temp.mid(33), 'other', false, false);
reset role;
select pg_temp.want((select jsonb_array_length(items) = 60 and items @> '[{"reason": "under-13"}]' and items @> '[{"reason": "other"}]' from public.message_reports where reporter = '00000000-0000-0000-0000-0000000056a1'), 'under 13 is still in it');
drop table spikes_before;
delete from public.blocks where user_id = '00000000-0000-0000-0000-0000000056c1';
delete from public.message_reports where reporter = '00000000-0000-0000-0000-0000000056a1';
delete from public.account_reports where reporter = '00000000-0000-0000-0000-0000000056a1';
drop table list_before;
select pg_temp.act_as('b1');
reset role;
update public.messages set gone_at = now() - interval '15 days' where id in (pg_temp.mid(30), pg_temp.mid(33), pg_temp.mid(38));
select public.tidy_messages();
select pg_temp.want((select array_agg(id) = array[pg_temp.mid(30)] from public.message_photos), 'wiped after 14 days, unless a report holds it');
delete from public.account_reports where reported = '00000000-0000-0000-0000-0000000056c1';
select public.tidy_messages();
select pg_temp.want(not exists (select 1 from public.message_photos), 'and with the report after that');
update public.kill_switches set enabled = false where name = 'photos';

-- ---------- the club link ----------
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.make_club_link(pg_temp.c('club'), 14, 3, true)) and not pg_temp.ok(public.make_club_link(pg_temp.c('club'), 999, 3, true)) and not pg_temp.ok(public.make_club_link(pg_temp.c('club'), 14, 100000, true)), 'made');
insert into codes select 'a', public.club_roster(pg_temp.c('club')) #>> '{link,code}';
select pg_temp.act_as('f1');
select pg_temp.want(public.see_club_link('AAAAAAAAAA') ->> 'why' = 'code' and public.see_club_link((select code from codes)) ->> 'club' = 'Channel Test Club' and public.see_club_link((select code from codes))::text not like '%pia%', 'what it shows');
select pg_temp.want(public.club_logo(pg_temp.c('club'), (select code from codes)) is not null and public.club_logo(pg_temp.c('club'), 'AAAAAAAAAA') is null, 'the logo with the link only');
select pg_temp.want(not (public.use_club_link((select code from codes)) ->> 'joined')::boolean and not (public.use_club_link((select code from codes)) ->> 'joined')::boolean, 'asked');
select pg_temp.want(public.my_clubs() -> 'waiting' = '["Channel Test Club"]' and public.club_roster(pg_temp.c('club')) = '{"ok": false}', 'asked, not in');
select pg_temp.act_as('a2');
select public.use_club_link((select code from codes));
select pg_temp.act_as('a3');
select public.use_club_link((select code from codes));
select pg_temp.act_as('b1');
select pg_temp.want(not pg_temp.ok(public.decide_asks(pg_temp.c('club'), array['out_ch'])), 'only the president lets people in');
select pg_temp.act_as('a1');
select pg_temp.want((public.club_roster(pg_temp.c('club')) #>> '{link,used}')::int = 3, 'each person counted once');
select pg_temp.want(public.decide_asks(pg_temp.c('club'), array['out_ch', 'ray_ch', 'nobody_x'], array['ned_ch']) = '{"ok": true, "n": 2}', 'two in, one no');
select pg_temp.want(public.club_roster(pg_temp.c('club')) -> 'asks' = '[]', 'none left waiting');
select pg_temp.act_as('f1');
select pg_temp.want((select m ->> 'role' = 'skater' and m ->> 'title' is null from jsonb_array_elements(public.club_roster(pg_temp.c('club')) -> 'members') m where (m ->> 'me')::boolean), 'as a skater with no title');
select pg_temp.act_as('a1');
select public.remove_member(pg_temp.c('club'), 'ray_ch'), public.make_club_link(pg_temp.c('club'), 7, 50, false);
truncate codes;
insert into codes select 'a', public.club_roster(pg_temp.c('club')) #>> '{link,code}';
select pg_temp.act_as('a3');
select pg_temp.want((public.see_club_link((select code from codes)) ->> 'ask')::boolean, 'the link gives them no hint');
select pg_temp.want(not (public.use_club_link((select code from codes)) ->> 'joined')::boolean and public.my_clubs() -> 'clubs' = '[]', 'someone removed does not walk back in');
reset role;
update public.club_asks set at = now() - interval '40 days', no_at = now() - interval '40 days' where removed;
select public.tidy_messages();
select pg_temp.want(exists (select 1 from public.club_asks where removed), 'not after 30 days either');
set role authenticated;
select pg_temp.act_as('a2');
select pg_temp.want(not (public.use_club_link((select code from codes)) ->> 'joined')::boolean and public.my_clubs() -> 'waiting' = '["Channel Test Club"]', 'nor someone told no, who is not told');
select pg_temp.act_as('a1');
select pg_temp.want(public.club_roster(pg_temp.c('club')) -> 'asks' = '[]', 'and the president is not asked twice');
select public.end_club_link(pg_temp.c('club'));
select pg_temp.act_as('a2');
select pg_temp.want(public.use_club_link((select code from codes)) ->> 'why' = 'code', 'turned off');

-- ---------- a new president, and accounts deleted ----------
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.hand_over_club(pg_temp.c('club'), 'bo_ch')) and not pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(40), pg_temp.lk('x'), p_official => true)), 'handed over: no longer the club''s voice');
select pg_temp.act_as('b1');
select pg_temp.want((select m ->> 'title' is null and m ->> 'role' = 'admin' from jsonb_array_elements(public.club_roster(pg_temp.c('club')) -> 'members') m where (m ->> 'me')::boolean) and pg_temp.ok(public.send_message(pg_temp.c('gen'), pg_temp.mid(41), pg_temp.lk('x'), p_official => true)), 'the new one is');
reset role;
select public.hold_chats('00000000-0000-0000-0000-0000000056a1');
delete from auth.users where id = '00000000-0000-0000-0000-0000000056a1';
select pg_temp.want((select ended_at is null and made_by = '00000000-0000-0000-0000-0000000056e1' from public.chats where id = pg_temp.c('two')), 'a locked channel outlives its maker');
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000056%';
select pg_temp.want(not exists (select 1 from public.chat_people where chat_id = pg_temp.c('two')) and (select ended_at is not null from public.chats where id = pg_temp.c('two')), 'and closes with the last');

select 'all club channel checks passed' as result;
