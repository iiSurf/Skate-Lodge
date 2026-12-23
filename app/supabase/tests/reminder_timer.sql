-- The reminder timer (0062). Made-up people only. net.http_post is a stand-in that writes down what would be sent.
\set ON_ERROR_STOP 1
reset role;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000062' || who)::uuid $$;

update public.kill_switches set enabled = true where name in ('push', 'club_life', 'signups');
update public.club_reminders set sent_at = now() where sent_at is null; -- other test files' own
insert into auth.users (id, email) select pg_temp.id(x), 'rt.' || x || '@example.com' from unnest(array['a1', 'a2']) x;
insert into public.profiles (id, username, age_band, adult_from) values (pg_temp.id('a1'), 'ria_rt', '18+', '2008-01-01'), (pg_temp.id('a2'), 'rob_rt', '18+', '2008-01-01');
insert into public.clubs (name, status, asked_by, checked_at) values ('Timer Club', 'approved', pg_temp.id('a1'), now());
create temp table t as select id club, null::bigint d from public.clubs where name = 'Timer Club';
insert into public.club_members (club_id, user_id, role) select club, pg_temp.id('a1'), 'admin' from t;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a1'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
update t set d = (public.save_club_date(club, null, 'practice', 'Early ice', (now() at time zone 'America/Los_Angeles')::date + 3, null, null, null, null) ->> 'id')::bigint;
insert into public.club_reminders (user_id, what, ref, lead, due_at) select pg_temp.id('a1'), 'date', d, 'own', now() - interval '1 minute' from t;

select pg_temp.want(not public.ring_reminders() and not exists (select 1 from public.push_tickets), 'without pg_net nothing happens, and nothing breaks');
create schema net;
create table net.asked (url text, body jsonb, headers jsonb, ms integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 2000) returns bigint language sql as $$
  insert into net.asked values (url, body, headers, timeout_milliseconds) returning 1::bigint $$;

select pg_temp.want(public.ring_reminders(), 'a due reminder rings the site');
select pg_temp.want((select count(*) = 1 and bool_and(url = 'https://skate-lodge.vercel.app/api/push' and body = '{}' and headers ->> 'authorization' ~ '^Ticket [0-9a-f]{64}$') from net.asked), 'our own address, a ticket, and no word about who or what');
create temp table k as select substr(headers ->> 'authorization', 8) ticket from net.asked;
grant select on k to service_role;
select pg_temp.want((select not exists (select 1 from public.push_tickets where encode(hash, 'hex') = ticket) from k), 'only the hash is kept');

set role service_role;
do $$ begin perform public.ring_reminders(); raise exception 'TEST FAILED: the server can ring'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.push_tickets; raise exception 'TEST FAILED: the tickets can be read'; exception when insufficient_privilege then null; end $$;
do $$ begin
  if public.take_push_ticket(repeat('a', 64)) or public.take_push_ticket(null) or public.take_push_ticket('x') then raise exception 'TEST FAILED: a made-up ticket works'; end if;
  if not public.take_push_ticket((select ticket from k)) then raise exception 'TEST FAILED: the real ticket is refused'; end if;
  if public.take_push_ticket((select ticket from k)) then raise exception 'TEST FAILED: a ticket works twice'; end if;
end $$;
set role authenticated;
do $$ begin perform public.take_push_ticket('x'); raise exception 'TEST FAILED: a skater can try tickets'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.ring_reminders(); raise exception 'TEST FAILED: a skater can ring'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.push_tickets; raise exception 'TEST FAILED: a skater can read tickets'; exception when insufficient_privilege then null; end $$;
reset role;

-- An old ticket is refused, and swept up at the next ring.
insert into public.push_tickets values (sha256('old'), now() - interval '3 minutes'), (sha256(convert_to(repeat('b', 64), 'UTF8')), now() - interval '3 minutes');
select pg_temp.want(not public.take_push_ticket(repeat('b', 64)), 'a ticket ends after 2 minutes');
select pg_temp.want(public.ring_reminders(), 'rings again');
select pg_temp.want((select count(*) from public.push_tickets) = 1, 'old tickets are swept up');

-- What the ring checks is what gets claimed: quiet when a switch is off, the club is paused, she has left, or it's too old or already sent.
update public.kill_switches set enabled = false where name = 'push';
select pg_temp.want(not public.ring_reminders(), 'alerts switched off');
update public.kill_switches set enabled = true where name = 'push';
update public.kill_switches set enabled = false where name = 'club_life';
select pg_temp.want(not public.ring_reminders(), 'club life switched off');
update public.kill_switches set enabled = true where name = 'club_life';
update public.clubs set status = 'paused' where id = (select club from t);
select pg_temp.want(not public.ring_reminders(), 'a paused club');
update public.clubs set status = 'approved' where id = (select club from t);
update public.club_reminders set due_at = now() + interval '1 hour' where user_id = pg_temp.id('a1');
select pg_temp.want(not public.ring_reminders(), 'not due yet');
update public.club_reminders set due_at = now() - interval '25 hours' where user_id = pg_temp.id('a1');
select pg_temp.want(not public.ring_reminders(), 'one more than a day late stops ringing');
update public.club_reminders set due_at = now() - interval '1 minute' where user_id = pg_temp.id('a1');
select pg_temp.want(public.ring_reminders(), 'due again');
select public.push_due_reminders();
select pg_temp.want(not public.ring_reminders(), 'once it is claimed, no more rings');
drop schema net cascade;
select 'reminder_timer: ok' as result;
