-- "Your ice moved" for the rinks' own calendars (0105). Made-up people and a made-up rink only. net.http_post is a stand-in that writes down what would be sent.
\set ON_ERROR_STOP 1
create function pg_temp.want(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'TEST FAILED: %', p_what; end if;
  raise notice 'ok: %', p_what;
end $$;
create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end $$;
create function pg_temp.u(i integer) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000a5' || lpad(i::text, 2, '0'))::uuid $$;
create function pg_temp.d() returns date language sql as $$ select public.la_today() + 3 $$;
-- One star: k('06:00', '07:00').
create function pg_temp.k(a text, b text, p_kind text default 'freestyle') returns text language sql as $$ select 'moverink|' || pg_temp.d() || '|' || a || '|' || b || '|' || p_kind $$;
create function pg_temp.star(i integer, variadic ks text[]) returns void language sql as $$
  insert into public.ice_picks (user_id, keys, updated_at) values (pg_temp.u(i), ks, now()) on conflict (user_id) do update set keys = excluded.keys $$;
-- Saves a calendar as the site does: times 'HH:MM-HH:MM kind'.
create function pg_temp.cal(p_source text, variadic ts text[]) returns integer language sql as $$
  select public.replace_source_sessions(p_source, public.la_today(), (select coalesce(jsonb_agg(jsonb_build_object('rink_id', 'moverink', 'date', pg_temp.d(), 'start_time', substr(t, 1, 5), 'end_time', substr(t, 7, 5),
    'kind', substr(t, 13), 'title', 'Ice ' || n)), '[]') from unnest(ts) with ordinality x(t, n) where t <> '')) $$;
-- A quarter of an hour goes by.
create function pg_temp.wait() returns void language sql as $$ update public.ice_moves set saw_at = saw_at - interval '15 minutes', asked_at = asked_at - interval '15 minutes' $$;
create function pg_temp.bell(i integer) returns text language sql as $$ select string_agg(x.title || ' / ' || x.detail, '; ' order by x.title) from public.inbox_items(pg_temp.u(i)) x where x.key like 'icecal:%' $$;
create function pg_temp.clear() returns void language sql as $$ delete from public.ice_moves; delete from public.ice_picks where user_id in (select pg_temp.u(g) from generate_series(1, 9) g); $$;

update public.kill_switches set enabled = true where name in ('signups', 'push');
insert into auth.users (id, email) select pg_temp.u(g), 'moved' || g || '@example.com' from generate_series(1, 3) g;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) select pg_temp.u(g), 'moved_' || g, '18+', now() - interval '9 days' from generate_series(1, 3) g;
insert into public.rinks (id, name, city, address, color) select 'moverink', 'Made Up Rink', r.city, r.address, r.color from public.rinks r where r.id = 'kent';
insert into public.schedule_sources (id, rink_id, kind, url, label, approved) values ('move-a', 'moverink', 'freestyle', 'https://example.com/a.ics', 'Made up', true), ('move-b', 'moverink', 'mixed', 'https://example.com/b.ics', 'Made up too', true);

-- ---------- a change is only told when a second look agrees ----------
select pg_temp.cal('move-a', '06:00-06:30 freestyle', '06:30-07:00 freestyle', '18:00-19:00 public');
select pg_temp.star(1, pg_temp.k('06:00', '07:00'), pg_temp.k('18:00', '19:00', 'public'));
select pg_temp.star(2, pg_temp.k('18:00', '19:00', 'public'));
select pg_temp.want(not exists (select 1 from public.ice_moves), 'a first save tells nobody anything');
select pg_temp.cal('move-a', '06:00-07:00 freestyle', '18:00-19:30 public');
select pg_temp.want(not exists (select 1 from public.ice_moves), 'joined, split, renamed or longer ice is no change');
select pg_temp.cal('move-a', '06:15-07:15 freestyle', '18:00-19:30 public');
select pg_temp.want((select count(*) = 1 and bool_and(saw = '375-435' and told = 'on' and told_at is null and user_id = pg_temp.u(1)) from public.ice_moves), 'a move is noted, for the skater who starred it');
select pg_temp.want(pg_temp.bell(1) is null and public.push_due() = '[]', 'and not told yet');
select pg_temp.cal('move-a', '06:15-07:15 freestyle', '18:00-19:30 public');
select pg_temp.want(pg_temp.bell(1) is null, 'a second look too soon after is not a second look');
select pg_temp.wait();
select pg_temp.cal('move-b', '12:00-13:00 stick');
select pg_temp.want(pg_temp.bell(1) is null, 'nor is another calendar of the same rink');
select pg_temp.cal('move-a', '06:15-07:15 freestyle', '18:00-19:30 public');
select pg_temp.want(pg_temp.bell(1) like 'Your freestyle changed / Made Up Rink · now % (was %) · From the rink''s calendar' and pg_temp.bell(1) not like '%;%', 'the second look at the same calendar tells them: ' || coalesce(pg_temp.bell(1), 'nothing'));
select pg_temp.want(pg_temp.bell(2) is null, 'and nobody else');

