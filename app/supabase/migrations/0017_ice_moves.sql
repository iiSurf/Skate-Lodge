-- When the ice moves (phase 5; the owner approved the plan, the drawing design/ice-moves.html and the numbers,
-- 2026-12-02). Skaters with a rink's stamp, coaches and club admins keep a shared list of that rink's sessions. A change is
-- a suggestion made only of choices until someone else with a stamp, or a coach or club admin, confirms it; a coach's or
-- admin's change goes live at once. Everyone who picked a session hears when a change to it goes live, with where it came
-- from and never who. The helper earns a Fresh Ice token. Everything is decided here; the page only asks.

-- ---------- the switch ----------

insert into public.kill_switches (name, enabled, note)
values ('shared_updates', true, 'On: skaters with a stamp, coaches and admins may suggest and confirm schedule changes.');

-- ---------- sessions people keep ----------

create table public.shared_sessions (
  id uuid primary key default gen_random_uuid(),
  rink_id text not null references public.rinks on delete cascade,
  kind text not null check (kind in ('freestyle', 'public', 'stick', 'learn', 'adult', 'other')),
  day date not null,
  start_time time not null,
  end_time time not null,
  price_cents integer check (price_cents between 0 and 20000),
  note text check (note in ('holiday', 'moved', 'cancelled')),
  cancelled boolean not null default false,
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index shared_sessions_day on public.shared_sessions (day, rink_id);

-- A change: add, move or cancel. 'before' keeps the session as it was, for the history and for undoing.
create table public.session_changes (
  id bigint generated always as identity primary key,
  rink_id text not null references public.rinks on delete cascade,
  session_id uuid references public.shared_sessions on delete cascade,
  action text not null check (action in ('add', 'move', 'cancel')),
  kind text not null check (kind in ('freestyle', 'public', 'stick', 'learn', 'adult', 'other')),
  day date not null,
  start_time time not null,
  end_time time not null,
  price_cents integer check (price_cents between 0 and 20000),
  note text check (note in ('holiday', 'moved', 'cancelled')),
  before jsonb,
  status text not null default 'waiting' check (status in ('waiting', 'live', 'declined', 'undone', 'wrong')),
  by_user uuid references auth.users on delete set null,
  confirmed_by uuid references auth.users on delete set null,
  how text check (how in ('skaters', 'coach', 'coach-own')),
  reach integer not null default 0,
  created_at timestamptz not null default now(),
  live_at timestamptz,
  ended_at timestamptz,
  check (end_time > start_time)
);
create index session_changes_session on public.session_changes (session_id, created_at desc);
create index session_changes_by on public.session_changes (by_user, created_at desc);
-- One suggestion waiting per session at a time.
create unique index session_changes_one_waiting on public.session_changes (session_id) where status = 'waiting' and session_id is not null;

-- "This is wrong", one per skater per change.
create table public.change_reports (
  change_id bigint not null references public.session_changes on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (change_id, user_id)
);

-- Picks, signed in only; with no account they stay on the phone.
create table public.shared_picks (
  user_id uuid not null references auth.users on delete cascade,
  session_id uuid not null references public.shared_sessions on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, session_id)
);
create index shared_picks_session on public.shared_picks (session_id);

-- An alert: a change to a session you picked went live, or was undone. Its words are worked out when it's read.
create table public.schedule_alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  change_id bigint not null references public.session_changes on delete cascade,
  what text not null check (what in ('live', 'undone')),
  at timestamptz not null default now(),
  unique (user_id, change_id, what)
);

-- Fresh Ice: a token earned for a change of yours someone else confirmed, and the days you spent them on.
create table public.fresh_ice_earned (
  user_id uuid not null references auth.users on delete cascade,
  change_id bigint not null references public.session_changes on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, change_id)
);
create table public.fresh_ice_days (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Counted in "skaters picked this", by each skater's own choice; off at first.
alter table public.profiles add column count_me boolean not null default false;

-- Every table only through the functions below.
alter table public.shared_sessions enable row level security;
alter table public.session_changes enable row level security;
alter table public.change_reports enable row level security;
alter table public.shared_picks enable row level security;
alter table public.schedule_alerts enable row level security;
alter table public.fresh_ice_earned enable row level security;
alter table public.fresh_ice_days enable row level security;
revoke all on public.shared_sessions, public.session_changes, public.change_reports, public.shared_picks,
  public.schedule_alerts, public.fresh_ice_earned, public.fresh_ice_days from anon, authenticated;

-- ---------- helpers (server functions only) ----------

create function public.la_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Los_Angeles')::date;
$$;

-- A coach or admin in an approved club: the club has vouched for them.
create function public.is_trusted(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.club_members m join public.clubs c on c.id = m.club_id and c.status = 'approved'
                 where m.user_id = p_uid and m.role in ('coach', 'admin'));
$$;

-- May suggest and confirm at this rink: its stamp, or trusted.
create function public.may_change(p_uid uuid, p_rink text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.rink_stamps s where s.user_id = p_uid and s.rink_id = p_rink) or public.is_trusted(p_uid);
$$;

create function public.shared_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'shared_updates'), false);
$$;

