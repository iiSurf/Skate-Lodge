-- The ice times' timer (0082). net.http_post is a stand-in that writes down what would be sent.
\set ON_ERROR_STOP 1
reset role;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
drop schema if exists net cascade; -- an earlier test's own stand-in
select pg_temp.want(not public.start_job('refresh') and not exists (select 1 from public.job_tickets), 'without pg_net nothing happens, and nothing breaks');
create schema net;
create table net.asked (url text, body jsonb, headers jsonb, ms integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 2000) returns bigint language sql as $$
  insert into net.asked values (url, body, headers, timeout_milliseconds) returning 1::bigint $$;

select pg_temp.want(not public.start_job('push') and not public.start_job('../evil') and not public.start_job(null) and not exists (select 1 from net.asked), 'only the two jobs');
select pg_temp.want(public.start_job('refresh') and public.start_job('kraken-calendar'), 'both jobs ask the site');
select pg_temp.want((select array_agg(url order by url) from net.asked) = array['https://skate-lodge.vercel.app/api/kraken-calendar', 'https://skate-lodge.vercel.app/api/refresh'], 'our own two addresses');
select pg_temp.want((select bool_and(body = '{}' and ms = 60000 and headers ->> 'authorization' ~ '^Ticket [0-9a-f]{64}$') from net.asked), 'a ticket and nothing else');
create temp table k as select split_part(url, '/api/', 2) job, substr(headers ->> 'authorization', 8) ticket from net.asked;
grant select on k to service_role;
select pg_temp.want(not exists (select 1 from public.job_tickets t join k on encode(t.hash, 'hex') = k.ticket), 'only the hash is kept');

set role service_role;
do $$ begin perform public.start_job('refresh'); raise exception 'TEST FAILED: the server can start one'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.job_tickets; raise exception 'TEST FAILED: the tickets can be read'; exception when insufficient_privilege then null; end $$;
do $$ declare r text := (select ticket from k where job = 'refresh'); c text := (select ticket from k where job = 'kraken-calendar'); begin
  if public.take_job_ticket('refresh', repeat('a', 64)) or public.take_job_ticket('refresh', null) or public.take_job_ticket(null, r) or public.take_job_ticket('refresh', 'x') then raise exception 'TEST FAILED: a made-up ticket works'; end if;
  if public.take_job_ticket('refresh', c) or public.take_job_ticket('kraken-calendar', r) then raise exception 'TEST FAILED: a ticket works for the other job'; end if;
  if public.take_push_ticket(r) then raise exception 'TEST FAILED: a job''s ticket sends alerts'; end if;
  if not public.take_job_ticket('refresh', r) or not public.take_job_ticket('kraken-calendar', c) then raise exception 'TEST FAILED: a real ticket is refused'; end if;
  if public.take_job_ticket('refresh', r) then raise exception 'TEST FAILED: a ticket works twice'; end if;
end $$;
set role authenticated;
do $$ begin perform public.take_job_ticket('refresh', 'x'); raise exception 'TEST FAILED: a skater can try tickets'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.start_job('refresh'); raise exception 'TEST FAILED: a skater can start a job'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.job_tickets; raise exception 'TEST FAILED: a skater can read tickets'; exception when insufficient_privilege then null; end $$;
set role anon;
do $$ begin perform public.start_job('refresh'); raise exception 'TEST FAILED: a stranger can start a job'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.take_job_ticket('refresh', 'x'); raise exception 'TEST FAILED: a stranger can try tickets'; exception when insufficient_privilege then null; end $$;
reset role;

insert into public.job_tickets values (sha256(convert_to(repeat('b', 64), 'UTF8')), 'refresh', now() - interval '3 minutes');
select pg_temp.want(not public.take_job_ticket('refresh', repeat('b', 64)), 'a ticket ends after 2 minutes');
select pg_temp.want(public.start_job('refresh'), 'asks again');
select pg_temp.want((select count(*) = 1 and bool_and(made_at > now() - interval '2 minutes') from public.job_tickets), 'old tickets are swept up');
delete from public.job_tickets;
drop schema net cascade;
