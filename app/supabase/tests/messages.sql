-- Tries to break messages in a real Postgres (0054). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000054' || x)::uuid, 'msg.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1','f1','a2','a3','a4']) x;
update public.kill_switches set enabled = false where name = 'signups';
-- Ann and Ben: friends, both grown. Tia: 13 to 17, Ann's friend. Sid: nobody's. Cam: in the club only.
insert into public.profiles (id, username, age_band) select v.id::uuid, v.n, v.g from (values ('00000000-0000-0000-0000-0000000054a1','ann_msg','18+'),('00000000-0000-0000-0000-0000000054b1','ben_msg','18+'),
  ('00000000-0000-0000-0000-0000000054d1','sid_msg','18+'),('00000000-0000-0000-0000-0000000054e1','cam_msg','18+'),('00000000-0000-0000-0000-0000000054f1','fin_msg','18+'),('00000000-0000-0000-0000-0000000054a2','bad_msg','18+')) v(id, n, g);
insert into public.profiles (id, username, age_band) select '00000000-0000-0000-0000-0000000054c1', 'tia_msg', (regexp_match(pg_get_constraintdef(oid), '1[34]-17'))[1] from pg_constraint
  where conname = 'profiles_age_band_check';
insert into public.profiles (id, username, age_band) select v.id::uuid, v.n, p.age_band from public.profiles p, (values ('00000000-0000-0000-0000-0000000054a3','kid_msg'),('00000000-0000-0000-0000-0000000054a4','kit_msg')) v(id, n) where p.username = 'tia_msg';
select public.make_friends('00000000-0000-0000-0000-0000000054a1', '00000000-0000-0000-0000-0000000054b1');
select public.make_friends('00000000-0000-0000-0000-0000000054a1', '00000000-0000-0000-0000-0000000054c1');
with c as (insert into public.clubs (name, status, asked_by) values ('Message Test Club', 'approved', '00000000-0000-0000-0000-0000000054a1') returning id)
insert into public.club_members (club_id, user_id, role) select c.id, u.id::uuid, u.role from c, (values ('00000000-0000-0000-0000-0000000054a1', 'admin'), ('00000000-0000-0000-0000-0000000054e1', 'skater'), ('00000000-0000-0000-0000-0000000054c1', 'skater'), ('00000000-0000-0000-0000-0000000054f1', 'skater')) u(id, role);
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
grant execute on function pg_temp.want(boolean, text) to public;
-- A locked body, and a message's id, made up. The ids of the chats, kept where every made-up skater can look them up.
create function pg_temp.lk(x text) returns text language sql as $$ select '1.1.' || rpad(x, 60, 'x') $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create temp table ch (k text primary key, id bigint);
grant all on ch to public;
grant execute on function pg_temp.lk(text), pg_temp.mid(integer) to public;
create function pg_temp.c(x text) returns bigint language sql as $$ select id from ch where k = x $$;
grant execute on function pg_temp.c(text) to public;
insert into ch select 'news', id from public.chats where name = 'general' and main and club_id = (select id from public.clubs where name = 'Message Test Club');
select pg_temp.want(pg_temp.c('news') is not null, 'an approved club gets # general');

-- ---------- two friends ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
insert into ch select 'ab', (public.chat_with('ben_msg') ->> 'chat')::bigint;
select pg_temp.want((public.chat_with('ben_msg') ->> 'chat')::bigint = pg_temp.c('ab'), 'the same chat every time');
select pg_temp.want(public.send_message(pg_temp.c('ab'), pg_temp.mid(1), pg_temp.lk('hi')) = '{"ok": true}', 'sent');
select pg_temp.want(public.send_message(pg_temp.c('ab'), pg_temp.mid(1), pg_temp.lk('hi')) = '{"ok": true}', 'sent again after a lost answer');
select pg_temp.want(jsonb_array_length(public.read_chat(pg_temp.c('ab')) -> 'messages') = 1, 'only once');
select pg_temp.want(not (public.send_message(pg_temp.c('ab'), pg_temp.mid(90), 'plain words, not locked, long enough to pass the length') ->> 'ok')::boolean, 'plain words are refused');
select pg_temp.want(not (public.send_message(pg_temp.c('ab'), pg_temp.mid(90)) ->> 'ok')::boolean, 'nothing at all is refused');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054b1');
select pg_temp.want((public.my_chats() -> 'friends' -> 0 ->> 'new')::int = 1, 'one new');
do $$ declare r jsonb := public.read_chat(pg_temp.c('ab')); m jsonb := r -> 'messages' -> 0; begin
  if m ->> 'from' <> 'ann_msg' or (m ->> 'mine')::boolean or m ->> 'body' <> pg_temp.lk('hi') or r -> 'chat' ->> 'with' <> 'ann_msg' then raise exception 'TEST FAILED: read %', r; end if;