create function public.session_json(s public.shared_sessions)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('kind', s.kind, 'day', s.day, 'start', to_char(s.start_time, 'HH24:MI'), 'end', to_char(s.end_time, 'HH24:MI'),
    'price', s.price_cents, 'note', s.note, 'cancelled', s.cancelled);
$$;

-- Plain words for a session in an alert: "Sat Dec 5, 7:30 – 8:30 pm".
create function public.when_words(p_day date, p_start time, p_end time)
returns text
language sql
immutable
set search_path = ''
as $$
  select to_char(p_day, 'Dy Mon FMDD') || ', ' || ltrim(lower(to_char(p_start, 'FMHH12:MI am')), '0') || ' – ' || ltrim(lower(to_char(p_end, 'FMHH12:MI am')), '0');
$$;

create function public.kind_words(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind when 'freestyle' then 'freestyle' when 'public' then 'public skating' when 'stick' then 'stick and puck'
    when 'learn' then 'learn to skate' when 'adult' then 'adult session' else 'session' end;
$$;

-- Puts a change in place, alerts everyone who picked the session (but the two who made it), and pays the helper.
create function public.apply_change(p_id bigint, p_confirmer uuid, p_how text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
  s public.shared_sessions;
  sid uuid;
  wk date := date_trunc('week', public.la_today())::date;
  held integer;
  this_week integer;
  flip boolean;
begin
  select * into c from public.session_changes where id = p_id for update;
  if c.action = 'add' then
    insert into public.shared_sessions (rink_id, kind, day, start_time, end_time, price_cents, note)
    values (c.rink_id, c.kind, c.day, c.start_time, c.end_time, c.price_cents, c.note) returning id into sid;
  else
    sid := c.session_id;
    select * into s from public.shared_sessions where id = sid for update;
    if c.action = 'move' then
      update public.shared_sessions set kind = c.kind, day = c.day, start_time = c.start_time, end_time = c.end_time,
        price_cents = c.price_cents, note = c.note, cancelled = false where id = sid;
    else
      update public.shared_sessions set cancelled = true, note = coalesce(c.note, 'cancelled') where id = sid;
    end if;
  end if;
  update public.session_changes set session_id = sid, status = 'live', confirmed_by = p_confirmer, how = p_how, live_at = now(),
    reach = (select count(*) from public.shared_picks k where k.session_id = sid and k.user_id is distinct from c.by_user)
  where id = p_id;
  insert into public.schedule_alerts (user_id, change_id, what)
  select k.user_id, p_id, 'live' from public.shared_picks k
  where k.session_id = sid and k.user_id is distinct from c.by_user and k.user_id is distinct from p_confirmer
  on conflict do nothing;
  -- A token only through someone else's confirmation, at most 2 a week, hold 3, and none for putting a session back the
  -- way it was a few days ago (changing something back and forth).
  if p_how = 'skaters' or (p_how = 'coach' and p_confirmer is distinct from c.by_user) then
    flip := c.action = 'move' and exists (select 1 from public.session_changes o where o.session_id = sid and o.id <> p_id
      and o.live_at > now() - interval '7 days' and o.before is not null
      and o.before ->> 'day' = c.day::text and o.before ->> 'start' = to_char(c.start_time, 'HH24:MI') and o.before ->> 'end' = to_char(c.end_time, 'HH24:MI'));
    select count(*) filter (where (e.at at time zone 'America/Los_Angeles')::date >= wk) into this_week from public.fresh_ice_earned e where e.user_id = c.by_user;
    held := (select count(*) from public.fresh_ice_earned e where e.user_id = c.by_user) - (select count(*) from public.fresh_ice_days d where d.user_id = c.by_user);
    if c.by_user is not null and not flip and this_week < 2 and held < 3 then
      insert into public.fresh_ice_earned (user_id, change_id) values (c.by_user, p_id) on conflict do nothing;
    end if;
  end if;
end;
$$;

-- Puts a live change back the way it was (status 'undone' by a coach, or 'wrong' after reports), and tells the pickers.
create function public.revert_change(p_id bigint, p_status text)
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
  if c.action = 'add' then
    update public.shared_sessions set removed = true where id = c.session_id;
  else
    update public.shared_sessions set kind = c.before ->> 'kind', day = (c.before ->> 'day')::date,
      start_time = (c.before ->> 'start')::time, end_time = (c.before ->> 'end')::time,
      price_cents = (c.before ->> 'price')::integer, note = c.before ->> 'note', cancelled = (c.before ->> 'cancelled')::boolean
    where id = c.session_id;
  end if;
  update public.session_changes set status = p_status, ended_at = now() where id = p_id;
  -- Nothing earned for a change undone as wrong (a token already spent stays spent).
  if p_status = 'wrong' then
    delete from public.fresh_ice_earned e where e.change_id = p_id;
  end if;
  insert into public.schedule_alerts (user_id, change_id, what)
  select k.user_id, p_id, 'undone' from public.shared_picks k where k.session_id = c.session_id
  on conflict do nothing;
end;
$$;

-- ---------- for everyone: the sessions ----------

-- The week's sessions from skaters, with where the last change came from. Nothing about any person.
create function public.shared_week(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'rink', s.rink_id, 'kind', s.kind, 'date', s.day,
      'start', to_char(s.start_time, 'HH24:MI'), 'end', to_char(s.end_time, 'HH24:MI'), 'price', s.price_cents, 'note', s.note,
      'cancelled', s.cancelled, 'how', l.how, 'action', l.action,
      'was', case when l.action = 'move' then l.before end,
      'waiting', exists (select 1 from public.session_changes w where w.session_id = s.id and w.status = 'waiting'))
    order by s.day, s.start_time, s.rink_id), '[]'::jsonb)
  from public.shared_sessions s
  left join lateral (select c.how, c.action, c.before from public.session_changes c
                     where c.session_id = s.id and c.status = 'live' order by c.live_at desc limit 1) l on true
  where not s.removed and s.day between greatest(p_from, public.la_today()) and least(p_to, public.la_today() + 42);
