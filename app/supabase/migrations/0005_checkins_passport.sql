-- Check-in and the rink passport (LOG.md, 2026-11-29: the plan and "What could a stranger do with this?").
--
-- The check-in rule (Decided): location is asked on the phone only at the tap, and the phone works out "at this rink" by
-- itself; no coordinates are ever sent here. A check-in is remembered for 4 hours (the rink and the time), then deleted.
-- Only the stamp stays: the rink, the first visit and a count. Nobody else can see any of it.

-- ---------- the stamp ----------

create table public.rink_stamps (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  first_visit date not null,
  visits integer not null default 1 check (visits between 1 and 100000),
  primary key (user_id, rink_id)
);

-- ---------- the check-in itself, for 4 hours only ----------

create table public.checkins (
  user_id uuid not null references auth.users on delete cascade,
  rink_id text not null references public.rinks on delete cascade,
  at timestamptz not null default now(),
  -- One per rink: an older one is deleted before a new one can go in, so two at once can't both count.
  primary key (user_id, rink_id)
);
create index checkins_at on public.checkins (at);

alter table public.rink_stamps enable row level security;
alter table public.checkins enable row level security;
revoke all on public.rink_stamps, public.checkins from anon, authenticated;

-- A skater reads their own stamps (with two-step sign-in and a profile). Nobody writes them except check_in below.
grant select on public.rink_stamps to authenticated;
create policy "own stamps" on public.rink_stamps for select to authenticated using (user_id = (select auth.uid()));
create policy "ready: stamps" on public.rink_stamps as restrictive for all to authenticated using ((select public.account_ready()));
-- checkins: no rules for anon or authenticated, so nobody reaches it through the API. Only check_in uses it.

-- Forgets every check-in older than 4 hours. Run at each check-in, and hourly by the scheduler where it exists.
create function public.forget_old_checkins()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.checkins c where c.at < now() - interval '4 hours';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- "I'm at this rink" (worked out on the phone). Returns what happened, for the page:
--   { ok, why, rink, new_stamp, again, first_visit, visits }
create function public.check_in(p_rink text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r record;
  recent integer;
  day date;
  s record;
  fresh boolean;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  -- One check-in at a time per skater, so sending several at once can't get past the limits below.
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  select k.id, k.name, k.time_zone into r from public.rinks k where k.id = left(coalesce(p_rink, ''), 40);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'That rink isn''t on the list.');
  end if;
  perform public.forget_old_checkins();
  -- One visit per rink per 4 hours: checking in again changes nothing.
  if exists (select 1 from public.checkins c where c.user_id = uid and c.rink_id = r.id) then
    select * into s from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id;
    return jsonb_build_object('ok', true, 'again', true, 'new_stamp', false, 'rink', r.id,
      'first_visit', s.first_visit, 'visits', s.visits);
  end if;
  -- At most 3 check-ins in 4 hours.
  select count(*) into recent from public.checkins c where c.user_id = uid;
  if recent >= 3 then
    return jsonb_build_object('ok', false, 'why', 'That''s 3 check-ins in 4 hours, the most there can be. Try again later.');
  end if;
  insert into public.checkins (user_id, rink_id) values (uid, r.id);
  -- The day of the visit, in the rink's own time zone.
  begin
    day := (now() at time zone r.time_zone)::date;
  exception when others then
    day := (now() at time zone 'America/Los_Angeles')::date;
  end;
  fresh := not exists (select 1 from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id);
  insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (uid, r.id, day, 1)
    on conflict (user_id, rink_id) do update set visits = public.rink_stamps.visits + 1;
  select * into s from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id;
  return jsonb_build_object('ok', true, 'again', false, 'new_stamp', fresh, 'rink', r.id,
    'first_visit', s.first_visit, 'visits', s.visits);
end;
$$;

revoke execute on function public.forget_old_checkins() from public, anon, authenticated;
revoke execute on function public.check_in(text) from public, anon;
grant execute on function public.check_in(text) to authenticated;

-- Hourly clean-up by Supabase's scheduler (pg_cron), where it can be switched on. Without it, old check-ins are still
-- cleared at every check-in. CI's plain Postgres has no pg_cron, so this quietly does nothing there.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-checkins', '7 * * * *', 'select public.forget_old_checkins()')$cron$;
    exception when others then
      raise notice 'The hourly clean-up could not be scheduled (%). Check-ins are still cleared at every check-in.', sqlerrm;
    end;
  end if;
end;
$$;