end $$;
select public.mark_chat_read(pg_temp.c('ab'), (public.read_chat(pg_temp.c('ab')) ->> 'last')::bigint);
select pg_temp.want((public.my_chats() -> 'friends' -> 0 ->> 'new')::int = 0, 'read');
select pg_temp.want(public.react(pg_temp.mid(1), 'heart', true) = '{"ok": true}' and public.react(pg_temp.mid(1), 'heart', true) = '{"ok": true}', 'reacted, twice');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) #> '{messages,0,reactions}' = '[{"e": "heart", "n": 1, "mine": true}]', 'counted once');
select pg_temp.want(not (public.react(pg_temp.mid(1), 'poop', true) ->> 'ok')::boolean, 'never a word');
select public.react(pg_temp.mid(1), 'heart', false);
select pg_temp.want(public.read_chat(pg_temp.c('ab')) #> '{messages,0,reactions}' = '[]', 'taken back');
-- Any one emoji (0095), the six from the keyboard counted as their buttons, and who reacted.
select public.react(pg_temp.mid(1), e, true) from unnest(array[U&'\2764\FE0F', U&'\+01F98B', U&'\+01F468\200D\+01F469\200D\+01F467', U&'\+01F1FA\+01F1F8']) e;
select pg_temp.want((select jsonb_agg(x ->> 'e' order by x ->> 'e') from jsonb_array_elements(public.read_chat(pg_temp.c('ab')) #> '{messages,0,reactions}') x) @> jsonb_build_array('heart', U&'\+01F98B', U&'\+01F468\200D\+01F469\200D\+01F467', U&'\+01F1FA\+01F1F8'), 'any emoji, and a typed heart is the heart');
select pg_temp.want(not exists (select 1 from unnest(array['a', '7', '', 'hi', U&'\+01F98B\+01F98B', U&'\+01F98Bx', U&'\+01F1EB\+01F1FA', U&'\+01F595', U&'\+01F595\+01F3FD', U&'\+01F98B ', U&'\+01F52A\200D\+01F467\200D\+01F4A5', U&'\262D', U&'\+01F98B\+01F3FD', repeat(U&'\+01F98B', 500)]) e
  where (public.react(pg_temp.mid(1), e, true) ->> 'ok')::boolean), 'one emoji and nothing else');
reset role;
select pg_temp.want(public.one_emoji(U&'\+01F9D1\200D\+01FA70') and public.one_emoji(U&'\+01F3F3\FE0F\200D\+01F308'), 'a dancer, and the rainbow flag');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054b1');
select pg_temp.want(jsonb_array_length(public.who_reacted(pg_temp.mid(1)) -> 'list') = 4 and jsonb_array_length(public.who_reacted(pg_temp.mid(1)) #> '{list,0,who}') = 1, 'who reacted with what');
select public.react(pg_temp.mid(1), e, true) from unnest(array[U&'\+01F600', U&'\+01F601', U&'\+01F603', U&'\+01F604', U&'\+01F605', U&'\+01F606']) e;
select pg_temp.want(public.react(pg_temp.mid(1), U&'\+01F607', true) ->> 'why' = 'emojis' and (public.react(pg_temp.mid(1), U&'\+01F606', true) ->> 'ok')::boolean, 'ten each, and the same one again is fine');
select public.react(pg_temp.mid(1), x ->> 'e', false) from jsonb_array_elements(public.read_chat(pg_temp.c('ab')) #> '{messages,0,reactions}') x;
select pg_temp.want(public.read_chat(pg_temp.c('ab')) #> '{messages,0,reactions}' = '[]' and public.who_reacted(pg_temp.mid(1)) -> 'list' = '[]', 'all taken back');
select pg_temp.want(not (public.delete_message(pg_temp.mid(1)) ->> 'ok')::boolean, 'not yours to delete');
-- a thread
select pg_temp.want((public.send_message(pg_temp.c('ab'), pg_temp.mid(2), pg_temp.lk('re'), pg_temp.mid(1)) ->> 'ok')::boolean, 'a reply');
select pg_temp.want(not (public.send_message(pg_temp.c('ab'), pg_temp.mid(90), pg_temp.lk('re'), pg_temp.mid(2)) ->> 'ok')::boolean, 'no thread in a thread');
do $$ declare r jsonb := public.read_chat(pg_temp.c('ab')); t jsonb := public.read_chat(pg_temp.c('ab'), pg_temp.mid(1)); begin
  if jsonb_array_length(r -> 'messages') <> 1 or (r #>> '{messages,0,replies,n}')::int <> 1 or r #> '{messages,0,replies,who}' <> '["ben_msg"]' then raise exception 'TEST FAILED: the count of replies %', r; end if;
  if t -> 'root' ->> 'id' <> pg_temp.mid(1)::text or t #>> '{messages,0,id}' <> pg_temp.mid(2)::text then raise exception 'TEST FAILED: the thread %', t; end if;
end $$;

-- ---------- nobody else, by any number ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000054d1');
do $$ declare n bigint; begin
  for n in select id from ch loop
    perform pg_temp.want(public.read_chat(n) = '{"ok": false}' and public.chat_stamp(n) is null and not (public.mark_chat_read(n, 1) ->> 'ok')::boolean
      and not (public.send_message(n, gen_random_uuid(), pg_temp.lk('x')) ->> 'ok')::boolean, 'a stranger gets nothing');
  end loop;
  perform pg_temp.want(public.read_chat(987654321) = public.read_chat(pg_temp.c('ab')), 'the same answer for a chat that does not exist');
  perform pg_temp.want(not (public.react(pg_temp.mid(1), 'up', true) ->> 'ok')::boolean and not (public.who_reacted(pg_temp.mid(1)) ->> 'ok')::boolean and not (public.delete_message(pg_temp.mid(1)) ->> 'ok')::boolean
    and not (public.report_message(pg_temp.mid(1), 'unkind') ->> 'ok')::boolean, 'nor by a message');
  perform pg_temp.want(public.chat_with('ann_msg') = '{"ok": false}' and public.chat_with('ann_msg') = public.chat_with('nobody_here'), 'no chat without a friend');
  perform pg_temp.want(jsonb_array_length(public.my_messages()) = 0, 'and no copy');
end $$;
do $$ begin perform 1 from public.messages; raise exception 'TEST FAILED: the table is open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.chats; raise exception 'TEST FAILED: the chats are open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.can_read_chat('00000000-0000-0000-0000-0000000054a1', 1); raise exception 'TEST FAILED: a helper is open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.open_reported_messages('ann_msg'); raise exception 'TEST FAILED: anyone opens reports'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.push_due_messages(); raise exception 'TEST FAILED: anyone claims alerts'; exception when insufficient_privilege then null; end $$;

-- ---------- an adult and someone under 18 ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000054c1');
select pg_temp.want(public.chat_with('ann_msg') = '{"ok": false, "why": "ages"}', 'under 18 to an adult');
select pg_temp.want(not (public.my_chats() -> 'friends' -> 0 ->> 'can_write')::boolean, 'and the list says so');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
select pg_temp.want(public.chat_with('tia_msg') = '{"ok": false, "why": "ages"}', 'an adult to someone under 18');
reset role;
insert into public.chats (a, b) values ('00000000-0000-0000-0000-0000000054a1', '00000000-0000-0000-0000-0000000054c1');
insert into ch select 'at', id from public.chats where a = '00000000-0000-0000-0000-0000000054a1' and b = '00000000-0000-0000-0000-0000000054c1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
select pg_temp.want(not (public.send_message(pg_temp.c('at'), pg_temp.mid(90), pg_temp.lk('x')) ->> 'ok')::boolean, 'even in a chat from before one of them turned 18');

-- ---------- channels ----------
do $$ declare club bigint := (public.my_chats() #>> '{clubs,0,id}')::bigint; begin
  insert into ch values ('club', club);
  insert into ch select 'gen', (public.make_channel(club, '# Chatter') ->> 'chat')::bigint;
  insert into ch select 'car', (public.make_channel(club, 'car pools') ->> 'chat')::bigint;
  perform pg_temp.want(public.make_channel(club, 'chatter') ->> 'why' = 'taken' and public.make_channel(club, '<b>') ->> 'why' = 'name' and public.make_channel(club, 'general') ->> 'why' = 'taken', 'names');
end $$;
select pg_temp.want((public.send_message(pg_temp.c('gen'), pg_temp.mid(10), pg_temp.lk('early')) ->> 'ok')::boolean, 'in general');
select pg_temp.want((public.send_message(pg_temp.c('news'), pg_temp.mid(11), pg_temp.lk('news')) ->> 'ok')::boolean, 'the president writes in general');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054e1');
select pg_temp.want(public.delete_channel(pg_temp.c('gen')) = '{"ok": false}', 'not theirs to delete');
select pg_temp.want(not (public.send_message(pg_temp.c('news'), pg_temp.mid(90), pg_temp.lk('x'), p_official => true) ->> 'ok')::boolean, 'only the president posts as the club');
select pg_temp.want((public.react(pg_temp.mid(11), 'party', true) ->> 'ok')::boolean, 'anyone in the club reacts');
select pg_temp.want((public.send_message(pg_temp.c('gen'), pg_temp.mid(12), pg_temp.lk('cam')) ->> 'ok')::boolean, 'a member writes');
reset role;
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('club'), '00000000-0000-0000-0000-0000000054b1', 'skater');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054b1');
select pg_temp.want(jsonb_array_length(public.read_chat(pg_temp.c('gen')) -> 'messages') = 2, 'someone new reads everything before');

-- ---------- forwarding ----------
select pg_temp.want((public.send_message(pg_temp.c('car'), pg_temp.mid(20), null, null, pg_temp.mid(12)) ->> 'ok')::boolean, 'from a channel');
select pg_temp.want((public.send_message(pg_temp.c('ab'), pg_temp.mid(21), pg_temp.lk('look'), null, pg_temp.mid(12)) ->> 'ok')::boolean, 'to a friend');
select pg_temp.want(public.send_message(pg_temp.c('car'), pg_temp.mid(90), null, null, pg_temp.mid(1)) ->> 'why' = 'forward', 'never from a chat between friends');
select pg_temp.want(public.send_message(pg_temp.c('car'), pg_temp.mid(90), pg_temp.lk('mine'), null, pg_temp.mid(2)) ->> 'why' = 'forward', 'not even your own words');
select pg_temp.want(public.send_message(pg_temp.c('ab'), pg_temp.mid(90), null, null, pg_temp.mid(20)) ->> 'why' = 'forward', 'nor a forward of a forward');
do $$ declare f jsonb := public.read_chat(pg_temp.c('car')) #> '{messages,0,forwarded}'; begin
  if f ->> 'from' <> 'cam_msg' or f ->> 'channel' <> 'chatter' or f ->> 'body' <> pg_temp.lk('cam') then raise exception 'TEST FAILED: the forward %', f; end if; end $$;
reset role;
delete from public.club_members where user_id = '00000000-0000-0000-0000-0000000054a1' and club_id = pg_temp.c('club');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
do $$ declare f jsonb; begin
  select m -> 'forwarded' into f from jsonb_array_elements(public.read_chat(pg_temp.c('ab')) -> 'messages') m where m ->> 'id' = pg_temp.mid(21)::text;
  if f ->> 'body' <> pg_temp.lk('cam') or f ? 'from' or f ? 'channel' then raise exception 'TEST FAILED: outside the club it names %', f; end if;
end $$;
select pg_temp.want(public.read_chat(pg_temp.c('gen')) = '{"ok": false}' and not (public.send_message(pg_temp.c('gen'), pg_temp.mid(90), pg_temp.lk('x')) ->> 'ok')::boolean, 'out of the club, out of its channels at once');
select pg_temp.want(public.send_message(pg_temp.c('ab'), pg_temp.mid(90), null, null, pg_temp.mid(12)) ->> 'why' = 'forward', 'and can not forward from it');
reset role;
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('club'), '00000000-0000-0000-0000-0000000054a1', 'admin');

-- ---------- deleting wipes the words, and the forwards ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
select pg_temp.want((public.delete_message(pg_temp.mid(12)) ->> 'ok')::boolean, 'an admin deletes in a channel');
select pg_temp.want(not (public.delete_message(pg_temp.mid(2)) ->> 'ok')::boolean, 'but not in a chat with a friend');
select pg_temp.want(public.read_chat(pg_temp.c('car')) #> '{messages,0,forwarded}' = '{"gone": true}', 'the forward is empty');
select pg_temp.want((public.delete_message(pg_temp.mid(1)) ->> 'ok')::boolean, 'your own');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) #>> '{messages,0,gone}' = 'deleted' and not (public.read_chat(pg_temp.c('ab')) #> '{messages,0}') ? 'body', 'its place stays for the reply');
select pg_temp.want(jsonb_array_length(public.my_messages()) = 2, 'not in your own copy');
reset role;
select pg_temp.want((select body is not null from public.messages where id = pg_temp.mid(12)), 'kept two weeks for a report');

-- ---------- a report keeps the message as it was; a block closes the chat both ways ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000054b1');
select public.send_message(pg_temp.c('ab'), pg_temp.mid(30), pg_temp.lk('mean'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
select public.send_message(pg_temp.c('ab'), pg_temp.mid(31), pg_temp.lk('stop'));
select pg_temp.want(not (public.report_message(pg_temp.mid(31), 'unkind') ->> 'ok')::boolean, 'not your own');
select pg_temp.want(public.report_message(pg_temp.mid(30), 'nonsense') ->> 'why' = 'reason', 'a reason from the list');
select pg_temp.want(public.report_message(pg_temp.mid(30), 'unkind', false, true) = '{"ok": true}', 'reported');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}' and public.chat_with('ben_msg') = '{"ok": false}', 'blocked: closed for one');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054b1');
select pg_temp.want(public.read_chat(pg_temp.c('ab')) = '{"ok": false}' and not (public.send_message(pg_temp.c('ab'), pg_temp.mid(90), pg_temp.lk('x')) ->> 'ok')::boolean, 'and for the other');
do $$ declare m jsonb; begin
  select x into m from jsonb_array_elements(public.read_chat(pg_temp.c('gen')) -> 'messages') x where x ->> 'id' = pg_temp.mid(10)::text;
  if m is not null then raise exception 'TEST FAILED: across a block in a channel %', m; end if;
end $$;
reset role;
select pg_temp.want((select jsonb_array_length(items) = 1 and items -> 0 ->> 'body' = pg_temp.lk('mean') from public.message_reports where reported = '00000000-0000-0000-0000-0000000054b1'), 'only the one picked');
select pg_temp.want((select ended_at is not null from public.chats where id = pg_temp.c('ab')), 'the chat has ended');
update public.chats set ended_at = now() - interval '61 days' where id = pg_temp.c('ab');
select public.tidy_messages();
select pg_temp.want(not exists (select 1 from public.messages where chat_id = pg_temp.c('ab')) and exists (select 1 from public.message_reports where reported = '00000000-0000-0000-0000-0000000054b1'), 'forgotten after 60 days, the report kept');
delete from public.account_reports where reported = '00000000-0000-0000-0000-0000000054b1';
select pg_temp.want(not exists (select 1 from public.message_reports), 'dismissed together');

-- ---------- alerts: one line for each chat until read ----------
truncate public.message_alerts;
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
select public.send_message(pg_temp.c('news'), pg_temp.mid(40), pg_temp.lk('one'), p_official => true), public.send_message(pg_temp.c('news'), pg_temp.mid(41), pg_temp.lk('two'), p_official => true), public.send_message(pg_temp.c('gen'), pg_temp.mid(42), pg_temp.lk('quiet'));
reset role;
select pg_temp.want((select array_agg(p.username order by p.username) from public.message_alerts l join public.profiles p on p.id = l.user_id where l.chat_id = pg_temp.c('news')) = array['ben_msg', 'cam_msg', 'fin_msg', 'tia_msg'], 'the club, once each, the blocked one too');
select pg_temp.want((select count(*) > 0 and count(*) < 4 from public.message_alerts l where l.chat_id = pg_temp.c('gen')), 'a plain channel message too (0096), but not to the blocked one');

-- ---------- limits, the switch, two-step sign-in ----------
insert into public.messages (id, chat_id, sender, body) select pg_temp.mid(100 + n), pg_temp.c('gen'), '00000000-0000-0000-0000-0000000054e1', pg_temp.lk('many') from generate_series(1, 60) n;
select pg_temp.act_as('00000000-0000-0000-0000-0000000054e1');
select pg_temp.want(public.send_message(pg_temp.c('gen'), pg_temp.mid(90), pg_temp.lk('x')) ->> 'why' = 'slow', '20 a minute');
do $$ declare r jsonb := public.read_chat(pg_temp.c('gen')); o jsonb; begin
  if jsonb_array_length(r -> 'messages') <> 50 or not (r ->> 'more')::boolean then raise exception 'TEST FAILED: 50 at a time'; end if;
  o := public.read_chat(pg_temp.c('gen'), null, (r #>> '{messages,0,seq}')::bigint);
  if (o ->> 'more')::boolean or (o #>> '{messages,-1,seq}')::bigint >= (r #>> '{messages,0,seq}')::bigint then raise exception 'TEST FAILED: the ones before'; end if;
end $$;
select pg_temp.want(jsonb_array_length(public.my_messages()) >= 60, 'your own copy');
reset role;
update public.kill_switches set enabled = false where name = 'messages';
select pg_temp.act_as('00000000-0000-0000-0000-0000000054e1');
select pg_temp.want(public.my_chats() = '{"on": false}' and public.read_chat(pg_temp.c('gen')) = '{"ok": false, "why": "off"}', 'switched off');
reset role;
update public.kill_switches set enabled = true where name = 'messages';
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000054e1', 'role', 'authenticated', 'aal', 'aal1')::text, false);
set role authenticated;
do $$ begin perform public.my_chats(); raise exception 'TEST FAILED: no two-step'; exception when insufficient_privilege then null; end $$;
reset role;
set role anon;
do $$ begin perform public.read_chat(1); raise exception 'TEST FAILED: a visitor'; exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- the separate review (2026-12-22): hiding from a report, a club for two, what's left behind ----------
delete from public.messages where chat_id = pg_temp.c('gen');
select public.make_friends('00000000-0000-0000-0000-0000000054a3', '00000000-0000-0000-0000-0000000054a4');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a3');
insert into ch select 'kk', (public.chat_with('kit_msg') ->> 'chat')::bigint;
select public.send_message(pg_temp.c('kk'), pg_temp.mid(301), pg_temp.lk('threat')), public.send_message(pg_temp.c('kk'), pg_temp.mid(302), pg_temp.lk('more'));
select public.delete_message(pg_temp.mid(301));
select pg_temp.want(jsonb_array_length(public.read_chat(pg_temp.c('kk')) -> 'messages') = 1, 'gone for its writer');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a4');
select pg_temp.want(jsonb_array_length(public.read_chat(pg_temp.c('kk')) -> 'messages') = 1, 'and for the other: nothing in its place (0093)');
select pg_temp.want((public.read_chat(pg_temp.c('kk')) ->> 'deleted')::boolean and jsonb_array_length(public.deleted_messages(pg_temp.c('kk')) -> 'messages') = 1 and public.deleted_messages(pg_temp.c('kk')) #>> '{messages,0,can_report}' = 'true'
  and not (public.deleted_messages(pg_temp.c('kk')) #> '{messages,0}') ? 'body', 'the other can find it to report, not the words');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a1');
select pg_temp.want(public.deleted_messages(pg_temp.c('kk')) = '{"ok": false}', 'nobody outside the chat can');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a4');
select pg_temp.want(public.report_message(pg_temp.mid(301), 'under-13', false, false) = '{"ok": true}', 'a deleted message can be reported');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a3');
select public.remove_friend('kit_msg');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a4');
select pg_temp.want(public.read_chat(pg_temp.c('kk')) = '{"ok": false}' and public.my_chats() -> 'closed' = '["kid_msg"]', 'unfriended: closed, and still listed to report');
select pg_temp.want(public.report_message(pg_temp.mid(302), 'unkind', false, true) = '{"ok": true}', 'after the friendship ended');
reset role;
-- (One transaction here, so now() stands still: the block came after the words.)
update public.blocks set at = clock_timestamp() where user_id = '00000000-0000-0000-0000-0000000054a4';
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a4');
select pg_temp.want(public.report_closed_chat('kid_msg', 'unkind') = '{"ok": true}', 'after a block too');
select pg_temp.want(public.report_closed_chat('ann_msg', 'unkind') = '{"ok": false}' and public.report_closed_chat('nobody_x', 'unkind') = '{"ok": false}', 'only someone you had a chat with');
reset role;
select pg_temp.want((select reason = 'under-13' from public.account_reports where reported = '00000000-0000-0000-0000-0000000054a3'), '"seems under 13" is never replaced');
select pg_temp.want((select items @> jsonb_build_array(jsonb_build_object('body', pg_temp.lk('threat'), 'deleted', true)) from public.message_reports where reported = '00000000-0000-0000-0000-0000000054a3'), 'the deleted words are in the report');
update public.messages set gone_at = now() - interval '15 days' where id = pg_temp.mid(301);
select public.tidy_messages();
select pg_temp.want((select body is null from public.messages where id = pg_temp.mid(301)), 'wiped after 14 days');
with c as (insert into public.clubs (name, status, asked_by) values ('Just Us', 'approved', '00000000-0000-0000-0000-0000000054a2') returning id)
insert into public.club_members (club_id, user_id, role) select c.id, u.id::uuid, u.role from c, (values ('00000000-0000-0000-0000-0000000054a2', 'admin'), ('00000000-0000-0000-0000-0000000054a3', 'skater')) u(id, role);
insert into ch select 'us', id from public.clubs where name = 'Just Us';
insert into ch select 'usn', id from public.chats where club_id = pg_temp.c('us');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a2');
insert into ch select 'two', (public.make_channel(pg_temp.c('us'), 'just us') ->> 'chat')::bigint;
select pg_temp.want(not (public.send_message(pg_temp.c('two'), pg_temp.mid(310), pg_temp.lk('x')) ->> 'ok')::boolean and not (public.send_message(pg_temp.c('usn'), pg_temp.mid(310), pg_temp.lk('x')) ->> 'ok')::boolean, 'an adult and a teen, alone in a club');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a3');
select pg_temp.want(not (public.send_message(pg_temp.c('two'), pg_temp.mid(310), pg_temp.lk('x')) ->> 'ok')::boolean and (public.read_chat(pg_temp.c('two')) #>> '{chat,small}')::boolean, 'nor the teen, and the page can say why');
-- threads count as new for the people in them, until that thread is opened
select pg_temp.act_as('00000000-0000-0000-0000-0000000054e1');
select public.send_message(pg_temp.c('car'), pg_temp.mid(320), pg_temp.lk('root'));
reset role;
delete from public.messages where chat_id = pg_temp.c('car') and id <> pg_temp.mid(320);
select pg_temp.act_as('00000000-0000-0000-0000-0000000054f1');
select public.send_message(pg_temp.c('car'), pg_temp.mid(321), pg_temp.lk('reply'), pg_temp.mid(320));
select pg_temp.act_as('00000000-0000-0000-0000-0000000054e1');
select public.mark_chat_read(pg_temp.c('car'), 999999);
select pg_temp.want(public.read_chat(pg_temp.c('car')) -> 'threads' = jsonb_build_array(jsonb_build_object('id', pg_temp.mid(320), 'n', 1)), 'reading the channel leaves the reply new');
select public.mark_chat_read(pg_temp.c('car'), 999999, pg_temp.mid(320));
select pg_temp.want(public.read_chat(pg_temp.c('car')) -> 'threads' = '[]', 'opening the thread clears it');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054c1');
select pg_temp.want(public.read_chat(pg_temp.c('car')) -> 'threads' = '[]', 'nobody else is told');
-- a report about one person never keeps another who deleted their account
select pg_temp.act_as('00000000-0000-0000-0000-0000000054f1');
select public.report_message(pg_temp.mid(320), 'other', false, false);
reset role;
update public.message_reports set items = items || jsonb_build_array(jsonb_build_object('uid', '00000000-0000-0000-0000-0000000054a4', 'from', 'kit_msg', 'body', 'x', 'forwarded', null)) where reported = '00000000-0000-0000-0000-0000000054e1';
delete from auth.users where id = '00000000-0000-0000-0000-0000000054a4';
select pg_temp.want((select jsonb_array_length(items) = 1 and items::text not like '%kit_msg%' from public.message_reports where reported = '00000000-0000-0000-0000-0000000054e1'), 'their words left the report');
insert into public.messages (id, chat_id, sender, body) select pg_temp.mid(100 + n), pg_temp.c('gen'), '00000000-0000-0000-0000-0000000054e1', pg_temp.lk('many') from generate_series(1, 60) n;

-- ---------- the second look (2026-12-22) ----------
update public.club_members set user_id = '00000000-0000-0000-0000-0000000054f1' where club_id = pg_temp.c('us') and user_id = '00000000-0000-0000-0000-0000000054a3';
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a2');
select pg_temp.want((public.read_chat(pg_temp.c('two')) #>> '{chat,small}')::boolean, 'two adults: closed just the same, so it tells no ages');
reset role;
update public.club_members set user_id = '00000000-0000-0000-0000-0000000054a3' where club_id = pg_temp.c('us') and user_id = '00000000-0000-0000-0000-0000000054f1';
insert into public.club_members (club_id, user_id, role) values (pg_temp.c('us'), '00000000-0000-0000-0000-0000000054e1', 'skater'), (pg_temp.c('us'), '00000000-0000-0000-0000-0000000054f1', 'skater');
-- blocking an admin is no way to write what they can't delete
insert into public.blocks (user_id, blocked, at) values ('00000000-0000-0000-0000-0000000054f1', '00000000-0000-0000-0000-0000000054a2', now() - interval '1 hour');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054f1');
select pg_temp.want((public.send_message(pg_temp.c('two'), pg_temp.mid(330), pg_temp.lk('sneaky')) ->> 'ok')::boolean, 'four members: open');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a2');
select pg_temp.want(public.read_chat(pg_temp.c('two')) #>> '{messages,0,gone}' = 'hidden' and public.read_chat(pg_temp.c('two'))::text not like '%fin_msg%' and not (public.read_chat(pg_temp.c('two')) #> '{messages,0}') ? 'body', 'the admin sees a place, no name and no words');
select pg_temp.want(not (public.report_message(pg_temp.mid(330), 'other', false, false) ->> 'ok')::boolean, 'and learns no name by reporting it');
select pg_temp.want((public.delete_message(pg_temp.mid(330)) ->> 'ok')::boolean, 'and can delete it');
select pg_temp.want(public.read_chat(pg_temp.c('two'), pg_temp.mid(330))::text not like '%fin_msg%' and public.deleted_messages(pg_temp.c('two'))::text not like '%fin_msg%', 'deleting it names nobody either (0093)');
-- a threat, then the channel deleted, or the reader removed
select public.send_message(pg_temp.c('two'), pg_temp.mid(331), pg_temp.lk('threat-two'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a3');
select public.mark_chat_read(pg_temp.c('two'), 999999), public.mark_chat_read(pg_temp.c('usn'), 999999);
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a2');
select public.send_message(pg_temp.c('usn'), pg_temp.mid(332), pg_temp.lk('threat-news'));
select pg_temp.want((public.delete_channel(pg_temp.c('two')) ->> 'ok')::boolean and not (public.delete_channel(pg_temp.c('two')) ->> 'ok')::boolean, 'deleted once');
select pg_temp.want((public.make_channel(pg_temp.c('us'), 'just us') ->> 'ok')::boolean, 'its name is free again');
select public.remove_member(pg_temp.c('us'), 'kid_msg');
reset role;
update public.chat_reads set left_at = clock_timestamp() where left_at is not null;
insert into public.messages (id, chat_id, sender, body, at) values (pg_temp.mid(333), pg_temp.c('usn'), '00000000-0000-0000-0000-0000000054e1', pg_temp.lk('later'), clock_timestamp() + interval '1 hour');
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a3');
select pg_temp.want(public.read_chat(pg_temp.c('two')) = '{"ok": false}' and public.read_chat(pg_temp.c('usn')) = '{"ok": false}', 'closed');
select pg_temp.want(jsonb_array_length(public.my_chats() -> 'closed_channels') = 2 and public.my_chats() -> 'closed_channels' @> '[{"name": "just-us", "who": ["bad_msg"]}]', 'both listed to report');
select pg_temp.want(public.report_message(pg_temp.mid(333), 'other', false, false) = '{"ok": false}', 'nothing written after they left');
select pg_temp.want(public.report_closed_chat('cam_msg', 'other', pg_temp.c('usn')) = '{"ok": false}', 'nor its writer');
select pg_temp.want(public.report_closed_chat('bad_msg', 'unkind', pg_temp.c('two')) = '{"ok": true}', 'the deleted channel reported');
reset role;
-- (One transaction here, so now() stands still: the block came after the words.)
update public.blocks set at = clock_timestamp() where user_id = '00000000-0000-0000-0000-0000000054a3';
select pg_temp.act_as('00000000-0000-0000-0000-0000000054a3');
select pg_temp.want(public.report_closed_chat('bad_msg', 'unkind', pg_temp.c('usn')) = '{"ok": true}', 'both reported');
reset role;
select pg_temp.want((select items::text like '%' || pg_temp.lk('threat-two') || '%' and items::text like '%' || pg_temp.lk('threat-news') || '%' from public.message_reports where reported = '00000000-0000-0000-0000-0000000054a2'), 'with the words');
update public.chats set ended_at = now() - interval '15 days' where id = pg_temp.c('two');
select public.tidy_messages();
select pg_temp.want(not exists (select 1 from public.chats where id = pg_temp.c('two')), 'then gone');
select public.hold_chats('00000000-0000-0000-0000-0000000054a3');

-- ---------- an account deleted: its words go, others' replies stay ----------
insert into public.messages (id, chat_id, sender, body, parent) values (pg_temp.mid(200), pg_temp.c('gen'), '00000000-0000-0000-0000-0000000054a1', pg_temp.lk('kept'), pg_temp.mid(101));
delete from auth.users where id = '00000000-0000-0000-0000-0000000054e1';
select pg_temp.want((select bool_and(body is null and gone_at is not null and sender is null) from public.messages where id in (select pg_temp.mid(100 + n) from generate_series(1, 60) n)), 'no words left');
select pg_temp.want((select body is not null from public.messages where id = pg_temp.mid(200)), 'the reply stays');

select 'all message checks passed' as result;