$$;

-- ---------- for skaters ----------

-- What this skater may do this week: where they may suggest, their picks, counts from 3, what waits for a yes.
create function public.my_ice(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  trusted boolean;
begin
  perform public.ready_or_stop();
  trusted := public.is_trusted(me);
  return jsonb_build_object(
    'on', public.shared_on(),
    'trusted', trusted,
    'count_me', (select p.count_me from public.profiles p where p.id = me),
    'rinks', case when trusted then (select coalesce(jsonb_agg(r.id order by r.name), '[]'::jsonb) from public.rinks r)
                  else (select coalesce(jsonb_agg(t.rink_id order by t.rink_id), '[]'::jsonb) from public.rink_stamps t where t.user_id = me) end,
    'picks', (select coalesce(jsonb_agg(k.session_id), '[]'::jsonb) from public.shared_picks k join public.shared_sessions s on s.id = k.session_id
              where k.user_id = me and not s.removed and s.day >= public.la_today()),
    'counts', (select coalesce(jsonb_object_agg(x.session_id, x.n), '{}'::jsonb) from (
                 select k.session_id, count(*) as n from public.shared_picks k
                 join public.shared_sessions s on s.id = k.session_id join public.profiles p on p.id = k.user_id
                 where s.day between p_from and p_to and not s.removed and p.count_me and p.closed_at is null
                 group by k.session_id having count(*) >= 3) x),
    -- Waiting suggestions: shown to those who may confirm at that rink, and to those who picked that session.
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'session', c.session_id, 'rink', c.rink_id, 'action', c.action,
                  'kind', c.kind, 'date', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
                  'price', c.price_cents, 'note', c.note, 'before', c.before, 'mine', c.by_user = me,
                  'may', public.may_change(me, c.rink_id) and c.by_user is distinct from me) order by c.created_at), '[]'::jsonb)
                from public.session_changes c
                where c.status = 'waiting' and c.day between p_from - 42 and p_to + 42
                  and (c.by_user = me or public.may_change(me, c.rink_id)
                       or exists (select 1 from public.shared_picks k where k.user_id = me and k.session_id = c.session_id))),
    -- The latest live change of each session in the last 7 days, which those who may change it can call wrong (or a coach undo).
    'recent', (select coalesce(jsonb_object_agg(x.session_id, jsonb_build_object('id', x.id, 'reported', x.reported, 'mine', x.mine)), '{}'::jsonb) from (
                 select distinct on (c.session_id) c.session_id, c.id, c.by_user = me as mine,
                   exists (select 1 from public.change_reports r where r.change_id = c.id and r.user_id = me) as reported
                 from public.session_changes c join public.shared_sessions s on s.id = c.session_id
                 where c.status = 'live' and c.live_at > now() - interval '7 days' and s.day between p_from and p_to
                   and public.may_change(me, c.rink_id)
                 order by c.session_id, c.live_at desc) x));
end;
$$;

