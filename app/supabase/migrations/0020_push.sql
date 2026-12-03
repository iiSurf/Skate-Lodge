-- Lock-screen alerts (push) for sessions you picked (the owner, 2026-12-02: "Yes, build it"; the plan is in LOG.md). A phone
-- that turned alerts on gives us a push address on a known push service and two keys to encrypt with. When a change to a
-- session you picked goes live, the server (with its secret key) claims the alerts not yet sent and sends one push per
-- skater with fixed words; the phone shows "A session you picked changed." and nothing else (the owner chose fixed words).
-- Everything is decided here: the page only saves or forgets its own phone, and /api/push only asks what is due.

-- ---------- the switch ----------

insert into public.kill_switches (name, enabled, note)
values ('push', true, 'On: phones may turn on lock-screen alerts, and they are sent. Off: nothing is sent and no phone can turn them on.');

create function public.push_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'push'), false);
$$;

-- ---------- phones ----------

-- A push address must be https on a known push service: the server will send to it, so anything else could make our server
-- call an address of someone's choosing. Apple's, Google's, Mozilla's and Microsoft's, and nothing else.
create function public.push_address_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and char_length(p) between 30 and 600
    and p ~ '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]{1,40}\.notify\.windows\.com)/[A-Za-z0-9_./:%=+~?-]+$';
$$;

