-- The sixth sweep's fixes (0085), and tries at getting something out of them. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000085' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Sixth Club' $$;
create function pg_temp.today() returns date language sql security definer as $$ select public.la_today() $$;
create function pg_temp.total() returns integer language sql as $$ select (public.my_progress() ->> 'total')::integer $$;
create function pg_temp.earns(s text) returns boolean language sql as $$ select (public.my_progress(s) #>> '{session,eligible}')::boolean $$;
-- A session of days ago as the account got it that evening, with no skills yet.
create function pg_temp.old_session(who text, sid text, ago integer, mins integer) returns void language plpgsql security definer as $$
begin
  perform set_config('session_replication_role', 'replica', true);
  insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at)
    select pg_temp.id(who), sid, public.la_today() - ago, mins, t, t from (select (public.la_today() - ago + time '20:00') at time zone 'America/Los_Angeles' as t) x;
  perform set_config('session_replication_role', 'origin', true);
end;
$$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
-- club_challenge_sweep.sql runs before this on the same database and leaves these off.
alter table public.practice_sessions enable trigger user;
insert into auth.users (id, email) select pg_temp.id(x), 'six.' || x || '@example.com' from unnest(array['a1','c1','c2','c3','51','52','53','e1','e2','e3','e4','e5','b1','b2','d1','f1','f2','f3']) x;
insert into public.profiles (id, username, age_band, created_at) select u.id, 'six_' || right(u.id::text, 2), '18+', now() - interval '60 days' from auth.users u where u.email like 'six.%';
insert into public.clubs (name, status, asked_by, checked_at) values ('Sixth Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role, since)
  select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' when 'c1' then 'coach' when 'c2' then 'coach' when 'c3' then 'coach' else 'skater' end, now() - interval '50 days'
  from unnest(array['a1','c1','c2','c3','51','52','53','f1','f2','f3']) x;
insert into public.coach_links (coach, student, club_id) select pg_temp.id(c), pg_temp.id(s), pg_temp.club() from unnest(array['c1','c2','c3']) c, unnest(array['51','52']) s;
insert into public.coach_shares (student, coach, sessions, skills, landed, homework, notes) select pg_temp.id(s), pg_temp.id(c), true, true, true, true, true from unnest(array['c1','c2','c3']) c, unnest(array['51','52']) s;

-- ---------- a coach's account goes: what they sent stays, without their name ----------
select pg_temp.act_as('c1');
select pg_temp.want((public.give_homework(s, 'basic-1.march', null, null, 3, date_trunc('week', pg_temp.today())::date) ->> 'ok')::boolean and (public.send_cue_card(s, array['Knees soft']) ->> 'ok')::boolean, 'the coach sends both') from unnest(array['six_51', 'six_52']) s;
select pg_temp.act_as('c2');
select pg_temp.want((public.give_homework(s, 'basic-1.march', null, null, 2, date_trunc('week', pg_temp.today())::date) ->> 'ok')::boolean and (public.send_cue_card(s, array['Look up']) ->> 'ok')::boolean, 'and so does another') from unnest(array['six_51', 'six_52']) s;
reset role;
insert into public.coach_clip_notes (coach, student, jump, level, frame, drawing, cues) select pg_temp.id(c), pg_temp.id('51'), 'waltz', 1, 3, '[]', array['Tall landing'] from unnest(array['c1', 'c2']) c;
create temp table had (who text primary key, total integer);
grant all on had to authenticated;
select pg_temp.act_as('51');
insert into public.practice_sessions (id, date, minutes, saved_at) values ('hw', pg_temp.today(), 60, now());
insert into public.practice_entries (session_id, position, skill_id, stars) values ('hw', 0, 'basic-1.march', 3);
insert into had values ('51', pg_temp.total());
select pg_temp.want((public.my_progress('hw') #>> '{session,homework}')::integer = 2, 'both homeworks done');
select pg_temp.want(jsonb_array_length(public.my_clips() -> 'notes') = 2 and public.my_clips() #>> '{notes,0,gone}' = 'false', 'and two clip notes, each with a coach');
select pg_temp.act_as('52');
insert into public.practice_sessions (id, date, minutes, saved_at) values ('hw', pg_temp.today(), 60, now());
insert into public.practice_entries (session_id, position, skill_id, stars) values ('hw', 0, 'basic-1.march', 3);
insert into had values ('52', pg_temp.total());
-- 52 blocks the first coach, and the owner closes the second one's account: neither shows from here on.
select public.block_user('six_c1');
select pg_temp.want(jsonb_array_length(public.my_coaching() -> 'homework') = 1 and jsonb_array_length(public.my_coaching() -> 'cues') = 1, 'the blocked coach''s are hidden');
reset role;
update public.profiles set closed_at = now() - interval '31 days' where id = pg_temp.id('c2');
-- Someone whose username is the word a missing name shows as.
insert into auth.users (id, email) values (pg_temp.id('99'), 'six.99@example.com');
insert into public.profiles (id, username, age_band) values (pg_temp.id('99'), 'someone', '18+');

select pg_temp.act_as('c1');
select public.delete_my_account();
reset role;
select public.forget_closed();
select pg_temp.want(not exists (select 1 from auth.users where id in (pg_temp.id('c1'), pg_temp.id('c2'))), 'both coaches are gone');

select pg_temp.act_as('51');
select pg_temp.want(pg_temp.total() = (select total from had where who = '51'), 'the homework''s XP stays');
select pg_temp.want((public.my_progress('hw') #>> '{session,homework}')::integer = 2, 'and the session still says so');
select pg_temp.want((select jsonb_array_length(v -> 'homework') = 1 and v #>> '{homework,0,coach}' = 'someone' and v #>> '{homework,0,gone}' = 'true' and v #>> '{homework,0,done}' is not null and v #>> '{homework,0,target_stars}' = '3'
  and jsonb_array_length(v -> 'cues') = 1 and v #>> '{cues,0,cues,0}' = 'Knees soft' and v #>> '{cues,0,gone}' = 'true' and v::text not like '%six_c1%' from public.my_coaching() v), 'homework and cue card stay with no name, and a closed coach''s don''t come back');
select pg_temp.want((select jsonb_array_length(v -> 'notes') = 1 and v #>> '{notes,0,gone}' = 'true' and v::text not like '%six_c1%' from public.my_clips() v), 'and the clip note');
select pg_temp.want(jsonb_array_length(public.my_coach_clips() -> 'notes_got') = 1 and public.my_coach_clips()::text not like '%six_c1%', 'the download has it too, with no name');
-- Reporting one tells on nobody, least of all the skater named "someone".
select pg_temp.want(public.report_cue((public.my_coaching() #>> '{cues,0,id}')::bigint) ->> 'why' = 'gone' and public.report_clip_note((public.my_clips() #>> '{notes,0,id}')::bigint) ->> 'why' = 'gone', 'nobody left to report');
reset role;
select pg_temp.want(not exists (select 1 from public.account_reports where reported = pg_temp.id('99')), 'and no one else is');

select pg_temp.act_as('52');
select pg_temp.want(pg_temp.total() = (select total from had where who = '52'), 'XP stays after a block too');
select pg_temp.want((select v -> 'homework' = '[]'::jsonb and v -> 'cues' = '[]'::jsonb from public.my_coaching() v), 'and a blocked coach''s cards don''t come back when the coach goes');
-- A coach still here sees nothing of it, and neither does anyone who takes the old name.
select pg_temp.act_as('c3');
select pg_temp.want(public.coach_view('six_51') -> 'homework' = '[]'::jsonb, 'another coach doesn''t see it');
reset role;
insert into auth.users (id, email) values (pg_temp.id('98'), 'six.98@example.com');
insert into public.profiles (id, username, age_band) values (pg_temp.id('98'), 'six_c1', '18+');
select pg_temp.act_as('98');
select pg_temp.want(not (public.coach_view('six_51') ->> 'ok')::boolean and public.my_coaching() -> 'homework' = '[]'::jsonb and public.my_coach_clips() -> 'notes_written' = '[]'::jsonb, 'someone with the old name gets nothing');
select pg_temp.act_as('51');
select pg_temp.want(public.my_coaching() #>> '{homework,0,coach}' = 'someone', 'and isn''t named as the coach');
do $$
declare t text;
begin
  foreach t in array array['homework', 'cue_cards', 'coach_clip_notes'] loop
    begin
      execute 'select 1 from public.' || t;
      raise exception 'TEST FAILED: a skater read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end;
$$;
-- Unlinking still keeps them, and a skater who goes takes theirs along.
select public.delete_my_account();
reset role;
select pg_temp.want(not exists (select 1 from public.homework where student = pg_temp.id('51')) and not exists (select 1 from public.cue_cards where student = pg_temp.id('51')) and not exists (select 1 from public.coach_clip_notes where student = pg_temp.id('51')), 'the skater''s own go with the skater');

-- ---------- Double XP for a week's homework doesn't wait for homework the skater can't see ----------
reset role;
insert into public.homework (coach, student, skill_id, target_stars, week, put_away) values
  (pg_temp.id('a1'), pg_temp.id('f3'), 'basic-1.march', 3, date_trunc('week', pg_temp.today())::date, false), (null, pg_temp.id('f3'), 'basic-1.dip', 3, date_trunc('week', pg_temp.today())::date, true);
select pg_temp.act_as('f3');
insert into public.practice_sessions (id, date, minutes, saved_at) values ('hw', pg_temp.today(), 60, now());
insert into public.practice_entries (session_id, position, skill_id, stars) values ('hw', 0, 'basic-1.march', 3);
select public.my_progress('hw') is not null;
reset role;
select pg_temp.want(exists (select 1 from public.double_earned where user_id = pg_temp.id('f3') and key like 'homework:%'), 'the week''s homework is done');

-- ---------- skills that arrive days late ----------
-- e1 and e2 skated the same. e1's skills reach the account four days on; e2's never do.
select pg_temp.old_session(x, 'bare', 4, 60) from unnest(array['e1', 'e2']) x;
insert into public.homework (coach, student, skill_id, target_stars, week) select pg_temp.id('c3'), pg_temp.id(x), 'basic-1.march', 3, date_trunc('week', pg_temp.today() - 4)::date from unnest(array['e1', 'e2']) x;
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club(), pg_temp.id(x), 'skater', now() - interval '50 days' from unnest(array['e1', 'e2']) x;
select pg_temp.act_as('e1');
insert into had values ('e1', pg_temp.total());
select pg_temp.want(pg_temp.total() >= 80 and pg_temp.earns('bare'), 'its minutes earned');
-- Several at once, saying they aren't late.
insert into public.practice_entries (session_id, position, skill_id, landed, stars, target_landed, target_of, late) values
  ('bare', 0, 'pre-free-skate.waltz-jump', 5, 0, 3, 5, false), ('bare', 1, 'basic-1.march', null, 5, null, null, false), ('bare', 2, 'pre-free-skate.spin', null, 4, null, null, false);
select pg_temp.want((select count(*) = 3 and bool_and(late) from public.practice_entries where session_id = 'bare'), 'all three are marked, whatever was sent');
select pg_temp.want(pg_temp.earns('bare') and pg_temp.total() = (select total from had where who = 'e1'), 'the minutes keep their XP, and the skills and homework earn nothing');
select pg_temp.want((select (p ->> 'practiced')::integer + (p ->> 'targets')::integer + (p ->> 'solids')::integer + (p ->> 'firsts')::integer + (p ->> 'landed')::integer = 0 from (select public.my_progress('bare') #> '{session,parts}' p) x), 'no part of it counts');
-- The rest of a big session in a second request, as the phone sends them.
insert into public.practice_entries (session_id, position, skill_id, stars) values ('bare', 0, 'pre-free-skate.waltz-jump', 0), ('bare', 3, 'basic-1.dip', 5)
  on conflict (user_id, session_id, position) do update set skill_id = excluded.skill_id, stars = excluded.stars;
-- Trying to make them count: changed, unmarked, moved into today's session, taken out.
update public.practice_entries set late = false, stars = 5, landed = 90 where session_id = 'bare' and position = 3;
select pg_temp.want((select count(*) = 4 and bool_and(late) from public.practice_entries where session_id = 'bare') and pg_temp.earns('bare') and pg_temp.total() = (select total from had where who = 'e1'), 'a mark can''t be taken off');
delete from public.practice_entries where session_id = 'bare' and position = 1;
select pg_temp.want(pg_temp.earns('bare') and pg_temp.total() = (select total from had where who = 'e1'), 'taking a late one out changes nothing');
-- From here e1 and e2 do the same, and e1 is never a point ahead.
insert into public.practice_sessions (id, date, minutes, saved_at) values ('now', pg_temp.today(), 30, now());
update public.practice_entries set session_id = 'now', position = 7 where session_id = 'bare' and position = 3;
insert into public.practice_entries (session_id, position, skill_id, landed, stars) values ('now', 0, 'pre-free-skate.waltz-jump', 1, 0), ('now', 1, 'pre-free-skate.spin', null, 4);
update had set total = pg_temp.total() where who = 'e1';
select pg_temp.act_as('e2');
insert into public.practice_sessions (id, date, minutes, saved_at) values ('now', pg_temp.today(), 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed, stars) values ('now', 0, 'pre-free-skate.waltz-jump', 1, 0), ('now', 1, 'pre-free-skate.spin', null, 4);
select pg_temp.want(pg_temp.total() = (select total from had where who = 'e1'), 'late skills are worth exactly nothing, then and later');
-- Its minutes changed after the window: that still costs it.
select pg_temp.act_as('e1');
update public.practice_sessions set minutes = 120 where id = 'bare';
select pg_temp.want(not pg_temp.earns('bare'), 'changing its minutes is a late edit still');

-- A session that had its skills on time: one added, changed or taken out later is a late edit, as before.
reset role;
select pg_temp.old_session('e3', 'full' || n, 4 + n, 30) from generate_series(1, 4) n;
set session_replication_role = replica;
insert into public.practice_entries (user_id, session_id, position, skill_id, stars) select pg_temp.id('e3'), 'full' || n, 0, 'basic-1.march', 2 from generate_series(1, 4) n;
set session_replication_role = default;
select pg_temp.act_as('e3');
insert into public.practice_entries (session_id, position, skill_id, stars) values ('full1', 0, 'basic-1.march', 2) on conflict (user_id, session_id, position) do update set skill_id = excluded.skill_id, stars = excluded.stars;
select pg_temp.want(pg_temp.earns('full1'), 'sent again unchanged, nothing changes');
insert into public.practice_entries (session_id, position, skill_id, stars) values ('full1', 0, 'basic-1.march', 2), ('full1', 1, 'basic-1.dip', 5) on conflict (user_id, session_id, position) do update set skill_id = excluded.skill_id, stars = excluded.stars;
update public.practice_entries set stars = 5 where session_id = 'full2';
delete from public.practice_entries where session_id = 'full3';
insert into public.practice_entries (session_id, position, skill_id, stars) values ('full3', 0, 'basic-1.dip', 5);
select pg_temp.want(not pg_temp.earns('full1') and not pg_temp.earns('full2') and not pg_temp.earns('full3') and pg_temp.earns('full4'), 'each late edit costs its session');
select pg_temp.want((select not bool_or(late) from public.practice_entries where session_id <> 'full3'), 'and marks nothing');
-- A whole session that arrives late earns nothing, and its skills are still what the skater could already do.
insert into public.practice_sessions (id, date, minutes, saved_at) values ('slow', pg_temp.today() - 9, 60, now() - interval '9 days'), ('now', pg_temp.today(), 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed) values ('slow', 0, 'pre-free-skate.waltz-jump', 3), ('now', 0, 'pre-free-skate.waltz-jump', 1);
select pg_temp.want(not pg_temp.earns('slow') and (select not late from public.practice_entries where session_id = 'slow'), 'not marked, and not paid');
-- A skill moved out of an old session into today's changes the old one too.
update public.practice_entries set session_id = 'now', position = 6 where session_id = 'full4';
select pg_temp.want(not pg_temp.earns('full4') and pg_temp.earns('now'), 'moving a skill out of an old session is a late edit of it');
do $$
begin
  perform public.mark_late_entry();
  raise exception 'TEST FAILED: a skater ran the mark';
exception when insufficient_privilege then null;
end;
$$;

-- A log moved in from before the account is still what the skater could do: an old jump isn't paid as a first.
reset role;
update public.profiles set created_at = now() - interval '1 day' where id = pg_temp.id('e4');
select pg_temp.act_as('e4');
insert into public.practice_sessions (id, date, minutes, saved_at, before_account) values ('before', pg_temp.today() - 20, 60, now() - interval '20 days', true);
insert into public.practice_entries (session_id, position, skill_id, landed, stars) values ('before', 0, 'pre-free-skate.waltz-jump', 3, 0), ('before', 1, 'pre-free-skate.spin', null, 5);
insert into public.practice_sessions (id, date, minutes, saved_at) values ('now', pg_temp.today(), 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed, stars) values ('now', 0, 'pre-free-skate.waltz-jump', 1, 0), ('now', 1, 'pre-free-skate.spin', null, 4);
select pg_temp.want((select not bool_or(late) from public.practice_entries), 'nothing from before is marked');
select pg_temp.want((select (p ->> 'firsts')::integer = 0 and (p ->> 'solids')::integer = 0 from (select public.my_progress('now') #> '{session,parts}' p) x), 'and none of it is new');
-- Nor when it got here in time for its own day, but was skated before the account, and its skills came later.
reset role;
update public.profiles set created_at = (pg_temp.today() - 1 + time '09:00') at time zone 'America/Los_Angeles' where id = pg_temp.id('e5');
set session_replication_role = replica;
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at) select pg_temp.id('e5'), 'before', pg_temp.today() - 3, 60, t, t from (select (pg_temp.today() - 1 + time '10:00') at time zone 'America/Los_Angeles' as t) x;
set session_replication_role = default;
select pg_temp.act_as('e5');
insert into public.practice_entries (session_id, position, skill_id, landed) values ('before', 0, 'pre-free-skate.waltz-jump', 3);
insert into public.practice_sessions (id, date, minutes, saved_at) values ('now', pg_temp.today(), 30, now());
insert into public.practice_entries (session_id, position, skill_id, landed) values ('now', 0, 'pre-free-skate.waltz-jump', 1);
select pg_temp.want((select not bool_or(late) from public.practice_entries) and public.my_progress('now') #>> '{session,parts,firsts}' = '0', 'an old jump stays old');

-- ---------- the time to sharpen ----------
reset role;
create function pg_temp.pair(lim integer, start_min integer) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', 'p-1', 'kind', 'classic', 'blades', '', 'limitMin', lim, 'since', jsonb_build_object('at', to_jsonb((pg_temp.today() - 40 + time '12:00') at time zone 'America/Los_Angeles'), 'day', pg_temp.today() - 40), 'startMin', start_min, 'alerted', '', 'remindAt', 0));
$$;
create function pg_temp.blades(who text) returns integer language sql security definer as $$ select public.blade_minutes(k.user_id, k.pairs -> 0, k.sharpenings) from public.skates k where k.user_id = pg_temp.id(who) $$;
create function pg_temp.rang(who text) returns text language sql security definer as $$ select coalesce(string_agg(a.minutes || case when a.pushed_at is null then ' waiting' else ' sent' end, ', ' order by a.id), 'none') from public.sharpen_alerts a where a.user_id = pg_temp.id(who) $$;
grant execute on all functions in schema pg_temp to public;
-- Sharpened at noon ten days ago, with a timed session that ended before it, one typed in before it, and one after it.
set session_replication_role = replica;
insert into public.skates (user_id, current_pair, pairs, sharpenings, updated_at) values (pg_temp.id('b1'), 'p-1', pg_temp.pair(600, 0),
  jsonb_build_array(jsonb_build_object('id', 's-1', 'pairId', 'p-1', 'at', to_jsonb((pg_temp.today() - 10 + time '12:00') at time zone 'America/Los_Angeles'), 'day', pg_temp.today() - 10, 'min', 0, 'shop', '', 'hollow', '')), now());
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at, started_at, ended_at, skates_id)
  select pg_temp.id('b1'), x.id, pg_temp.today() - 10, x.mins, d + x.saved, d + x.synced, d + x.began, d + x.done, 'p-1'
  from (select (pg_temp.today() - 10)::timestamp at time zone 'America/Los_Angeles' as d) t,
    (values ('timed', 120, interval '10 hours', interval '10 hours', interval '8 hours', interval '10 hours'), ('typed', 120, interval '11 hours', interval '11 hours', null, null), ('after', 60, interval '15 hours', interval '15 hours', null, null)) x(id, mins, saved, synced, began, done);
set session_replication_role = default;
select pg_temp.want(pg_temp.blades('b1') = 60, 'only what came after the sharpening');
select pg_temp.act_as('b1');
update public.practice_sessions set note = 'Fixed later', saved_at = now() where id in ('timed', 'typed');
select pg_temp.want(pg_temp.blades('b1') = 60, 'fixing a note moves nothing onto fresh blades');
-- Logged at nine with no signal, reached the account today, and changed after that: still from before the sharpening. Nobody sets the time.
insert into public.practice_sessions (id, date, minutes, saved_at, skates_id) values ('offline', pg_temp.today() - 10, 45, (pg_temp.today() - 10 + time '09:00') at time zone 'America/Los_Angeles', 'p-1');
update public.practice_sessions set note = 'Fixed later', saved_at = now(), first_saved_at = now() where id = 'offline';
select pg_temp.want(pg_temp.blades('b1') = 60 and (select first_saved_at < now() - interval '9 days' from public.practice_sessions where id = 'offline'), 'nor one that synced late and was then changed');
delete from public.practice_sessions where id = 'offline';
-- Reached the account long after it was skated: the earlier of the two times.
reset role;
set session_replication_role = replica;
update public.practice_sessions set first_saved_at = null, first_synced_at = now(), saved_at = (date + time '09:00') at time zone 'America/Los_Angeles' where user_id = pg_temp.id('b1') and id = 'typed';
select pg_temp.want(pg_temp.blades('b1') = 60, 'nor does syncing late');
-- A row with no first time kept, from before the account noted it.
update public.practice_sessions set first_synced_at = null where user_id = pg_temp.id('b1') and id = 'typed';
select pg_temp.want(pg_temp.blades('b1') = 60, 'nor a missing time');
set session_replication_role = default;
-- An end time put right counts at once, even on its own.
select pg_temp.act_as('b1');
update public.skates set pairs = pg_temp.pair(600, 0) , updated_at = now();
insert into public.practice_sessions (id, date, minutes, saved_at, skates_id) values ('fill', pg_temp.today() - 9, 480, now(), 'p-1');
select pg_temp.want(pg_temp.rang('b1') = 'none' and pg_temp.blades('b1') = 540, 'an hour short');
update public.practice_sessions set ended_at = (date + time '13:00') at time zone 'America/Los_Angeles' where id = 'timed';
select pg_temp.want(pg_temp.rang('b1') = '660 waiting', 'the end time is one of the things that asks');

-- A limit raised after the alert.
reset role;
insert into public.skates (user_id, current_pair, pairs, sharpenings, updated_at) values (pg_temp.id('b2'), 'p-1', pg_temp.pair(1200, 1150), '[]', now());
select pg_temp.act_as('b2');
insert into public.practice_sessions (id, date, minutes, saved_at, skates_id) values ('r1', pg_temp.today() - 3, 100, now(), 'p-1');
select pg_temp.want(pg_temp.rang('b2') = '1250 waiting', 'due at 20 hours');
reset role;
update public.sharpen_alerts set pushed_at = now() where user_id = pg_temp.id('b2');
select pg_temp.act_as('b2');
insert into public.practice_sessions (id, date, minutes, saved_at, skates_id) values ('r2', pg_temp.today() - 3, 30, now(), 'p-1');
update public.skates set pairs = pg_temp.pair(1240, 1150), updated_at = now();
select pg_temp.want(pg_temp.rang('b2') = '1250 sent', 'no second one for a limit that was already passed');
update public.skates set pairs = pg_temp.pair(1270, 1150), updated_at = now();
select pg_temp.want(pg_temp.rang('b2') = '1250 sent', 'nor for one between the alert and what has been skated since');
update public.skates set pairs = pg_temp.pair(1800, 1150), updated_at = now();
insert into public.practice_sessions (id, date, minutes, saved_at, skates_id) values ('r3', pg_temp.today() - 3, 480, now(), 'p-1');
select pg_temp.want(pg_temp.rang('b2') = '1250 sent', 'nor before the new limit');
insert into public.practice_sessions (id, date, minutes, saved_at, skates_id) values ('r4', pg_temp.today() - 2, 60, now(), 'p-1');
select pg_temp.want(pg_temp.rang('b2') = '1820 waiting', 'one more at 30 hours');
reset role;
set role service_role;
select pg_temp.want((select count(*) = 0 from jsonb_array_elements(public.push_due_sharpen()) x where x ->> 'minutes' = '1250'), 'the old one isn''t said again');
reset role;
-- A loop: the same limits over and over, and the record sent again.
select pg_temp.act_as('b2');
do $$
begin
  for i in 1..20 loop
    update public.skates set pairs = pg_temp.pair(1200, 1150), updated_at = now();
    update public.skates set pairs = pg_temp.pair(1800, 1150), updated_at = now();
    update public.practice_sessions set saved_at = now(), minutes = 60 - i % 2 where id = 'r4';
  end loop;
end;
$$;
select pg_temp.want(pg_temp.rang('b2') = '1820 sent', 'changing it back and forth rings nothing');

-- ---------- off ice work before joining ----------
reset role;
update public.profiles set created_at = now() where id = pg_temp.id('d1');
select pg_temp.act_as('d1');
select pg_temp.want(public.log_off_ice(pg_temp.today() - n, 'balance', 20) = jsonb_build_object('ok', false, 'why', 'Off ice work counts from the day you joined.'), 'the true reason') from generate_series(1, 2) n;
select pg_temp.want(public.log_off_ice(pg_temp.today() - 3, 'balance', 20) ->> 'why' = 'Off ice work can be logged for today or the 2 days before.' and (public.log_off_ice(pg_temp.today(), 'balance', 20) ->> 'ok')::boolean, 'the old reason where it''s true, and today is fine');

-- ---------- who came to a fundraiser ----------
reset role;
insert into public.club_fundraisers (club_id, name, place, day, starts, ends, each, people, made_by) values (pg_temp.club(), 'Six Sale', 'Lobby', pg_temp.today() - 2, '13:00', '15:00', 60, 3, pg_temp.id('a1'));
insert into public.fundraiser_places (fundraiser_id, slot, user_id) select f.id, 0, pg_temp.id(x) from public.club_fundraisers f, unnest(array['f1', 'f2', 'f3']) x where f.name = 'Six Sale';
insert into public.club_hours (club_id, user_id, fundraiser_id, slot, what, day, asked, minutes, state, decided_by, decided_at)
  select pg_temp.club(), pg_temp.id(x), f.id, 0, f.name, f.day, 60, case x when 'f1' then 60 else 0 end, case x when 'f1' then 'yes' else 'no' end, pg_temp.id('a1'), now() from public.club_fundraisers f, unnest(array['f1', 'f2']) x where f.name = 'Six Sale';
create function pg_temp.came(who text) returns boolean language plpgsql as $$
begin
  perform pg_temp.act_as(who);
  return (select (x ->> 'came')::boolean from jsonb_array_elements(public.club_fundraisers_list(pg_temp.club()) -> 'list') x where x ->> 'name' = 'Six Sale' and x ->> 'mine' = '1');
end;
$$;
select pg_temp.want(pg_temp.came('f1'), 'approved: came');
select pg_temp.want(pg_temp.came('f2') is false, 'marked as not coming');
select pg_temp.want(pg_temp.came('f3') is false, 'not looked at yet');
reset role;
