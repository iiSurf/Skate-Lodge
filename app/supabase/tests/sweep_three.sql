-- The third sweep's fixes (0059), each tried in a real Postgres on its own fresh copy of the migrated database. Made-up people only.
-- One connection can't show two people at the same moment, so for those (D18) it checks what is held and in which order.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000059' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.lk(x text) returns text language sql as $$ select '1.1.' || rpad(x, 60, 'x') $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select ('59000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
-- How many of the locks named here this transaction holds.
create function pg_temp.held(keys text[]) returns bigint language sql as $$
  select count(distinct k) from unnest(keys) k join pg_catalog.pg_locks l on l.locktype = 'advisory' and coalesce(l.pid, pg_backend_pid()) = pg_backend_pid() and l.objsubid = 1
    and ((l.classid::bigint << 32) | l.objid::bigint) = hashtextextended(k, 0);
$$;
create function pg_temp.pair(a text, b text) returns text language sql as $$ select 'pair:' || least(pg_temp.id(a), pg_temp.id(b))::text || greatest(pg_temp.id(a), pg_temp.id(b))::text $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true where name in ('signups', 'messages', 'push', 'club_starts', 'shared_updates', 'shop_suggestions');
insert into auth.users (id, email) select pg_temp.id(x), 's3.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6','a7','d1']) x;
insert into public.profiles (id, username, age_band, adult_from, created_at) select pg_temp.id(x), n, '18+', '2008-01-01', now() - interval '300 days'
  from (values ('a1','pat_s3'),('a2','al_s3'),('a3','bo_s3'),('a4','cy_s3'),('a5','di_s3'),('a6','ed_s3'),('a7','flo_s3'),('d1','olly_s3')) v(x, n);
insert into public.staff (user_id, role) values (pg_temp.id('d1'), 'owner');
insert into auth.mfa_factors (user_id) select pg_temp.id('d1');
update public.kill_switches set enabled = false where name = 'signups';
create temp table ids (k text primary key, id bigint);
grant all on ids to public;

-- ---------- A1: a full code, and an account it opened ----------
with c as (insert into public.clubs (name, status, asked_by, grown) values ('Sweep Three Club', 'approved', pg_temp.id('a1'), true) returning id)
insert into ids select 'club', id from c;
insert into public.club_members (club_id, user_id, role) select id, pg_temp.id('a1'), 'admin' from ids where k = 'club';
insert into public.club_links (club_id, code, expires_at, used, most) select id, 'SWEEPTHREE', now() + interval '7 days', 5, 5 from ids where k = 'club'
  on conflict (club_id) do update set code = excluded.code, expires_at = excluded.expires_at, used = 5, most = 5;
insert into public.club_code_accounts (user_id, code) values (pg_temp.id('a2'), 'SWEEPTHREE'), (pg_temp.id('a4'), 'ANOTHERONE');
select pg_temp.act_as('a2');
select pg_temp.want((public.see_club_link('sweepthree') ->> 'ok')::boolean, 'A1: a full code opens for whoever holds a place');
select pg_temp.act_as('a3');
select pg_temp.want(public.see_club_link('SWEEPTHREE') ->> 'why' = 'code', 'A1: and for nobody else');
select pg_temp.act_as('a4');
select pg_temp.want(public.see_club_link('SWEEPTHREE') ->> 'why' = 'code', 'A1: a place held with another code is no good here');
reset role;
update public.club_links set expires_at = now() - interval '1 minute' where code = 'SWEEPTHREE';
select pg_temp.act_as('a2');
select pg_temp.want(public.see_club_link('SWEEPTHREE') ->> 'why' = 'code', 'A1: an old code is old for everyone');

-- ---------- B1: the weekly goal ----------
select pg_temp.act_as('a1');
do $$ declare wk date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date; r jsonb; begin
  r := public.set_weekly_goal(5); r := public.set_weekly_goal(2);
  if (r ->> 'from_week')::date <> wk + 7 then raise exception 'TEST FAILED: B1: a lower goal starts next week: %', r; end if;
  r := public.set_weekly_goal(5);
end $$;
reset role;
select pg_temp.want((select array_agg(g.goal order by g.from_week) = '{5}' from public.weekly_goals g where g.user_id = pg_temp.id('a1')), 'B1: raising it back leaves no lower goal for Monday');
select pg_temp.act_as('a1');
select public.set_weekly_goal(4);
reset role;
select pg_temp.want((select array_agg(g.goal order by g.from_week) = '{5,4}' from public.weekly_goals g where g.user_id = pg_temp.id('a1')), 'B1: this week''s goal stays when a lower one is chosen');