-- Suggest a change. p_action 'add' (p_rink and the details), 'move' (p_session and the new details) or 'cancel' (p_session).
create function public.suggest_change(p_action text, p_rink text default null, p_session uuid default null, p_kind text default null,
  p_day date default null, p_start text default null, p_end text default null, p_price integer default null, p_note text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.shared_sessions;
  rink text;
  st time;
  en time;
  mins integer;
  trusted boolean;
  today date := public.la_today();
  new_id bigint;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  if p_action not in ('add', 'move', 'cancel') then
    return jsonb_build_object('ok', false, 'why', 'That isn''t a change we know.');
  end if;
  if p_action = 'add' then
    rink := p_rink;
    if not exists (select 1 from public.rinks r where r.id = rink) then
      return jsonb_build_object('ok', false, 'why', 'That rink isn''t on our list.');
    end if;
  else
    select * into s from public.shared_sessions where id = p_session and not removed;
    if s.id is null then
      return jsonb_build_object('ok', false, 'why', 'That session isn''t on the list any more.');
    end if;
    rink := s.rink_id;
  end if;
  if not public.may_change(me, rink) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can suggest a change here.');
  end if;
  trusted := public.is_trusted(me);
  if (select count(*) from public.session_changes c where c.by_user = me and c.created_at > now() - interval '1 day') >= (case when trusted then 40 else 10 end) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most suggestions for one day. Try again tomorrow.');
  end if;

  if p_action = 'cancel' then
    if s.cancelled then
      return jsonb_build_object('ok', false, 'why', 'That session is already cancelled.');
    end if;
    if not trusted and (select count(*) from public.session_changes c where c.by_user = me and c.rink_id = rink and c.action = 'cancel'
                        and c.created_at > now() - interval '1 day') >= 3 then
      return jsonb_build_object('ok', false, 'why', 'Cancelling more than 3 sessions at one rink in a day needs a coach or club admin.');
    end if;
    p_kind := s.kind; p_day := s.day; st := s.start_time; en := s.end_time; p_price := s.price_cents;
    if p_note is null then p_note := 'cancelled'; end if;
  else
    if p_kind is null or p_kind not in ('freestyle', 'public', 'stick', 'learn', 'adult', 'other') then
      return jsonb_build_object('ok', false, 'why', 'Choose the kind of session.');
    end if;
    if p_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      return jsonb_build_object('ok', false, 'why', 'Choose a start and an end time.');
    end if;
    st := p_start::time; en := p_end::time;
    mins := extract(epoch from (en - st))::integer / 60;
    if en <= st or mins < 30 or mins > 240 then
      return jsonb_build_object('ok', false, 'why', 'A session is between 30 minutes and 4 hours, and ends after it starts.');
    end if;
    if p_day is null or p_day < today or p_day > today + 35 then
      return jsonb_build_object('ok', false, 'why', 'Choose a day from today up to 5 weeks ahead.');
    end if;
    if p_price is not null and (p_price < 0 or p_price > 20000) then
      return jsonb_build_object('ok', false, 'why', 'Choose a price from $0 to $200, or leave it out.');
    end if;
    if exists (select 1 from public.shared_sessions o where o.rink_id = rink and o.day = p_day and o.start_time = st and o.kind = p_kind
               and not o.removed and not o.cancelled and o.id is distinct from p_session) then
      return jsonb_build_object('ok', false, 'why', 'That session is already on the list.');
    end if;
    if p_action = 'move' and s.day = p_day and s.start_time = st and s.end_time = en and s.kind = p_kind
       and s.price_cents is not distinct from p_price and not s.cancelled then
      return jsonb_build_object('ok', false, 'why', 'That''s how the session is already.');
    end if;
  end if;
  if p_note is not null and p_note not in ('holiday', 'moved', 'cancelled') then
    return jsonb_build_object('ok', false, 'why', 'Choose a reason from the list, or none.');
  end if;
  if p_action <> 'add' and exists (select 1 from public.session_changes c where c.session_id = s.id and c.status = 'waiting') then
    return jsonb_build_object('ok', false, 'why', 'A change to this session is already waiting to be confirmed.');
  end if;
  if p_action = 'add' and exists (select 1 from public.session_changes c where c.rink_id = rink and c.action = 'add' and c.status = 'waiting'
                                  and c.day = p_day and c.start_time = st and c.kind = p_kind) then
    return jsonb_build_object('ok', false, 'why', 'That session is already waiting to be confirmed.');
  end if;

  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, price_cents, note, before, by_user)
  values (rink, case when p_action = 'add' then null else s.id end, p_action, p_kind, p_day, st, en, p_price, p_note,
          case when p_action = 'add' then null else public.session_json(s) end, me)
  returning id into new_id;
  if trusted then
    perform public.apply_change(new_id, me, 'coach-own');
    return jsonb_build_object('ok', true, 'live', true);
  end if;
  return jsonb_build_object('ok', true, 'live', false);
end;
$$;