create table public.push_phones (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  endpoint text not null unique check (public.push_address_ok(endpoint)),
  -- The phone's public key (65 bytes) and its secret for this address (16 bytes), as base64url without padding.
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index push_phones_user on public.push_phones (user_id);
alter table public.push_phones enable row level security;
revoke all on table public.push_phones from public, anon, authenticated;

-- Which alerts have gone to the phones. Every alert from before this file counts as sent, so turning this on sends nothing old.
alter table public.schedule_alerts add column pushed_at timestamptz;
update public.schedule_alerts set pushed_at = now() where pushed_at is null;
create index schedule_alerts_unpushed on public.schedule_alerts (id) where pushed_at is null;

-- Pushes sent per skater per day (Pacific), for the daily cap. Only today's and yesterday's rows are kept.
create table public.push_sends (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  n integer not null default 0 check (n between 0 and 1000),
  primary key (user_id, day)
);
alter table public.push_sends enable row level security;
revoke all on table public.push_sends from public, anon, authenticated;

-- ---------- what the page may do: its own phone only ----------

create function public.save_phone(p_endpoint text, p_p256dh text, p_auth text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  if not public.push_on() then
    return jsonb_build_object('ok', false, 'why', 'Lock-screen alerts are switched off for now.');
  end if;
  if not public.push_address_ok(p_endpoint) or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$' then
    return jsonb_build_object('ok', false, 'why', 'This phone''s alert address wasn''t one we can use.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('push:' || me::text, 0));
  -- A phone belongs to the account signed in on it now: the same address under another account goes.
  delete from public.push_phones where endpoint = p_endpoint;
  -- At most 5 phones per skater: the oldest goes.
  delete from public.push_phones where id in (
    select p.id from public.push_phones p where p.user_id = me order by p.created_at desc, p.id desc offset 4);
  insert into public.push_phones (user_id, endpoint, p256dh, auth) values (me, p_endpoint, p_p256dh, p_auth);
  return jsonb_build_object('ok', true);
end;
$$;

create function public.forget_phone(p_endpoint text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.push_phones where user_id = auth.uid() and endpoint = p_endpoint;
  return jsonb_build_object('ok', true);
end;
$$;

-- Is this phone's address saved for me? (For the switch on the Account page.) Says nothing about anyone else's.
create function public.phone_saved(p_endpoint text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object('on', public.push_on(),
    'saved', exists (select 1 from public.push_phones p where p.user_id = auth.uid() and p.endpoint = p_endpoint));
end;
$$;

-- Every phone of mine, forgotten: before "sign out everywhere", and when an account closes.
create function public.forget_all_phones()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  delete from public.push_phones where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- /api/push asks this with the caller's own sign-in: only a ready account (two-step sign-in, a profile, not closed) may ring,
-- and the server flushes at most once every 5 seconds whoever rings. True when it's time to flush.
create table public.push_rings (
  id boolean primary key default true check (id),
  last_ring timestamptz not null default '-infinity'
);
insert into public.push_rings default values;
alter table public.push_rings enable row level security;
revoke all on table public.push_rings from public, anon, authenticated;

create function public.push_ring()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  went boolean;
begin
  perform public.ready_or_stop();
  update public.push_rings set last_ring = now() where id and last_ring < now() - interval '5 seconds' returning true into went;
  return coalesce(went, false);
end;
$$;

-- The one who undid a change hears nothing about their own undo (the separate review, 2026-12-02), as apply_change already
-- leaves out the author and the confirmer. Otherwise as in 0018.
create or replace function public.revert_change(p_id bigint, p_status text, p_by uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
begin
  select * into c from public.session_changes where id = p_id for update;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  -- Anything waiting on this session was suggested against the version being undone: turn it down.
  update public.session_changes set status = 'declined', ended_at = now() where session_id = c.session_id and status = 'waiting';
  if c.action = 'add' then
    update public.shared_sessions set removed = true where id = c.session_id;
  else
    update public.shared_sessions set kind = c.before ->> 'kind', day = (c.before ->> 'day')::date,
      start_time = (c.before ->> 'start')::time, end_time = (c.before ->> 'end')::time,
      price_cents = (c.before ->> 'price')::integer, note = c.before ->> 'note', cancelled = (c.before ->> 'cancelled')::boolean
    where id = c.session_id;
  end if;
  update public.session_changes set status = p_status, ended_at = now(), ended_by = p_by where id = p_id;
  -- Nothing earned for a change undone as wrong (a token already spent stays spent).
  if p_status = 'wrong' then
    delete from public.fresh_ice_earned e where e.change_id = p_id;
  end if;
  insert into public.schedule_alerts (user_id, change_id, what)
  select k.user_id, p_id, 'undone' from public.shared_picks k where k.session_id = c.session_id
    and k.user_id is distinct from p_by
  on conflict do nothing;
end;
$$;
revoke execute on function public.revert_change(bigint, text, uuid) from public, anon, authenticated;

-- ---------- what the server may do (its secret key only) ----------

-- At most once, never twice: an alert is marked sent when it's claimed, before the push goes out, so a push service that
-- fails or a server that stops loses that one push (the bell still has it) rather than ever buzzing a phone twice. The
-- separate review (2026-12-02) asked for "after"; at most once was kept on purpose, and every signed-in visit to the week
-- rings too, so a closed tab doesn't hold alerts back for long.
-- Claims up to 100 alerts not yet sent and returns the phones to push, one push per skater (the words are fixed, so one says it
-- all), at most 10 a day per skater. Claimed alerts are marked sent even when nothing goes out (switch off, the cap, no
-- phone, older than a day), so nothing piles up and floods a phone later. Two callers at once never claim the same alert.
create function public.push_due()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  who uuid[];
  out jsonb;
begin
  with due as (
    select a.id from public.schedule_alerts a where a.pushed_at is null order by a.id limit 100 for update skip locked
  ), marked as (
    update public.schedule_alerts a set pushed_at = now() from due where a.id = due.id
    returning a.user_id, a.at
  )
  select coalesce(array_agg(distinct m.user_id), '{}') into who from marked m where m.at > now() - interval '1 day';
  if not public.push_on() or cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  delete from public.push_sends where day < today - 1;
  -- Count this push against each skater's day, and keep only those under the cap.
  with counted as (
    insert into public.push_sends as s (user_id, day, n)
    select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set n = s.n + 1
    returning s.user_id, s.n
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb) into out
  from counted c join public.push_phones p on p.user_id = c.user_id
  join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.n <= 10;
  return out;
end;
$$;

-- The push service said this address is gone (404 or 410): forget it.
create function public.forget_dead_phone(p_endpoint text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.push_phones where endpoint = p_endpoint;
$$;

revoke execute on function public.push_on(), public.push_address_ok(text), public.push_due(), public.forget_dead_phone(text),
  public.save_phone(text, text, text), public.forget_phone(text), public.phone_saved(text), public.forget_all_phones(),
  public.push_ring() from public, anon, authenticated;
grant execute on function public.save_phone(text, text, text), public.forget_phone(text), public.phone_saved(text),
  public.forget_all_phones(), public.push_ring() to authenticated;
grant execute on function public.push_due(), public.forget_dead_phone(text) to service_role;