-- ---------- B17: alerts by skater ----------
insert into public.sharpen_alerts (user_id, pair_id, cut_at, minutes) select pg_temp.id(x), 'pair-1', now() - interval '1 day', 600 from unnest(array['a5','a2','a7','a1','a4','a6','a3']) x;
select public.push_due_sharpen();
select pg_temp.want((select array_agg(s.user_id order by s.ctid) = array_agg(s.user_id order by s.user_id) and count(*) = 7 from public.push_sends s), 'B17: the day''s counts are taken in the skaters'' order');

-- ---------- B21: clips ----------
insert into public.club_members (club_id, user_id, role) select id, pg_temp.id('a2'), 'skater' from ids where k = 'club';
insert into public.coach_links (coach, student, club_id) select pg_temp.id('a1'), pg_temp.id('a2'), id from ids where k = 'club';
create function pg_temp.send() returns jsonb language sql as $$ select public.clip_start('pat_s3', 'video', 1000, 4, 60, '{"jump":"waltz","level":"1"}', null) $$;
grant execute on function pg_temp.send() to public;
do $$ declare r jsonb; begin
  for n in 1..2 loop
    perform pg_temp.act_as('a2');
    r := pg_temp.send();
    if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: B21: send % after failures: %', n, r; end if;
    -- by the server when the file is no good, or by the skater
    if n % 2 = 0 then perform public.clip_delete((r ->> 'id')::uuid); else reset role; perform public.clip_refuse((r ->> 'id')::uuid); end if;
  end loop;
  reset role;
  if (select t.n from public.safety_tries t where t.user_id = pg_temp.id('a2') and t.kind = 'clip') <> 0 then raise exception 'TEST FAILED: B21: failed sends still count'; end if;
  -- Five that arrive, and no sixth, however often it is asked.
  for n in 1..5 loop
    perform pg_temp.act_as('a2');
    r := pg_temp.send();
    if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: B21: send % of five: %', n, r; end if;
    reset role;
    if n < 5 and not (public.clip_ready((r ->> 'id')::uuid, 1000, 4, 60) ->> 'ok')::boolean then raise exception 'TEST FAILED: B21: ready'; end if;
  end loop;
  perform pg_temp.act_as('a2');
  for n in 1..3 loop
    if pg_temp.send() ->> 'why' <> 'today' then raise exception 'TEST FAILED: B21: a sixth'; end if;
  end loop;
  -- The fifth never arrived: one more, though three were refused in between.
  perform public.clip_delete((r ->> 'id')::uuid);
  r := pg_temp.send();
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: B21: a refusal used up the try given back: %', r; end if;
  -- That was the eighth start: no more today, even with it cleared.
  perform public.clip_delete((r ->> 'id')::uuid);
  if pg_temp.send() ->> 'why' <> 'today' then raise exception 'TEST FAILED: B21: a ninth start'; end if;
  -- One that arrived and is deleted doesn't come back.
  reset role;
  update public.safety_tries set n = 5 where user_id = pg_temp.id('a2') and kind = 'clip';
  delete from public.coach_clips where id = (select id from public.coach_clips where student = pg_temp.id('a2') and status = 'ready' limit 1);
  if (select t.n from public.safety_tries t where t.user_id = pg_temp.id('a2') and t.kind = 'clip') <> 5 then raise exception 'TEST FAILED: B21: deleting a clip that arrived gave a try back'; end if;
end $$;

-- ---------- C7: what a skater could see in channels that ended ----------
-- 2,400 made-up messages in three channels and by six writers, some deleted, some wiped, some the club's own, with blocks before,
-- between and after. The answer is compared with the old way of asking, one question for every message.
insert into public.club_members (club_id, user_id, role) select ids.id, pg_temp.id(x), 'skater' from ids, unnest(array['a3','a4','a5','a6']) x where k = 'club';
with c as (insert into public.chats (club_id, name, locked, made_by) select id, n, l, pg_temp.id('a1') from ids, (values ('old-open', false), ('old-locked', true), ('old-left', false)) v(n, l) where k = 'club' returning id, name)
insert into ids select name, id from c;
insert into public.chat_people (chat_id, user_id) select id, pg_temp.id(x) from ids, unnest(array['a1','a2','a3','a4']) x where k = 'old-locked';
insert into public.messages (id, chat_id, sender, body, official, photo, gone_at, at)
  select pg_temp.mid(n), ids.id, pg_temp.id('a' || 1 + n % 6), case when n % 7 < 5 then pg_temp.lk('m' || n) end, n % 11 = 0, n % 7 = 5, case when n % 7 = 6 or n % 13 = 0 then now() end, now() - interval '10 days' + n * interval '5 minutes'
  from generate_series(1, 2400) n join ids on ids.k = (array['old-open', 'old-locked', 'old-left'])[1 + (n / 6) % 3];
