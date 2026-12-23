-- Calendar reminders on time (the owner, 2026-12-23: "Yes, build it"). GitHub started the hourly job up to 8 hours late, so the
-- database keeps the time itself: every 5 minutes, only if a reminder is due, it asks the site to send what's due. Run after 0061.
--
-- It proves who it is with a ticket: 32 random bytes that work once, for 2 minutes. We keep only its hash (the ticket
-- itself waits in pg_net's queue until it's sent), and there is no lasting secret here to store or lose. A ticket can only make the site send what was already owed (api/push.js).

create table public.push_tickets (
  hash bytea primary key check (octet_length(hash) = 32),
  made_at timestamptz not null default now()
);
alter table public.push_tickets enable row level security;
revoke all on public.push_tickets from public, anon, authenticated;

-- The testing project rings the live site too, which refuses its tickets (401) and sends nothing.
-- The same reminders push_due_reminders (0060) would claim. One more than a day late is left for the next visit to the app, so
-- nothing that can't be sent keeps ringing.
create function public.ring_reminders()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  ticket text;
begin
  delete from public.push_tickets where made_at < now() - interval '2 minutes';
  if not public.push_on() or not public.club_life_on() or to_regnamespace('net') is null or not exists (
    select 1 from public.club_reminders r where r.sent_at is null and r.due_at <= now() and r.due_at > now() - interval '1 day'
      and exists (select 1 from public.club_thing(r.what, r.ref) t join public.club_members m on m.club_id = t.club_id and m.user_id = r.user_id join public.clubs c on c.id = t.club_id and c.status = 'approved')
      and (r.what <> 'order' or exists (select 1 from public.club_orders o where o.id = r.ref and o.closes_at > now()))) then
    return false;
  end if;
  ticket := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.push_tickets (hash) values (sha256(convert_to(ticket, 'UTF8')));
  -- Sent once this is saved, so the ticket is there when the site asks about it. The address is fixed: nothing chooses it.
  perform net.http_post(url := 'https://skate-lodge.vercel.app/api/push', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Ticket ' || ticket), timeout_milliseconds := 30000);
  return true;
end;
$$;

-- For the site's server only: true once for a ticket made in the last 2 minutes.
create function public.take_push_ticket(p_ticket text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  delete from public.push_tickets t where t.hash = sha256(convert_to(p_ticket, 'UTF8')) and t.made_at > now() - interval '2 minutes';
  return found;
end;
$$;

revoke execute on function public.ring_reminders(), public.take_push_ticket(text) from public, anon, authenticated, service_role;
grant execute on function public.take_push_ticket(text) to service_role;

do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    begin
      execute 'create extension if not exists pg_cron';
      execute 'create extension if not exists pg_net with schema extensions';
      execute $cron$select cron.schedule('ring-reminders', '*/5 * * * *', 'select public.ring_reminders()')$cron$;
    exception when others then
      raise warning 'The reminder timer could not be scheduled (%). Switch on pg_cron and pg_net (Database, Extensions) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end $do$;