-- Confirm someone else's suggestion: another stamp holder, or a coach or club admin.
create function public.confirm_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.session_changes;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'waiting' then
    return jsonb_build_object('ok', false, 'why', 'That suggestion isn''t waiting any more.');
  end if;
  if c.by_user = me then
    return jsonb_build_object('ok', false, 'why', 'Someone else has to confirm your suggestion.');
  end if;
  if not public.may_change(me, c.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can confirm here.');
  end if;
  if c.action = 'add' and exists (select 1 from public.shared_sessions o where o.rink_id = c.rink_id and o.day = c.day and o.start_time = c.start_time
                                  and o.kind = c.kind and not o.removed and not o.cancelled) then
    update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
    return jsonb_build_object('ok', false, 'why', 'That session is already on the list.');
  end if;
  perform public.apply_change(p_id, me, case when public.is_trusted(me) then 'coach' else 'skaters' end);
  return jsonb_build_object('ok', true);
end;
$$;

-- "This is wrong". A waiting suggestion is turned down. A live change is undone at once by a coach or club admin, or
-- after 3 different skaters with the stamp say so. Only the latest change of a session can be undone.
create function public.report_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.session_changes;
  n integer;
begin
  perform public.ready_or_stop();
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status not in ('waiting', 'live') then
    return jsonb_build_object('ok', false, 'why', 'That change can''t be reported now.');
  end if;
  if c.by_user = me then
    return jsonb_build_object('ok', false, 'why', 'That''s your own change.');
  end if;
  if not public.may_change(me, c.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can do that here.');
  end if;
  if c.status = 'waiting' then
    update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
    return jsonb_build_object('ok', true, 'done', 'declined');
  end if;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  if (select count(*) from public.change_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
  select count(*) into n from public.change_reports r where r.change_id = p_id;
  if public.is_trusted(me) or n >= 3 then
    perform public.revert_change(p_id, 'wrong');
    return jsonb_build_object('ok', true, 'done', 'undone');
  end if;
  return jsonb_build_object('ok', true, 'done', 'counted');
end;
$$;

-- A coach or club admin puts the last version back in one tap.
create function public.undo_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
begin
  perform public.ready_or_stop();
  if not public.is_trusted(auth.uid()) then
    return jsonb_build_object('ok', false, 'why', 'Only a coach or club admin can undo a change.');
  end if;
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'live' then
    return jsonb_build_object('ok', false, 'why', 'That change isn''t live.');
  end if;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  perform public.revert_change(p_id, 'undone');
  return jsonb_build_object('ok', true);
end;
$$;

-- Pick or unpick a session from skaters.
create function public.pick_shared(p_session uuid, p_on boolean)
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
  if not p_on then
    delete from public.shared_picks k where k.user_id = me and k.session_id = p_session;
    return jsonb_build_object('ok', true);
  end if;
  if not exists (select 1 from public.shared_sessions s where s.id = p_session and not s.removed and s.day >= public.la_today()) then
    return jsonb_build_object('ok', false, 'why', 'That session isn''t on the list any more.');
  end if;
  if (select count(*) from public.shared_picks k where k.user_id = me) >= 300 then
    delete from public.shared_picks k where k.user_id = me
      and k.session_id in (select s.id from public.shared_sessions s where s.day < public.la_today());
  end if;
  insert into public.shared_picks (user_id, session_id) values (me, p_session) on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.set_count_me(p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  update public.profiles set count_me = coalesce(p_on, false) where id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Fresh Ice: tokens held, the days chosen, and how many changes of yours went live.
create function public.my_fresh_ice()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'held', greatest(0, (select count(*) from public.fresh_ice_earned e where e.user_id = me) - (select count(*) from public.fresh_ice_days d where d.user_id = me)),
    'this_week', (select count(*) from public.fresh_ice_earned e where e.user_id = me
                  and (e.at at time zone 'America/Los_Angeles')::date >= date_trunc('week', public.la_today())::date),
    'days', (select coalesce(jsonb_agg(d.day order by d.day), '[]'::jsonb) from public.fresh_ice_days d where d.user_id = me and d.day >= public.la_today()),
    'kept', (select count(*) from public.session_changes c where c.by_user = me and c.live_at is not null and c.status <> 'wrong'));
end;
$$;

-- Spend a token on today or a day in the next week.
create function public.use_fresh_ice(p_day date)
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
  if p_day is null or p_day < public.la_today() or p_day > public.la_today() + 7 then
    return jsonb_build_object('ok', false, 'why', 'Choose today or a day in the next week.');
  end if;
  perform 1 from public.profiles p where p.id = me for update;
  if (select count(*) from public.fresh_ice_earned e where e.user_id = me) - (select count(*) from public.fresh_ice_days d where d.user_id = me) < 1 then
    return jsonb_build_object('ok', false, 'why', 'You have no Fresh Ice tokens yet.');
  end if;
  if exists (select 1 from public.fresh_ice_days d where d.user_id = me and d.day = p_day) then
    return jsonb_build_object('ok', false, 'why', 'That day already has a token.');
  end if;
  insert into public.fresh_ice_days (user_id, day) values (me, p_day);
  return jsonb_build_object('ok', true);
end;
$$;

-- The owner's review: changes undone as wrong in the last 30 days, without names.
create function public.review_schedule()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if not exists (select 1 from public.staff t where t.user_id = auth.uid() and t.role = 'owner') then
    raise exception 'Only the owner can see this.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rink', r.name, 'action', c.action, 'kind', c.kind, 'day', c.day,
      'start', to_char(c.start_time, 'HH24:MI'), 'reports', (select count(*) from public.change_reports x where x.change_id = c.id),
      'by_changes', (select count(*) from public.session_changes o where o.by_user = c.by_user and o.status = 'wrong'), 'at', c.ended_at)
    order by c.ended_at desc), '[]'::jsonb)
    from public.session_changes c join public.rinks r on r.id = c.rink_id
    where c.status = 'wrong' and c.ended_at > now() - interval '30 days');
end;
$$;

-- ---------- the level road, badges and the inbox learn about Fresh Ice and schedule changes ----------
-- Copied from 0010 with only the marked lines added, so everything else stays as tests already check it.