insert into public.chat_reads (chat_id, user_id, seq, left_at) select ids.id, pg_temp.id(x), 1, case when k = 'old-left' then now() - interval '6 days' end from ids, unnest(array['a1','a2','a3','a4','a5','a6']) x where k like 'old-%'
  on conflict (chat_id, user_id) do update set left_at = excluded.left_at;
insert into public.blocks (user_id, blocked, at) values (pg_temp.id('a2'), pg_temp.id('a3'), now() - interval '20 days'), (pg_temp.id('a4'), pg_temp.id('a2'), now() - interval '5 days'), (pg_temp.id('a5'), pg_temp.id('a6'), now());
update public.chats set ended_at = now() where id in (select id from ids where k in ('old-open', 'old-locked'));
create function pg_temp.old_way(me uuid) returns jsonb language sql as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'club', z.club, 'who', z.who) order by z.club, z.name) from (
      select c.id, c.name, k.name as club, (select jsonb_agg(w.username order by w.username) from (select distinct p.username from public.messages x
          join public.profiles p on p.id = x.sender where x.chat_id = c.id and not x.official and public.could_see(me, x)) w) as who
        from public.chat_reads h join public.chats c on c.id = h.chat_id join public.clubs k on k.id = c.club_id
        where h.user_id = me and (c.ended_at is not null or h.left_at is not null) and least(c.ended_at, h.left_at) > now() - interval '14 days') z
      where z.who is not null), '[]'::jsonb) $$;
do $$ declare was jsonb; now_is jsonb; seen integer := 0; begin
  for n in 1..6 loop
    reset role;
    was := pg_temp.old_way(pg_temp.id('a' || n));
    perform pg_temp.act_as('a' || n);
    now_is := public.my_chats() -> 'closed_channels';
    if was is distinct from now_is then raise exception 'TEST FAILED: C7: skater % saw % and now sees %', n, was, now_is; end if;
    seen := seen + jsonb_array_length(now_is);
  end loop;
  reset role;
  if seen < 8 then raise exception 'TEST FAILED: C7: hardly anything was compared (%)', seen; end if;
end $$;
select pg_temp.want((select count(*) = 4 from pg_catalog.pg_indexes i where i.schemaname = 'public' and (i.indexname in ('messages_replies', 'chats_club', 'message_alerts_chat') or (i.indexname = 'messages_gone' and i.indexdef like '%photo%'))), 'C7, D19: the indexes');
-- A thread and the chat around it are read and marked apart.
insert into ids select 'general', c.id from public.chats c, ids where ids.k = 'club' and c.club_id = ids.id and c.main;
insert into public.messages (id, chat_id, sender, body) select pg_temp.mid(5000 + n), ids.id, pg_temp.id('a5'), pg_temp.lk('top') from generate_series(1, 3) n, ids where k = 'general';
insert into public.messages (id, chat_id, sender, body, parent) select pg_temp.mid(5100 + n), ids.id, pg_temp.id('a5'), pg_temp.lk('reply'), pg_temp.mid(5001) from generate_series(1, 2) n, ids where k = 'general';
select pg_temp.act_as('a1');
do $$ declare g bigint := (select id from ids where k = 'general'); a jsonb := public.read_chat(g); b jsonb := public.read_chat(g, pg_temp.mid(5001)); begin
  if jsonb_array_length(a -> 'messages') <> 3 or jsonb_array_length(b -> 'messages') <> 2 or a ->> 'last' <> a #>> '{messages,2,seq}' or b ->> 'last' <> b #>> '{messages,1,seq}' then raise exception 'TEST FAILED: C7: read % and %', a, b; end if;
  perform public.mark_chat_read(g, 9999999999); perform public.mark_chat_read(g, 9999999999, pg_temp.mid(5001));
  reset role;
  if (select r.seq from public.chat_reads r where r.chat_id = g and r.user_id = pg_temp.id('a1')) <> (a ->> 'last')::bigint
     or (select r.seq from public.thread_reads r where r.root = pg_temp.mid(5001) and r.user_id = pg_temp.id('a1')) <> (b ->> 'last')::bigint then raise exception 'TEST FAILED: C7: read marks'; end if;
