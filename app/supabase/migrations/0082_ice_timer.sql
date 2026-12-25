-- The ice times' jobs move to the database's own timer (the owner, 2026-12-25: "Yes, move them"), like the reminders (0062). GitHub
-- was only the clock, often hours late, and its secrets stop working in a private repository once GitHub Pro ends. Run after 0081.
--
-- Each job is started with a ticket of its own: 32 random bytes that work once, for 2 minutes, and only for that job. We keep
-- only its hash. A ticket can only make the site read the rinks' calendars it reads anyway (api/refresh.js, api/kraken-calendar.js).

create table public.job_tickets (
  hash bytea primary key check (octet_length(hash) = 32),
  job text not null check (job in ('refresh', 'kraken-calendar')),
  made_at timestamptz not null default now()
);
alter table public.job_tickets enable row level security;
revoke all on public.job_tickets from public, anon, authenticated;

-- Asks the site to do one job. The testing project asks the live site too, which refuses its tickets (401) and reads nothing.
create function public.start_job(p_job text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  ticket text;
begin
  delete from public.job_tickets where made_at < now() - interval '2 minutes';
  if p_job is null or p_job not in ('refresh', 'kraken-calendar') or to_regnamespace('net') is null then
    return false;
  end if;
  ticket := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.job_tickets (hash, job) values (sha256(convert_to(ticket, 'UTF8')), p_job);
  -- Sent once this is saved. The address is fixed: only the job's name, one of the two above, is added. The site may work for longer
  -- than the minute we wait for its answer; what it read is in schedule_checks either way.
  perform net.http_post(url := 'https://skate-lodge.vercel.app/api/' || p_job, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Ticket ' || ticket), timeout_milliseconds := 60000);
  return true;
end;
$$;

-- For the site's server only: true once, for a ticket made for this job in the last 2 minutes.
create function public.take_job_ticket(p_job text, p_ticket text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_job is null or p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  delete from public.job_tickets t where t.hash = sha256(convert_to(p_ticket, 'UTF8')) and t.job = p_job and t.made_at > now() - interval '2 minutes';
  return found;
end;
$$;

revoke execute on function public.start_job(text), public.take_job_ticket(text, text) from public, anon, authenticated, service_role;
grant execute on function public.take_job_ticket(text, text) to service_role;

-- Times are UTC, at uneven minutes, never at midnight in Seattle: the calendars at about 5:41 am, 11:21 am, 4:51 pm and 9:11 pm, and
-- the Kraken rink's own at about 6:17 am, 12:43 pm and 6:29 pm (an hour later in summer).
do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    begin
      execute 'create extension if not exists pg_cron';
      execute 'create extension if not exists pg_net with schema extensions';
      execute $cron$select cron.schedule('ice-times-1', '41 13 * * *', 'select public.start_job(''refresh'')')$cron$;
      execute $cron$select cron.schedule('ice-times-2', '21 19 * * *', 'select public.start_job(''refresh'')')$cron$;
      execute $cron$select cron.schedule('ice-times-3', '51 0 * * *', 'select public.start_job(''refresh'')')$cron$;
      execute $cron$select cron.schedule('ice-times-4', '11 5 * * *', 'select public.start_job(''refresh'')')$cron$;
      execute $cron$select cron.schedule('kraken-times-1', '17 14 * * *', 'select public.start_job(''kraken-calendar'')')$cron$;
      execute $cron$select cron.schedule('kraken-times-2', '43 20 * * *', 'select public.start_job(''kraken-calendar'')')$cron$;
      execute $cron$select cron.schedule('kraken-times-3', '29 2 * * *', 'select public.start_job(''kraken-calendar'')')$cron$;
    exception when others then
      raise warning 'The ice times'' timer could not be scheduled (%). Switch on pg_cron and pg_net (Database, Extensions) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end $do$;