create or replace function public.progress_state(p_uid uuid, p_items public.xp_item[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  cap constant integer := 300;
  start_day date;
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  w record;
  d record;
  goal_now integer;
  ring_days date[] := '{}';
  closers text[] := '{}';
  streak integer := 0;
  best integer := 0;
  marks jsonb := '{}'::jsonb;
  freezes integer := 2;
  met_run integer := 0;
  total integer := 0;
  today_xp integer := 0;
  lvl integer := 1;
  rest integer;
  cost integer;
  weeks jsonb := '{}'::jsonb;
  days jsonb := '[]'::jsonb;
  counts jsonb := '{}'::jsonb;
  fresh date[];
begin
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = p_uid;
  if start_day is null then
    return null;
  end if;
  -- Fresh Ice days (0017): that day's practice counts twice, up to 600.
  fresh := array(select f.day from public.fresh_ice_days f where f.user_id = p_uid);

  for w in
    with wk as (select w0::date as wk,
                       coalesce((select g.goal from public.weekly_goals g where g.user_id = p_uid and g.from_week <= w0::date order by g.from_week desc limit 1), 3) as goal
                from generate_series(date_trunc('week', start_day)::date, this_week, interval '7 days') w0),
         ice_days as (select distinct i.day from unnest(p_items) i where i.kind = 'session' and i.eligible),
         office as (
           select o.day, bool_and(o.kind = 'rest') as rest_only
           from public.office_logs o where o.user_id = p_uid and o.day >= start_day group by o.day
         ),
         office_units as (
           -- One a day. A rest day on a day with an ice session adds nothing. Rest days count only up to one less than the
           -- week's goal, and at most two, so the ring never closes on rest alone (the review of 2026-11-30).
           select x.day, 'office:' || to_char(x.day, 'YYYY-MM-DD') as ref from (
             select o.*, row_number() over (partition by date_trunc('week', o.day), o.rest_only order by o.day) as rn
             from office o where not (o.rest_only and o.day in (select k.day from ice_days k))) x
           join wk on wk.wk = date_trunc('week', x.day)::date
           where not x.rest_only or x.rn <= least(2, wk.goal - 1)
         ),
         units as (
           select i.day, 'session:' || i.ref as ref, (i.parts ->> 'minutes')::integer as minutes, 1 as ice from unnest(p_items) i where i.kind = 'session' and i.eligible
           union all select u.day, u.ref, 0, 0 from office_units u
         ),
         c as (select date_trunc('week', u.day)::date as wk, array_agg(u.day order by u.day, u.ref) as days, array_agg(u.ref order by u.day, u.ref) as refs,
                      sum(u.minutes) as minutes, sum(u.ice) as ice
               from units u group by 1)
    select wk.wk, coalesce(cardinality(c.days), 0) as n, coalesce(c.ice, 0) as ice, coalesce(c.minutes, 0) as minutes, c.days, c.refs, wk.goal
    from wk left join c on c.wk = wk.wk order by wk.wk
  loop
    if w.n >= w.goal then
      streak := streak + 1;
      met_run := met_run + 1;
      ring_days := ring_days || w.days[w.goal];
      closers := closers || w.refs[w.goal];
      if met_run % 4 = 0 and freezes < 2 then freezes := freezes + 1; end if;
      if streak > best then
        best := streak;
        if best in (2, 4, 8) and not marks ? best::text then marks := marks || jsonb_build_object(best::text, w.days[w.goal]); end if;
      end if;
    elsif w.wk < this_week then
      if streak > 0 and freezes > 0 then
        freezes := freezes - 1;
      else
        streak := 0;
      end if;
      met_run := 0;
    end if;
    if w.wk = this_week then goal_now := w.goal; end if;
    counts := counts || jsonb_build_object(w.wk::text, jsonb_build_array(w.n, w.goal));
    if w.wk >= this_week - 7 then
      weeks := weeks || jsonb_build_object(case when w.wk = this_week then 'week' else 'last_week' end,
        jsonb_build_object('start', w.wk, 'sessions', w.ice, 'off_ice', w.n - w.ice, 'minutes', w.minutes, 'goal', w.goal, 'met', w.n >= w.goal, 'xp', 0));
    end if;
  end loop;

  for d in
    select x.day, (case when x.day = any(fresh) then least(2 * cap, 2 * sum(x.xp)) else least(cap, sum(x.xp)) end)::integer as xp
    from (select i.day, i.xp from unnest(p_items) i where i.eligible
          union all select r, 30 from unnest(ring_days) r) x
    group by x.day order by x.day
  loop
    total := total + d.xp;
    days := days || jsonb_build_array(jsonb_build_object('day', d.day, 'xp', d.xp));
    if d.day = today then today_xp := d.xp; end if;
    if weeks ? 'week' and d.day >= this_week then
      weeks := jsonb_set(weeks, '{week,xp}', to_jsonb((weeks #>> '{week,xp}')::integer + d.xp));
    elsif weeks ? 'last_week' and d.day >= this_week - 7 and d.day < this_week then
      weeks := jsonb_set(weeks, '{last_week,xp}', to_jsonb((weeks #>> '{last_week,xp}')::integer + d.xp));
    end if;
  end loop;

  rest := total;
  loop
    cost := 100 + 50 * (lvl - 1);
    exit when rest < cost;
    rest := rest - cost;
    lvl := lvl + 1;
  end loop;

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1), 'today', today_xp, 'cap', case when today = any(fresh) then 2 * cap else cap end, 'fresh_today', today = any(fresh),
    'goal', coalesce(goal_now, 3), 'streak', streak, 'best', best, 'marks', marks, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week',
    'ring_days', to_jsonb(ring_days), 'closers', to_jsonb(closers), 'days', days, 'counts', counts);
end;
$$;

create or replace function public.badges_for(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with start as (select (p.created_at at time zone 'America/Los_Angeles')::date as d from public.profiles p where p.id = p_uid),
  ev(metric, day, amount) as (
    select 'sessions', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'minutes', i.day, (i.parts ->> 'minutes')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'long90', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and (i.parts ->> 'minutes')::integer >= 90
    union all select 'landed', i.day, (i.parts ->> 'landed')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, (i.parts ->> 'firsts')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible and (i.parts ->> 'first_landed')::boolean
    union all select 'solids', i.day, (i.parts ->> 'solids')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'pbs', i.day, (i.parts ->> 'pbs')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'jumplab', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible
    union all select 'stamps', i.day, 1 from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'reports', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce((i.parts ->> 'reported')::boolean, false)
    union all select 'challenges', i.day, 1 from unnest(p_items) i where i.kind = 'challenge'
    union all select 'office', o.day, 1 from public.office_logs o, start where o.user_id = p_uid and o.kind <> 'rest' and o.day >= start.d
    union all select 'keeper', (c.live_at at time zone 'America/Los_Angeles')::date, 1 from public.session_changes c
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong'
    union all select 'streak' || m.key, m.value::date, 1 from jsonb_each_text(coalesce(p_state -> 'marks', '{}'::jsonb)) m
  ),
  daily as (select e.metric, e.day, sum(e.amount) as amount from ev e where e.amount > 0 group by e.metric, e.day),
  cum as (select d.metric, d.day, sum(d.amount) over (partition by d.metric order by d.day rows unbounded preceding) as total from daily d),
  defs(n, id, grp, name, text, metric, goal) as (values
    (1, 'first-session', 'On the ice', 'First session', 'Save your first session.', 'sessions', 1),
    (2, 'sessions-5', 'On the ice', 'Getting regular', 'Save 5 sessions.', 'sessions', 5),
    (3, 'sessions-10', 'On the ice', 'Ten sessions', 'Save 10 sessions.', 'sessions', 10),
    (4, 'sessions-25', 'On the ice', 'Twenty-five sessions', 'Save 25 sessions.', 'sessions', 25),
    (5, 'hour-1', 'On the ice', 'First hour', 'Spend an hour on the ice, all sessions together.', 'minutes', 60),
    (6, 'hours-10', 'On the ice', 'Ten hours', 'Spend 10 hours on the ice.', 'minutes', 600),
    (7, 'marathon', 'On the ice', 'Marathon', 'Spend 26.2 hours on the ice, a marathon''s worth.', 'minutes', 1572),
    (8, 'long-90', 'On the ice', 'Long haul', 'Spend 90 minutes on the ice in one session.', 'long90', 1),
    (9, 'first-landed', 'Jumps and skills', 'First landed', 'Land a jump for the first time.', 'firsts', 1),
    (10, 'landed-10', 'Jumps and skills', 'Ten landed', 'Land 10 jumps.', 'landed', 10),
    (11, 'landed-100', 'Jumps and skills', 'Hundred landed', 'Land 100 jumps.', 'landed', 100),
    (12, 'solid-1', 'Jumps and skills', 'Now Solid', 'Rate a skill Solid (4 stars) for the first time.', 'solids', 1),
    (13, 'solid-5', 'Jumps and skills', 'Five Solid', 'Get 5 different skills to Solid.', 'solids', 5),
    (14, 'pb-10', 'Jumps and skills', 'Climber', 'Beat your best rating 10 times.', 'pbs', 10),
    (15, 'lab-1', 'Jumps and skills', 'In the lab', 'Save a jump in Jump Lab.', 'jumplab', 1),
    (16, 'lab-10', 'Jumps and skills', 'Lab regular', 'Save 10 jumps in Jump Lab.', 'jumplab', 10),
    (17, 'stamp-1', 'Rinks and habits', 'First stamp', 'Check in at a rink.', 'stamps', 1),
    (18, 'rinks-5', 'Rinks and habits', 'Rink hopper', 'Skate at 5 different rinks.', 'stamps', 5),
    (19, 'report-5', 'Rinks and habits', 'Helping hand', 'Report on 5 sessions for other skaters.', 'reports', 5),
    (20, 'office-1', 'Rinks and habits', 'Off-ice', 'Log off-ice work.', 'office', 1),
    (21, 'office-10', 'Rinks and habits', 'Off-ice regular', 'Log off-ice work 10 times.', 'office', 10),
    (22, 'streak-2', 'Rinks and habits', 'Two weeks running', 'Close your goal ring 2 weeks in a row.', 'streak2', 1),
    (23, 'streak-4', 'Rinks and habits', 'A month of habit', 'Close your goal ring 4 weeks in a row.', 'streak4', 1),
    (24, 'challenge-5', 'Rinks and habits', 'Challenge accepted', 'Finish 5 weekly challenges.', 'challenges', 5),
    (25, 'keeper-1', 'Rinks and habits', 'Rink Keeper', 'A schedule change of yours went live.', 'keeper', 1),
    (26, 'keeper-10', 'Rinks and habits', 'Rink Keeper 10', '10 schedule changes of yours went live.', 'keeper', 10),
    (27, 'keeper-50', 'Rinks and habits', 'Rink Keeper 50', '50 schedule changes of yours went live.', 'keeper', 50))
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'group', f.grp, 'name', f.name, 'text', f.text, 'goal', f.goal,
      'progress', least(f.goal, coalesce((select max(c.total) from cum c where c.metric = f.metric), 0)),
      'earned', (select min(c.day) from cum c where c.metric = f.metric and c.total >= f.goal)) order by f.n), '[]'::jsonb)
  from defs f;
$$;

create or replace function public.inbox_items(p_uid uuid)
returns table (key text, kind text, title text, detail text, day date)
language plpgsql
stable
set search_path = ''
as $$
declare
  items public.xp_item[] := public.all_items(p_uid);
  st jsonb := public.progress_state(p_uid, items);
begin
  if st is null then
    return;
  end if;
  return query
  with lv as (
    -- The day each level was reached, from each day's XP.
    select (d ->> 'day')::date as day, sum((d ->> 'xp')::integer) over (order by (d ->> 'day')::date) as total
    from jsonb_array_elements(st -> 'days') d
  ),
  levels as (
    -- XP to reach level n: 100 (n - 1) + 25 (n - 1)(n - 2), the sum of the approved level costs.
    select g.n as level, min(lv.day) as day
    from generate_series(2, 200) g(n) join lv on lv.total >= 100 * (g.n - 1) + 25 * (g.n - 1) * (g.n - 2)
    group by g.n
  ),
  stamps as (
    select t.rink_id, k.name, t.first_visit, row_number() over (order by t.first_visit, t.rink_id) as nth
    from public.rink_stamps t join public.rinks k on k.id = t.rink_id where t.user_id = p_uid
  ),
  everything as (
    select 'stamp:' || s.rink_id as key, 'stamp' as kind, 'New stamp: ' || s.name as title,
           'Your ' || s.nth || (case when s.nth % 100 between 11 and 13 then 'th' when s.nth % 10 = 1 then 'st' when s.nth % 10 = 2 then 'nd' when s.nth % 10 = 3 then 'rd' else 'th' end) || ' rink' as detail,
           s.first_visit as day
    from stamps s
    union all select 'level:' || l.level, 'level', 'Level ' || l.level, 'See what it unlocks on the level road', l.day from levels l
    union all select 'badge:' || (b ->> 'id'), 'badge', 'Badge: ' || (b ->> 'name'), b ->> 'text', (b ->> 'earned')::date
      from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null
    union all select 'ring:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD'), 'ring', 'Goal ring closed', 'Week of ' || to_char(date_trunc('week', r.v::date), 'FMMonth FMDD'), r.v::date
      from jsonb_array_elements_text(st -> 'ring_days') as r(v)
    union all select 'challenge:' || i.ref, 'challenge', 'Challenge done: ' || (i.parts ->> 'title'), '25 XP', i.day
      from unnest(items) i where i.kind = 'challenge'
    -- A session you picked changed (0017): what, and where the change came from, never who.
    union all select 'ice:' || a.what || ':' || c.id, 'ice',
      case when a.what = 'undone' then 'Back as it was: ' || public.kind_words(c.kind)
           when c.action = 'cancel' then 'Cancelled: ' || public.kind_words(c.kind)
           when c.action = 'move' then 'Your ' || public.kind_words(c.kind) || ' changed'
           else 'New: ' || public.kind_words(c.kind) end,
      k.name || ' · ' || case when a.what = 'undone' or c.action = 'cancel' then public.when_words(c.day, c.start_time, c.end_time)
                              else 'now ' || public.when_words(c.day, c.start_time, c.end_time)
                                   || coalesce(' (was ' || public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time) || ')', '') end
        || ' · ' || case when a.what = 'undone' then 'A change was undone'
                         when c.how = 'skaters' then 'Confirmed by 2 skaters'
                         when c.how = 'coach' then 'Confirmed by a coach'
                         else 'Changed by a coach' end,
      (a.at at time zone 'America/Los_Angeles')::date
      from public.schedule_alerts a join public.session_changes c on c.id = a.change_id join public.rinks k on k.id = c.rink_id
      where a.user_id = p_uid
    -- Your own change went live: how many it reached, and the token.
    union all select 'kept:' || c.id, 'kept', 'Your change went live',
      k.name || ' · It reached ' || c.reach || case when c.reach = 1 then ' skater' else ' skaters' end
        || case when exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then '. You earned a Fresh Ice token.' else '.' end,
      (c.live_at at time zone 'America/Los_Angeles')::date
      from public.session_changes c join public.rinks k on k.id = c.rink_id
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong'
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.la_today(), public.is_trusted(uuid), public.may_change(uuid, text), public.shared_on(),
  public.session_json(public.shared_sessions), public.when_words(date, time, time), public.kind_words(text),
  public.apply_change(bigint, uuid, text), public.revert_change(bigint, text) from public, anon, authenticated;
revoke execute on function public.shared_week(date, date) from public;
grant execute on function public.shared_week(date, date) to anon, authenticated;
revoke execute on function public.my_ice(date, date), public.suggest_change(text, text, uuid, text, date, text, text, integer, text),
  public.confirm_change(bigint), public.report_change(bigint), public.undo_change(bigint), public.pick_shared(uuid, boolean),
  public.set_count_me(boolean), public.my_fresh_ice(), public.use_fresh_ice(date), public.review_schedule() from public, anon;
grant execute on function public.my_ice(date, date), public.suggest_change(text, text, uuid, text, date, text, text, integer, text),
  public.confirm_change(bigint), public.report_change(bigint), public.undo_change(bigint), public.pick_shared(uuid, boolean),
  public.set_count_me(boolean), public.my_fresh_ice(), public.use_fresh_ice(date), public.review_schedule() to authenticated;