end $$;

-- ---------- D7: days in Pacific time ----------
-- Live at 10 in the evening in Tacoma, which is already the next day in UTC.
set timezone = 'UTC';
insert into public.shop_suggestions (name, rink_id, at_rink, services, by_user, status, live_at, confirmed_by) values ('Sweep Three Blades', 'kent', true, array['sharpening'], pg_temp.id('a5'), 'live', '2026-12-10 06:00+00', pg_temp.id('a6'));
insert into public.session_changes (rink_id, action, kind, day, start_time, end_time, by_user, status, how, confirmed_by, live_at, ended_at) values ('kent', 'add', 'freestyle', '2026-12-01', '10:00', '11:00', pg_temp.id('a5'), 'undone', 'skaters', pg_temp.id('a6'), '2026-12-10 06:00+00', '2026-12-12 07:30+00');
select pg_temp.act_as('a5');
select pg_temp.want(public.my_skate_extras() #>> '{shop_suggestions,0,live_on}' = '2026-12-09', 'D7: the shop''s day');
select pg_temp.want(public.my_skate_extras() #>> '{ice_changes,0,live_on}' = '2026-12-09' and public.my_skate_extras() #>> '{ice_changes,0,ended_on}' = '2026-12-11', 'D7: the schedule''s days');
select pg_temp.act_as('a6');
select pg_temp.want(public.my_skate_extras() #>> '{ice_changes,0,ended_on}' = '2026-12-11', 'D7: and for whoever confirmed it');

-- ---------- D17, D20: channels open on the page, and shut when the Checked mark goes ----------
reset role;
with c as (insert into public.clubs (name, status, asked_by, grown) values ('Sweep Three Second', 'approved', pg_temp.id('a7'), true) returning id) insert into ids select 'two', id from c;
insert into public.club_members (club_id, user_id, role) select id, pg_temp.id('a7'), 'admin' from ids where k = 'two';
insert into ids select 'two-general', c.id from public.chats c, ids where ids.k = 'two' and c.club_id = ids.id and c.main;
create function pg_temp.stamp(what text) returns bigint language sql as $$ select c.stamp from public.chats c, ids where ids.k = what and c.id = ids.id $$;
do $$ declare s bigint := pg_temp.stamp('two-general'); two bigint := (select id from ids where k = 'two'); begin
  insert into public.club_members (club_id, user_id, role) values (two, pg_temp.id('a2'), 'skater');
  if pg_temp.stamp('two-general') <> s or public.channel_big_enough((select id from ids where k = 'two-general')) then raise exception 'TEST FAILED: D17: two members change nothing'; end if;
  insert into public.club_members (club_id, user_id, role) select two, pg_temp.id(x), 'skater' from unnest(array['a3','a4','a5']) x; -- three at once, past four
  if pg_temp.stamp('two-general') <> s + 1 or not public.channel_big_enough((select id from ids where k = 'two-general')) then raise exception 'TEST FAILED: D17: the fourth member raises the stamp once'; end if;
  insert into public.club_members (club_id, user_id, role) values (two, pg_temp.id('a6'), 'skater');
  if pg_temp.stamp('two-general') <> s + 1 then raise exception 'TEST FAILED: D17: the sixth changes nothing'; end if;
end $$;
with c as (insert into public.chats (club_id, name, locked, made_by) select id, 'quiet', true, pg_temp.id('a7') from ids where k = 'two' returning id) insert into ids select 'quiet', id from c;
insert into public.chat_people (chat_id, user_id) select id, pg_temp.id(x) from ids, unnest(array['a7','a3','a4','a5']) x where k = 'quiet';
select pg_temp.act_as('a7');
select pg_temp.want((public.send_message((select id from ids where k = 'quiet'), pg_temp.mid(6001), pg_temp.lk('hi')) ->> 'ok')::boolean, 'D20: a checked club''s locked channel takes messages');
reset role;
insert into ids values ('stamp', pg_temp.stamp('quiet'));
select pg_temp.act_as('d1');
select pg_temp.want((public.owner_check_club((select id from ids where k = 'two'), false) ->> 'ok')::boolean, 'D20: the mark taken away');
select pg_temp.act_as('a7');
select pg_temp.want(not (public.send_message((select id from ids where k = 'quiet'), pg_temp.mid(6002), pg_temp.lk('hi')) ->> 'ok')::boolean, 'D20: and its locked channel stops');
do $$ declare c jsonb := public.read_chat((select id from ids where k = 'quiet')) -> 'chat'; g jsonb := public.read_chat((select id from ids where k = 'two-general')) -> 'chat'; begin
  if (c ->> 'can_write')::boolean or (c ->> 'small')::boolean or not (c ->> 'unchecked')::boolean then raise exception 'TEST FAILED: D20: the page is told why: %', c; end if;
  if not (g ->> 'can_write')::boolean or (g ->> 'unchecked')::boolean then raise exception 'TEST FAILED: D20: open channels go on: %', g; end if;
end $$;
select pg_temp.want((public.send_message((select id from ids where k = 'two-general'), pg_temp.mid(6003), pg_temp.lk('hi')) ->> 'ok')::boolean, 'D20: an open channel still takes messages');
reset role;
select pg_temp.want(pg_temp.stamp('quiet') > (select id from ids where k = 'stamp'), 'D20: an open page looks again');
select pg_temp.act_as('d1');
select public.owner_check_club((select id from ids where k = 'two'), true);
select pg_temp.act_as('a7');
select pg_temp.want((public.send_message((select id from ids where k = 'quiet'), pg_temp.mid(6004), pg_temp.lk('hi')) ->> 'ok')::boolean, 'D20: and works again once checked');

-- Three clubs waiting to be checked is the most, but one everyone left isn't one.
reset role;
insert into public.clubs (name, status, asked_by, checked_at, grown, asked_at) select 'Left Behind ' || n, case when n = 3 then 'paused' else 'approved' end, pg_temp.id('a6'), null, false, now() - interval '31 days' from generate_series(1, 3) n;
select pg_temp.act_as('a6');
select pg_temp.want((public.start_club('Fresh Start One') ->> 'ok')::boolean, 'D20: three clubs with nobody in them, a month old, don''t count');
reset role;
insert into public.clubs (name, status, asked_by, checked_at, grown) select 'Waiting ' || n, 'pending', pg_temp.id('a6'), null, false from generate_series(1, 2) n;
select pg_temp.act_as('a6');
select pg_temp.want(public.start_club('Fresh Start Two') ->> 'why' = 'many', 'D20: ones waiting for an answer do, though they have no members yet');
-- Starting and leaving every day for ten days still makes three clubs, not thirty; after a month it is three more.
do $$ declare r jsonb; begin
  for day in 1..10 loop
    for n in 1..3 loop
      perform pg_temp.act_as('a5');
      r := public.start_club('Hop Away ' || day || ' ' || n);
      if (r ->> 'ok')::boolean then perform public.leave_club((r ->> 'id')::bigint); end if;
    end loop;
    reset role;
    update public.clubs set asked_at = asked_at - interval '1 day' where asked_by = pg_temp.id('a5');
    delete from public.safety_tries where user_id = pg_temp.id('a5') and kind = 'club';
  end loop;
  if (select count(*) from public.clubs where asked_by = pg_temp.id('a5')) <> 3 then raise exception 'TEST FAILED: D20: starting and leaving made % clubs', (select count(*) from public.clubs where asked_by = pg_temp.id('a5')); end if;
  if exists (select 1 from public.club_members m join public.clubs c on c.id = m.club_id where c.asked_by = pg_temp.id('a5')) then raise exception 'TEST FAILED: D20: not left'; end if;
  update public.clubs set asked_at = now() - interval '31 days' where asked_by = pg_temp.id('a5');
  perform pg_temp.act_as('a5');
  if not (public.start_club('Hop Back') ->> 'ok')::boolean then raise exception 'TEST FAILED: D20: a month later'; end if;
end $$;

-- ---------- D18: two people at the same moment ----------
reset role;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select pg_temp.id(x), 'kent', current_date - 10, 2 from unnest(array['a3','a4','a5','a6']) x;
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
select pg_temp.act_as('a3');
begin;
select pg_temp.want((public.suggest_change('add', 'kent', null, 'freestyle', (now() at time zone 'America/Los_Angeles')::date + 3, '18:00', '19:00') ->> 'ok')::boolean, 'D18: suggested');
reset role;
select pg_temp.want(pg_temp.held(array['limits:' || pg_temp.id('a3'), 'ice:kent']) = 2, 'D18: suggesting holds the skater, then the rink');
commit;
insert into ids select 'change', id from public.session_changes where by_user = pg_temp.id('a3');
select pg_temp.act_as('a4');
begin;
select pg_temp.want((public.confirm_change((select id from ids where k = 'change')) ->> 'ok')::boolean, 'D18: confirmed');
reset role;
select pg_temp.want(pg_temp.held(array['limits:' || pg_temp.id('a4'), 'ice:kent']) = 2, 'D18: so does confirming');
commit;
select pg_temp.want((select count(*) = 1 from public.shared_sessions where rink_id = 'kent' and not removed), 'D18: one session');
select pg_temp.act_as('a5');
begin;
select pg_temp.want((public.report_change((select id from ids where k = 'change')) ->> 'ok')::boolean, 'D18: reported');
reset role;
select pg_temp.want(pg_temp.held(array['limits:' || pg_temp.id('a5'), 'ice:kent']) = 2, 'D18: and reporting');
commit;
-- Shops: the same two, and the same shop twice is told so.
select pg_temp.act_as('a3');
begin;
select pg_temp.want((public.suggest_shop('Twice Blades', 'kent', true, array['sharpening']) ->> 'ok')::boolean, 'D18: a shop');
reset role;
select pg_temp.want(pg_temp.held(array['limits:' || pg_temp.id('a3'), 'ice:kent']) = 2, 'D18: suggesting a shop holds the skater, then the rink');
commit;
insert into ids select 'shop', id from public.shop_suggestions where name = 'Twice Blades';
select pg_temp.act_as('a4');
select pg_temp.want(public.suggest_shop('twice blades', 'kent', true, array['sharpening']) ->> 'why' like '%already listed%', 'D18: the same shop again');
begin;
select pg_temp.want((public.report_shop('s-' || (select id from ids where k = 'shop')) ->> 'ok')::boolean, 'D18: a shop reported');
reset role;
select pg_temp.want(pg_temp.held(array['limits:' || pg_temp.id('a4'), 'ice:kent']) = 2, 'D18: so does reporting one');
commit;
-- One the app lists has letters in its id, and one that isn't there is a plain no.
select pg_temp.act_as('a4');
select public.report_shop(l) from (values ('l-not-a-shop'), ('s-999999999999999999')) v(l);
reset role;
select pg_temp.want((select strpos(p.prosrc, 'limits:') < strpos(p.prosrc, 'hold_rink(') and strpos(p.prosrc, 'hold_rink(') < strpos(p.prosrc, 'already listed') from pg_catalog.pg_proc p where p.oid = 'public.suggest_shop(text, text, boolean, text[], text)'::regprocedure), 'D18: the shop is looked for once the rink is held');
-- The rink is held before any row, in all four, and before old suggestions are turned down.
select pg_temp.want((select count(*) = 4 from pg_catalog.pg_proc p where p.proname in ('suggest_change', 'confirm_change', 'report_change', 'undo_change') and p.pronamespace = 'public'::regnamespace
  and strpos(p.prosrc, 'hold_rink(') < strpos(p.prosrc, 'for update') + 100000 * (strpos(p.prosrc, 'for update') = 0)::int
  and (strpos(p.prosrc, 'expire_waiting') = 0 or strpos(p.prosrc, 'hold_rink(') < strpos(p.prosrc, 'expire_waiting'))
  and strpos(p.prosrc, 'limits:') < strpos(p.prosrc, 'hold_rink(')), 'D18: the order');
-- One too old is never confirmed, and still goes from the list.
insert into public.session_changes (rink_id, action, kind, day, start_time, end_time, by_user, created_at) values ('kent', 'add', 'public', public.la_today() + 4, '08:00', '09:00', pg_temp.id('a3'), now() - interval '4 days');
insert into ids select 'old', max(id) from public.session_changes;
select pg_temp.act_as('a6');
select pg_temp.want(not (public.confirm_change((select id from ids where k = 'old')) ->> 'ok')::boolean, 'D18: too old');
reset role;
select public.expire_waiting();
select pg_temp.want(not exists (select 1 from public.session_changes where status = 'waiting' and created_at < now() - interval '3 days'), 'D18: old suggestions still go');

-- Blocks and friends.
begin;
select pg_temp.act_as('a6');
select public.block_user('flo_s3');
reset role;
select pg_temp.want(pg_temp.held(array[pg_temp.pair('a6', 'a7')]) = 1, 'D18: a block holds the pair');
commit;
-- What the old race did: the check for a block passed, then the block came, then the friendship.
select public.make_friends(pg_temp.id('a6'), pg_temp.id('a7'));
select pg_temp.want(not public.are_friends(pg_temp.id('a6'), pg_temp.id('a7')), 'D18: no friends over a block');
insert into public.friends (a, b) values (pg_temp.id('a6'), pg_temp.id('a7'));
select pg_temp.act_as('a7');
select pg_temp.want(jsonb_array_length(public.my_friends() -> 'friends') = 0, 'D18: and none shown');
reset role;
delete from public.friends where a = pg_temp.id('a6') and b = pg_temp.id('a7');
insert into public.friend_requests (from_id, to_id) values (pg_temp.id('a1'), pg_temp.id('a7'));
select pg_temp.act_as('a7');
begin;
select pg_temp.want((public.answer_request('pat_s3', true) ->> 'ok')::boolean, 'D18: friends as before');
reset role;
select pg_temp.want(pg_temp.held(array[pg_temp.pair('a1', 'a7')]) = 1, 'D18: becoming friends holds the pair');
commit;
select pg_temp.act_as('a7');
select pg_temp.want(public.my_friends() #>> '{friends,0,username}' = 'pat_s3', 'D18: and it shows');
do $$ begin perform public.hold_pair(pg_temp.id('a1'), pg_temp.id('a2')); raise exception 'TEST FAILED: D18: a skater holds a pair'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.hold_rink('kent'); raise exception 'TEST FAILED: D18: a skater holds a rink'; exception when insufficient_privilege then null; end $$;

-- ---------- D19: tidying ----------
reset role;
insert into public.crowd_limits (user_id, day, n) values (pg_temp.id('a1'), public.la_today() - 2, 1), (pg_temp.id('a2'), public.la_today() - 1, 1), (pg_temp.id('a3'), public.la_today(), 1);
select pg_temp.want((public.tidy_logs() ->> 'crowd_limits')::int = 1, 'D19: the day of an answer goes once it is older than yesterday');
select pg_temp.want((select count(*) = 2 from public.crowd_limits), 'D19: today''s and yesterday''s stay');
select pg_temp.want(not public.tidy_logs() ? 'scheduler_history' or to_regclass('cron.job_run_details') is not null, 'D19: no scheduler, nothing to tidy');
-- A stand-in for the scheduler's history (CI's Postgres has no pg_cron).
create schema if not exists cron;
create table if not exists cron.job_run_details (jobid bigint, runid bigint primary key, status text, start_time timestamptz, end_time timestamptz);
insert into cron.job_run_details (runid, start_time, end_time) values (900000001, now() - interval '9 days', now() - interval '9 days'), (900000002, now() - interval '9 days', null), (900000003, now() - interval '6 days', now() - interval '6 days');
select pg_temp.want((public.tidy_logs() ->> 'scheduler_history')::int = 2, 'D19: the scheduler''s history after 7 days');
select pg_temp.want((select array_agg(runid) = '{900000003}' from cron.job_run_details), 'D19: the newer history stays');
-- Whatever is wrong with it, the rest is still tidied.
alter table cron.job_run_details rename column runid to other;
select pg_temp.want(public.tidy_logs() ? 'coach_clips', 'D19: a history that can''t be tidied stops nothing');
drop schema cron cascade;
-- An account with an unfinished clip can still be deleted.
insert into public.coach_clips (student, coach, kind, bytes, seconds, fps, jump, level) values (pg_temp.id('a2'), pg_temp.id('a1'), 'video', 1000, 4, 60, 'waltz', 1);
delete from auth.users where id = pg_temp.id('a2');
select pg_temp.want(not exists (select 1 from public.coach_clips where student = pg_temp.id('a2')) and not exists (select 1 from public.safety_tries where user_id = pg_temp.id('a2')), 'B21: and leaves nothing behind');
