-- The gate (BUILD.md phase 6): logs cleared after 30 days (SECURITY.md section 12) and alerts for spikes (section 13).
-- The plan and "What could a stranger do with this?" are in LOG.md, 2026-12-13. All three functions are run only by the
-- calendar job's key (service_role), from /api/refresh (server/housekeeping.js), which GitHub calls four times a day with
-- JOB_SECRET. No new table, no new scheduler, no new secret.
--
-- 1. tidy_logs(): deletes each kind of trace once it is past its own stated period. Never a record the privacy page says
--    is kept with an account (blocks, open reports, shared schedule changes and their reports, shop suggestions, the
--    inbox, a club's history).
-- 2. spike_counts(since): numbers only, never who: how many of each kind of thing happened since a time (or today).
-- 3. owner_phones(): the lock-screen addresses of the accounts listed in staff as the owner (0003), for the alert.
-- 4. The spike_alerts switch, ON: it can reach only the owner's own phones, with a kind and a number. The push switch
--    (0020) must be on too. To stop the alerts:
--      update public.kill_switches set enabled = false where name = 'spike_alerts';

insert into public.kill_switches (name, enabled, note) values ('spike_alerts', true, 'On: the owner''s phones get an alert when sign-ups, reports, blocks or other counts jump (kind and number only, at most one per kind per 6 hours).')
on conflict (name) do nothing;

create function public.tidy_logs()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  out jsonb := '{}'::jsonb;
  n integer;
begin
  -- Daily-limit counts: only today's limits use them (safety_try keeps 2 days for the skater who calls it).
  delete from public.safety_tries t where t.day < today - 2;
  get diagnostics n = row_count; out := out || jsonb_build_object('safety_tries', n);
  -- Pushes per skater per day: "Only today's and yesterday's rows are kept" (0020).
  delete from public.push_sends s where s.day < today - 1;
  get diagnostics n = row_count; out := out || jsonb_build_object('push_sends', n);
  -- The map's counts: "today's count" (the privacy page). A row from an earlier day would tell the last day a skater used it.
  -- Not while its 10-minute window of map looks is still running (a look just after midnight keeps its limit).
  delete from public.rink_map_limits l where l.day < today and l.window_start < now() - interval '10 minutes';
  get diagnostics n = row_count; out := out || jsonb_build_object('rink_map_limits', n);
  -- Friend codes work for 10 minutes.
  delete from public.friend_codes c where c.expires_at < now();
  get diagnostics n = row_count; out := out || jsonb_build_object('friend_codes', n);
  -- Check-ins after about 4 hours, and ended "I am here": the scheduler clears these too (0005, 0036); this is a second net.
  -- Rows a check-in is busy with are skipped, as forget_old_checkins does (0005), so the clean-up never waits on one.
  delete from public.checkins c
    where c.ctid in (select o.ctid from public.checkins o where o.at < now() - interval '4 hours' for update skip locked);
  get diagnostics n = row_count; out := out || jsonb_build_object('checkins', n);
  delete from public.rink_presence p where p.until <= now();
  get diagnostics n = row_count; out := out || jsonb_build_object('rink_presence', n);
  -- Invites used or run out more than 30 days ago (a sign-up invite holds an email). A deleted invite answers as one that
  -- doesn't match, as a used or old one already does.
  delete from public.invites i
    where (i.used_at is not null and i.used_at < now() - interval '30 days') or (i.used_at is null and i.expires_at < now() - interval '30 days');
  get diagnostics n = row_count; out := out || jsonb_build_object('invites', n);
  delete from public.club_invites i
    where (i.used_at is not null and i.used_at < now() - interval '30 days') or (i.used_at is null and i.expires_at < now() - interval '30 days');
  get diagnostics n = row_count; out := out || jsonb_build_object('club_invites', n);
  -- The spike alerts' "sent" claims (server/spikes.js), after 30 days.
  delete from public.job_runs j where j.name like 'spike:%' and j.last_started < now() - interval '30 days';
  get diagnostics n = row_count; out := out || jsonb_build_object('spike_claims', n);
  -- The owner's record, after its stated 2 years (forget_closed does this too, 0012).
  delete from public.owner_actions a where a.at < now() - interval '2 years';
  get diagnostics n = row_count; out := out || jsonb_build_object('owner_actions', n);
  return out;
end;
$$;

-- Counts only. "since" is clamped to the last 7 days, so the function can't be used to count further back.
create function public.spike_counts(p_since timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select greatest(coalesce(p_since, now() - interval '6 hours'), now() - interval '7 days') as since, public.la_today() as today)
  select jsonb_build_object(
    'signups', (select count(*) from auth.users u, s where u.created_at >= s.since),
    'reports', (select count(*) from public.account_reports r, s where r.at >= s.since)
             + (select count(*) from public.change_reports r, s where r.at >= s.since)
             + (select count(*) from public.shop_reports r, s where r.at >= s.since),
    'under13', (select count(*) from public.account_reports r, s where r.at >= s.since and r.reason = 'under-13'),
    'blocks', (select count(*) from public.blocks b, s where b.at >= s.since),
    'proposals', (select count(*) from public.session_changes c, s where c.created_at >= s.since)
               + (select count(*) from public.shop_suggestions c, s where c.created_at >= s.since),
    'failed_reads', (select count(*) from public.source_checks c, s where c.ok = false and c.last_tried >= s.since),
    'map_starts', (select coalesce(sum(l.starts), 0) from public.rink_map_limits l, s where l.day = s.today),
    'asks', (select coalesce(sum(t.n), 0) from public.safety_tries t, s where t.day = s.today and t.kind in ('ask', 'code', 'share'))
  );
$$;

-- The owner's phones, for the spike alert. Nobody else's.
create function public.owner_phones()
returns table (endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.endpoint, p.p256dh, p.auth from public.push_phones p join public.staff s on s.user_id = p.user_id and s.role = 'owner';
$$;

revoke execute on function public.tidy_logs(), public.spike_counts(timestamptz), public.owner_phones() from public, anon, authenticated;
grant execute on function public.tidy_logs(), public.spike_counts(timestamptz), public.owner_phones() to service_role;