create function pg_temp.bar(i integer) returns text language sql as $$ select string_agg(concat_ws(' ', x.ice ->> 'how', x.ice ->> 'kind', x.ice ->> 'rink', x.ice #>> '{was,start}', x.ice #>> '{was,end}', '>', x.ice #>> '{now,start}', x.ice #>> '{now,end}'), '; ') from public.ice_bars(pg_temp.u(i)) x
  where x.key in (select key from public.inbox_items(pg_temp.u(i))) $$;
select pg_temp.want(pg_temp.bar(1) = 'moved freestyle Made Up Rink 06:00 07:00 > 06:15 07:15', 'the bar has the old time and the new: ' || coalesce(pg_temp.bar(1), 'nothing'));
select pg_temp.want(pg_temp.bar(2) is null, 'and nobody else''s');

-- ---------- put back, moved again, gone ----------
update public.ice_moves set told_at = told_at - interval '1 hour';
create temp table firstkey as select key from public.inbox_items(pg_temp.u(1)) where key like 'icecal:%';
select pg_temp.star(1, pg_temp.k('06:15', '07:15')); -- the Ice page moves the star along
select pg_temp.cal('move-a', '18:00-19:30 public');
select pg_temp.want((select count(*) = 1 and bool_and(saw = 'gone') from public.ice_moves), 'a moved star goes on with its first line, not a second one');
select pg_temp.wait();
select pg_temp.cal('move-a', '18:00-19:30 public');
select pg_temp.want(pg_temp.bell(1) like 'Off the calendar: freestyle / Made Up Rink · %', 'gone is said as off the calendar, never as canceled: ' || coalesce(pg_temp.bell(1), 'nothing'));
select pg_temp.want(pg_temp.bar(1) = 'gone freestyle Made Up Rink 06:00 07:00 >', 'gone: only what it was: ' || coalesce(pg_temp.bar(1), 'nothing'));
select pg_temp.want(not exists (select 1 from public.inbox_items(pg_temp.u(1)) i join firstkey f using (key)), 'and is new in the bell, though the first one was read');
select pg_temp.cal('move-a', '06:00-07:15 freestyle', '18:00-19:30 public'), pg_temp.wait();
select pg_temp.cal('move-a', '06:00-07:15 freestyle', '18:00-19:30 public');
select pg_temp.want(pg_temp.bell(1) like 'Back on the calendar: freestyle / %', 'back again is said too');
select pg_temp.want(pg_temp.bar(1) = 'back freestyle Made Up Rink > 06:00 07:00', 'back: only what it is: ' || coalesce(pg_temp.bar(1), 'nothing'));
select pg_temp.clear();

-- ---------- no false alarms ----------
select pg_temp.cal('move-a', '06:00-07:00 freestyle'), pg_temp.cal('move-b', ''), pg_temp.star(1, pg_temp.k('06:00', '07:00'));
select pg_temp.cal('move-a', '08:00-09:00 freestyle'), pg_temp.wait();
select pg_temp.cal('move-a', '06:00-07:00 freestyle');
select pg_temp.want(not exists (select 1 from public.ice_moves), 'put back before the second look: nobody hears of it');
select pg_temp.cal('move-a', ''), pg_temp.wait();
select pg_temp.cal('move-a', ''), pg_temp.wait();
select pg_temp.want(pg_temp.bell(1) is null, 'a calendar with nothing left on it tells nobody');
select pg_temp.cal('move-a', '06:00-07:00 freestyle');
select pg_temp.cal('move-b', '06:00-07:00 freestyle');
select pg_temp.cal('move-a', '12:00-13:00 stick');
select pg_temp.want(not exists (select 1 from public.ice_moves), 'ice handed from one calendar to another is no change');
select pg_temp.cal('move-b', '08:00-09:00 freestyle'), pg_temp.star(1, pg_temp.k('20:00', '21:00')), pg_temp.wait();
select pg_temp.cal('move-b', '08:00-09:00 freestyle');
select pg_temp.want(not exists (select 1 from public.ice_moves), 'unstarred before the second look: nobody hears of it, nor of a star that was never ice');
select pg_temp.clear();

-- ---------- where it went, when nothing is shared with the old time ----------
select pg_temp.want(public.ice_says('[360,420)', '{[1080,1140)}', '{[360,420)}') = '1080-1140', 'one new time that day is the new time');
select pg_temp.want(public.ice_says('[360,420)', '{[600,660),[1080,1140)}', '{[360,420)}') = 'gone', 'two new times: we don''t guess');
select pg_temp.want(public.ice_says('[360,420)', '{[1080,1140)}', '{[360,420),[1080,1140)}') = 'gone', 'a time that was always there isn''t the new one');
select pg_temp.want(public.ice_says('[360,420)', '{[300,370),[390,500)}', '{[360,420)}') = '390-500', 'the time sharing the most wins');

-- ---------- ice that has begun ----------
select pg_temp.cal('move-b', ''), pg_temp.cal('move-a', '06:00-07:00 freestyle', '12:00-13:00 stick');
insert into public.sessions (source_id, rink_id, date, start_time, end_time, kind, title) values ('move-a', 'moverink', public.la_today(), '00:00', '23:58', 'adult', 'Begun');
insert into public.ice_picks (user_id, keys, updated_at) values (pg_temp.u(3), array['moverink|' || public.la_today() || '|00:00|23:58|adult', 'moverink|' || public.la_today() - 1 || '|06:00|07:00|adult'], now());
select pg_temp.cal('move-a', '06:00-07:00 freestyle', '12:00-13:00 stick');
select pg_temp.want(not exists (select 1 from public.ice_moves), 'ice that has begun, or is over, is left alone');

-- ---------- the lock screen, the timer and the switch ----------
create schema net;
create table net.asked (url text, body jsonb, headers jsonb, ms integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 2000) returns bigint language sql as $$
  insert into net.asked values (url, body, headers, timeout_milliseconds) returning 1::bigint $$;
insert into public.push_phones (user_id, endpoint, p256dh, auth) values (pg_temp.u(1), 'https://web.push.apple.com/made-up-moved-1', 'B' || repeat('A', 86), repeat('A', 22));
select pg_temp.star(1, pg_temp.k('06:00', '07:00')), pg_temp.star(2, pg_temp.k('06:00', '07:00'));
select pg_temp.want(public.ice_second_look() = 0 and not exists (select 1 from net.asked), 'with nothing waiting, the timer asks nobody anything');
select pg_temp.cal('move-a', '12:00-13:00 stick');
select pg_temp.want(public.ice_second_look() = 0, 'the second look waits its 11 minutes');
select pg_temp.wait();
select pg_temp.want(public.ice_second_look() = 1 and public.ice_second_look() = 0, 'then the calendar is asked for once, however many starred it');
select pg_temp.want((select count(*) = 1 and bool_and(url = 'https://skate-lodge.vercel.app/api/refresh' and body = '{}') from net.asked), 'our own address, and no word about who or what');
select pg_temp.wait(); select public.ice_second_look(); select pg_temp.wait(); select public.ice_second_look(); select pg_temp.wait();
select pg_temp.want(public.ice_second_look() = 0 and (select count(*) = 3 from net.asked), 'and never more than three times');
delete from net.asked;
select pg_temp.cal('move-a', '12:00-13:00 stick');
select pg_temp.want((select count(*) = 1 and bool_and(url = 'https://skate-lodge.vercel.app/api/push') from net.asked), 'the alert is sent for as soon as it''s sure');
select pg_temp.want(jsonb_array_length(public.push_due()) = 1 and public.push_due() = '[]', 'one push to the one phone with alerts on, once');
select pg_temp.want((select count(*) = 2 and bool_and(pushed_at is not null) from public.ice_moves), 'and a skater with none isn''t left waiting');
update public.push_sends set n = 10 where user_id = pg_temp.u(1);
update public.ice_moves set pushed_at = null;
select pg_temp.want(public.push_due() = '[]', 'the limit of 10 a day holds here too');
select pg_temp.clear();
update public.kill_switches set enabled = false where name = 'ice_watch';
select pg_temp.cal('move-a', '06:00-07:00 freestyle'), pg_temp.star(1, pg_temp.k('06:00', '07:00'));
select pg_temp.want(pg_temp.cal('move-a', '12:00-13:00 stick') = 1 and not exists (select 1 from public.ice_moves), 'switched off: the ice is saved and nothing is watched');
update public.kill_switches set enabled = true where name = 'ice_watch';

-- ---------- trouble in the watching never costs the ice times ----------
select pg_temp.cal('move-a', '06:00-07:00 freestyle');
alter table public.ice_moves add constraint pg_temp_trouble check (false) not valid;
select pg_temp.want(pg_temp.cal('move-a', '12:00-13:00 stick') = 1 and (select count(*) = 1 from public.sessions where source_id = 'move-a'), 'the calendar is saved even when the watching fails');
alter table public.ice_moves drop constraint pg_temp_trouble;

-- ---------- who can see it ----------
select pg_temp.cal('move-a', '06:00-07:00 freestyle', '12:00-13:00 stick'), pg_temp.star(1, pg_temp.k('06:00', '07:00')), pg_temp.star(2, pg_temp.k('06:00', '07:00'));
select pg_temp.cal('move-a', '12:00-13:00 stick'), pg_temp.wait();
select pg_temp.cal('move-a', '12:00-13:00 stick');
select pg_temp.act_as(pg_temp.u(1));
do $$
declare q text;
begin
  if (select jsonb_array_length(public.my_ice_moves())) <> 1 or public.my_ice_moves() -> 0 ->> 'start' <> '06:00' or public.my_ice_moves() -> 0 -> 'now' <> 'null' then raise exception 'TEST FAILED: my own: %', public.my_ice_moves(); end if;
  if (select count(*) from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'key' like 'icecal:%' and x -> 'ice' ->> 'how' = 'gone') <> 1
    or exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'kind' <> 'ice' and x ? 'ice') then raise exception 'TEST FAILED: the inbox''s bars: %', public.my_inbox(); end if;
  foreach q in array array['select * from public.ice_moves', 'select * from public.ice_bars(auth.uid())', 'delete from public.ice_moves', $q$insert into public.ice_moves (user_id, rink_id, day, start_time, end_time, kind, was, source_id) values (auth.uid(), 'moverink', '2027-01-04', '06:00', '07:00', 'adult', '{}', 'move-a')$q$,
    $q$select * from public.ice_stars('moverink')$q$, $q$select public.ice_watch('moverink', 'move-a', '{}')$q$, 'select public.ice_second_look()', 'select public.ring_ice()', $q$select public.replace_source_sessions('move-a', '2027-01-01', '[]')$q$, $q$select public.forget_source('move-a')$q$] loop
    begin
      execute q;
      raise exception 'TEST FAILED: a skater could run %', q;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
select pg_temp.act_as(pg_temp.u(3));
do $$ begin if public.my_ice_moves() <> '[]' then raise exception 'TEST FAILED: someone else''s moves were shown'; end if; end $$;
reset role;
select pg_temp.act_as(pg_temp.u(1), 'aal1');
do $$ begin
  perform public.my_ice_moves();
  raise exception 'TEST FAILED: read without the code';
exception when insufficient_privilege then null; end $$;
reset role;
set role anon;
do $$ begin
  perform public.my_ice_moves();
  raise exception 'TEST FAILED: read signed out';
exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- forgetting ----------
update public.ice_moves set day = public.la_today() - 8 where user_id = pg_temp.u(2);
select public.ice_second_look();
select pg_temp.want((select count(*) = 1 from public.ice_moves), 'a week after the day it''s deleted');
set role service_role;
select public.forget_source('move-a');
reset role;
select pg_temp.want(not exists (select 1 from public.ice_moves) and not exists (select 1 from public.sessions where source_id = 'move-a'), 'a rink that takes back its yes: gone from here too, and nobody is alarmed');
select pg_temp.want((select p.prosrc like '%delete from public.ice_moves where user_id = uid%' from pg_proc p where p.oid = 'public.start_fresh()'::regprocedure), 'starting fresh clears them');
drop schema net cascade;
update public.kill_switches set enabled = false where name = 'push';
delete from public.schedule_sources where rink_id = 'moverink';
delete from public.rinks where id = 'moverink';
delete from auth.users where id in (select pg_temp.u(g) from generate_series(1, 3) g);
