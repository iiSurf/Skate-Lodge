-- Club life: a calendar with reminders, fundraisers, volunteer hours and team orders (the owner, 2026-12-23; design/club-life.jpg approved
-- the same day). The plan and "What could a stranger do with this?" are in TEAM.md. Run after 0059. Safe while the old pages are live.
-- Everything goes through the functions here: each asks who is in the club, and what they may do in it, every time.
-- To switch it all off: update public.kill_switches set enabled = false where name = 'club_life';

insert into public.kill_switches (name, enabled) values ('club_life', true) on conflict (name) do nothing;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode', 'clipstart', 'life', 'fundraiser', 'date', 'order', 'orderpic', 'hours', 'approve'));

-- ---------- tables ----------

-- What someone may do, ticked by the president. A title is only words.
alter table public.club_members add column board boolean not null default false, add column purchaser boolean not null default false,
  add column on_team boolean not null default false;

create table public.club_dates (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  kind text not null check (kind in ('fundraiser', 'bonding', 'registration', 'collegiate', 'practice', 'competition', 'other')),
  title text not null check (char_length(title) between 1 and 60),
  day date not null,
  last_day date check (last_day > day and last_day <= day + 31),
  at time,
  place text check (char_length(place) between 1 and 80),
  details text check (char_length(details) between 1 and 500)
);
create index club_dates_club on public.club_dates (club_id, day);

create table public.club_fundraisers (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  place text not null check (char_length(place) between 1 and 80),
  details text check (char_length(details) between 1 and 300),
  day date not null,
  starts time not null,
  ends time not null,
  each integer not null check (each between 15 and 480),
  people integer not null check (people between 1 and 50),
  made_by uuid references auth.users on delete set null,
  made_at timestamptz not null default now(),
  check (ends > starts and mod((extract(epoch from (ends - starts)) / 60)::integer, each) = 0 and extract(epoch from (ends - starts)) / 60 / each <= 48)
);
create index club_fundraisers_club on public.club_fundraisers (club_id, day);

-- A time someone took. shown is the name they typed, or null to show their username (always so under 18).
create table public.fundraiser_places (
  fundraiser_id bigint not null references public.club_fundraisers on delete cascade,
  slot integer not null check (slot >= 0),
  user_id uuid not null references auth.users on delete cascade,
  shown text check (char_length(shown) between 1 and 30),
  at timestamptz not null default now(),
  primary key (fundraiser_id, slot, user_id)
);
create index fundraiser_places_user on public.fundraiser_places (user_id);

-- The card on a channel's message about a fundraiser.
create table public.message_cards (
  message_id uuid primary key references public.messages on delete cascade,
  fundraiser_id bigint not null references public.club_fundraisers on delete cascade
);
create index message_cards_fundraiser on public.message_cards (fundraiser_id);

create table public.club_quarters (
  club_id bigint not null references public.clubs on delete cascade,
  year integer not null, -- the one the school year starts in
  term text not null check (term in ('autumn', 'winter', 'spring')),
  starts date not null,
  ends date not null,
  needed integer not null check (needed between 0 and 30000), -- minutes
  primary key (club_id, year, term),
  check (ends > starts and ends <= starts + 200)
);

-- Whole minutes. From a time at a fundraiser (once the board says who came), or sent in by the skater.
create table public.club_hours (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  fundraiser_id bigint references public.club_fundraisers on delete set null,
  slot integer,
  what text not null check (char_length(what) between 1 and 60),
  day date not null,
  asked integer not null check (asked between 1 and 1440),
  minutes integer not null default 0 check (minutes between 0 and 1440),
  state text not null default 'waiting' check (state in ('waiting', 'yes', 'no')),
  decided_by uuid references auth.users on delete set null,
  decided_at timestamptz,
  note text check (char_length(note) between 1 and 120),
  made_at timestamptz not null default now(),
  check ((state = 'yes') = (minutes > 0)),
  check (decided_by is distinct from user_id),
  unique (fundraiser_id, slot, user_id)
);
create index club_hours_who on public.club_hours (club_id, user_id, day);
create index club_hours_waiting on public.club_hours (club_id) where state = 'waiting';

create table public.club_orders (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  closes_at timestamptz not null,
  opened_at timestamptz,
  pay text check (char_length(pay) between 1 and 600),
  pay_by uuid references auth.users on delete set null,
  pay_at timestamptz,
  made_by uuid references auth.users on delete set null,
  made_at timestamptz not null default now()
);
create index club_orders_club on public.club_orders (club_id, closes_at);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.club_orders on delete cascade,
  side text not null check (side in ('women', 'men')),
  name text not null check (char_length(name) between 1 and 50),
  cents integer not null check (cents between 0 and 200000),
  sizes text[] not null check (cardinality(sizes) between 1 and 12),
  photo_at timestamptz
);
create index order_items_order on public.order_items (order_id);

-- Locked like a message's photo (server/messages.js), so only a picture our server made itself is ever shown.
create table public.order_pictures (
  item_id bigint primary key references public.order_items on delete cascade,
  size integer not null,
  by_user uuid references auth.users on delete set null,
  body text not null check (body ~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' and char_length(body) between 200 and 260000)
);

create table public.orders_sent (
  order_id bigint not null references public.club_orders on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (order_id, user_id)
);
create index orders_sent_user on public.orders_sent (user_id);
create table public.order_choices (
  order_id bigint not null,
  user_id uuid not null,
  item_id bigint not null references public.order_items on delete cascade,
  size text not null check (char_length(size) between 1 and 8),
  primary key (item_id, user_id),
  foreign key (order_id, user_id) references public.orders_sent on delete cascade
);
create index order_choices_who on public.order_choices (order_id, user_id);

-- Only its own skater ever sees a reminder. ref is a club_dates, club_fundraisers or club_orders id, as what says.
create table public.club_reminders (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  what text not null check (what in ('date', 'fundraiser', 'order')),
  ref bigint not null,
  lead text not null check (lead in ('week', 'day', 'morning', 'own')),
  due_at timestamptz not null,
  sent_at timestamptz,
  unique (user_id, what, ref, lead)
);
create index club_reminders_due on public.club_reminders (due_at) where sent_at is null;
-- Counted apart from messages, so a busy channel never uses up a skater's reminders.
alter table public.push_sends add column reminders integer not null default 0 check (reminders between 0 and 1000);
create index club_reminders_thing on public.club_reminders (what, ref);

-- One member's own link to a club's calendar, for the calendar on their phone (api/club-dates.js). Kept as it is: it opens only
-- what this same database holds, and the page has to be able to show it again.
create table public.club_feeds (
  user_id uuid not null references auth.users on delete cascade,
  club_id bigint not null references public.clubs on delete cascade,
  key text not null unique check (key ~ '^[A-Za-z0-9_-]{43}$'),
  made_at timestamptz not null default now(),
  primary key (user_id, club_id)
);
create index club_feeds_club on public.club_feeds (club_id);

do $$
declare t text;
begin
  foreach t in array array['club_feeds', 'club_dates', 'club_fundraisers', 'fundraiser_places', 'message_cards', 'club_quarters', 'club_hours', 'club_orders', 'order_items', 'order_pictures', 'orders_sent', 'order_choices', 'club_reminders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- helpers, for the functions below only ----------

create function public.club_life_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'club_life'), false);
$$;

-- The caller's place in the club, or no row: not a member, a club that isn't running, or all of this switched off.
create function public.my_jobs(p_club bigint)
returns table (role text, board boolean, purchaser boolean, on_team boolean)
language sql stable security definer set search_path = '' as $$
  select m.role, m.board or m.role = 'admin', m.purchaser or m.role = 'admin', m.on_team
  from public.club_members m join public.clubs c on c.id = m.club_id
  where m.club_id = p_club and m.user_id = auth.uid() and c.status = 'approved' and public.club_life_on();
$$;
create function public.in_club_life(p_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.my_jobs(p_club)); $$;
create function public.is_board(p_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$ select coalesce((select j.board from public.my_jobs(p_club) j), false); $$;
create function public.is_purchaser(p_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$ select coalesce((select j.purchaser from public.my_jobs(p_club) j), false); $$;

create function public.la_at(p_day date, p_time time)
returns timestamptz language sql stable set search_path = '' as $$ select (p_day + p_time) at time zone 'America/Los_Angeles'; $$;
create function public.day_words(p_day date)
returns text language sql stable set search_path = '' as $$ select to_char(p_day, 'FMDay, FMMonth FMDD'); $$;
create function public.minute_words(p integer)
returns text language sql immutable set search_path = '' as $$ select p / 60 || 'h ' || lpad((p % 60)::text, 2, '0') || 'm'; $$;
-- The school year a day is in, by the year it starts: July to June.
create function public.school_year(p_day date)
returns integer language sql immutable set search_path = '' as $$ select extract(year from p_day)::integer - case when extract(month from p_day) < 7 then 1 else 0 end; $$;

-- Several lines, each through the same check as one line, and all of it together, so a word split over two lines doesn't slip by.
create function public.clean_words(p_text text, p_max integer)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  t text := trim(e' \n\t' from regexp_replace(replace(left(coalesce(p_text, ''), p_max * 2), e'\r', ''), '\n{3,}', e'\n\n', 'g'));
  l text;
  out text[] := '{}';
begin
  if char_length(t) not between 1 and p_max or public.clean_line(replace(t, e'\n', ' '), p_max) is null then
    return null;
  end if;
  foreach l in array string_to_array(t, e'\n') loop
    if trim(l) = '' then
      out := out || ''::text;
    elsif public.clean_line(l, p_max) is null then
      return null;
    else
      out := out || public.clean_line(l, p_max);
    end if;
  end loop;
  return array_to_string(out, e'\n');
end;
$$;

-- What a reminder is about. No row: it's gone, or the order isn't open to the club yet.
create function public.club_thing(p_what text, p_ref bigint)
returns table (club_id bigint, title text, day date, at time)
language sql stable security definer set search_path = '' as $$
  select d.club_id, d.title, d.day, d.at from public.club_dates d where p_what = 'date' and d.id = p_ref
  union all select f.club_id, f.name, f.day, f.starts from public.club_fundraisers f where p_what = 'fundraiser' and f.id = p_ref
  union all select o.club_id, o.name, (o.closes_at at time zone 'America/Los_Angeles')::date, (o.closes_at at time zone 'America/Los_Angeles')::time from public.club_orders o where p_what = 'order' and o.id = p_ref and o.opened_at is not null;
$$;
-- Hours, and jobs and paying, keep places of their own in a club's history, so a rush of one can't push the others out.
create function public.history_kind(p_action text)
returns text language sql immutable set search_path = '' as $$
  select case when p_action like 'decided hours for %' then 'hours'
    when p_action like 'changed how to pay for %' or p_action like 'put % on the executive board' or p_action like 'took % off the executive board' or p_action like 'made % a team purchaser' or p_action like 'stopped % being a team purchaser' then 'trust'
    else 'all' end;
$$;
create or replace function public.club_log(p_club bigint, p_action text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.club_history (club_id, actor, action) values (p_club, public.name_of(auth.uid()), left(p_action, 200));
  delete from public.club_history h where h.club_id = p_club and h.id in
    (select x.id from (select k.id, row_number() over (partition by public.history_kind(k.action) order by k.at desc, k.id desc) as nth from public.club_history k where k.club_id = p_club) x where x.nth > 500);
$$;

create function public.lead_at(p_lead text, p_day date, p_at time)
returns timestamptz language sql stable set search_path = '' as $$
  -- That morning is 7:00, or an hour before something earlier than that.
  select case when p_lead = 'morning' and p_at < time '08:00' then public.la_at(p_day, p_at) - interval '1 hour'
    else public.la_at(p_day - case p_lead when 'week' then 7 when 'day' then 1 else 0 end, time '07:00') end where p_lead <> 'own';
$$;
-- A day or time moved: its reminders move with it. One that is still to come rings again; one that rang already and is still past
-- doesn't. p_shift false (an order that had closed, open again) leaves a skater's own time where it was. A time of their own that
-- would come after the thing itself becomes the day before.
create function public.move_reminders(p_what text, p_ref bigint, p_was date, p_was_at time, p_shift boolean default true)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  t record;
begin
  select * into t from public.club_thing(p_what, p_ref);
  if not found or (t.day, t.at) is not distinct from (p_was, p_was_at) then
    return;
  end if;
  update public.club_reminders r set due_at = x.due, sent_at = case when x.due > now() then null else r.sent_at end
    from (select z.id, case when z.lead = 'own' and z.due >= public.la_at(t.day, coalesce(t.at, time '23:59')) then public.lead_at('day', t.day, t.at) else z.due end as due
      from (select q.id, q.lead, coalesce(public.lead_at(q.lead, t.day, t.at), case when p_shift then ((q.due_at at time zone 'America/Los_Angeles') + make_interval(days => t.day - p_was) + coalesce(t.at - p_was_at, interval '0')) at time zone 'America/Los_Angeles' else q.due_at end) as due
        from public.club_reminders q where q.what = p_what and q.ref = p_ref) z) x
    where r.id = x.id;
end;
$$;
create function public.my_reminders_on(p_what text, p_ref bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(r.lead, r.due_at), '{}'::jsonb) from public.club_reminders r where r.user_id = auth.uid() and r.what = p_what and r.ref = p_ref;
$$;

-- Everything on the club's calendar: the president's dates, fundraisers, and the day each order closes.
create function public.club_days(p_club bigint, p_from date, p_to date)
returns table (what text, ref bigint, kind text, title text, day date, last_day date, at time, until time, place text)
language sql stable security definer set search_path = '' as $$
  select 'date', d.id, d.kind, d.title, d.day, d.last_day, d.at, null::time, d.place from public.club_dates d
    where d.club_id = p_club and d.day <= p_to and coalesce(d.last_day, d.day) >= p_from
  union all select 'fundraiser', f.id, 'fundraiser', f.name, f.day, null, f.starts, f.ends, f.place from public.club_fundraisers f
    where f.club_id = p_club and f.day between p_from and p_to
  union all select 'order', o.id, 'registration', o.name || ' close', (o.closes_at at time zone 'America/Los_Angeles')::date, null, (o.closes_at at time zone 'America/Los_Angeles')::time, null, null
    from public.club_orders o where o.club_id = p_club and o.opened_at is not null and (o.closes_at at time zone 'America/Los_Angeles')::date between p_from and p_to;
$$;

create function public.slot_from(f public.club_fundraisers, p_slot integer)
returns timestamptz language sql stable set search_path = '' as $$ select public.la_at(f.day, f.starts) + make_interval(mins => f.each * p_slot); $$;
create function public.slots_in(f public.club_fundraisers)
returns integer language sql immutable set search_path = '' as $$ select (extract(epoch from (f.ends - f.starts)) / 60)::integer / f.each; $$;
-- Places still to take: only in times that haven't started.
create function public.places_open(f public.club_fundraisers)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(greatest(0, f.people - (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s))), 0)::integer
  from generate_series(0, public.slots_in(f) - 1) s where public.slot_from(f, s) > now();
$$;
create function public.message_card(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'club', f.club_id, 'name', f.name, 'place', f.place, 'day', f.day, 'from', f.starts, 'until', f.ends,
    'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', public.la_at(f.day, f.ends) <= now())
  from public.message_cards k join public.club_fundraisers f on f.id = k.fundraiser_id where k.message_id = p_id and public.club_life_on();
$$;
-- The open pages of its channels read again when a place is taken or given back.
create function public.stamp_cards(p_fundraiser bigint)
returns void language sql volatile security definer set search_path = '' as $$
  update public.chats c set stamp = c.stamp + 1 where c.id in (select x.id from public.chats x
    where x.id in (select m.chat_id from public.message_cards k join public.messages m on m.id = k.message_id where k.fundraiser_id = p_fundraiser) order by x.id for no key update);
$$;

-- Minutes approved, and minutes waiting: sent in, or a taken time that has ended and nobody has looked at yet.
create function public.minutes_of(p_club bigint, p_uid uuid, p_from date, p_to date)
returns table (served integer, waiting integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(h.minutes) filter (where h.state = 'yes'), 0)::integer,
    (coalesce(sum(h.asked) filter (where h.state = 'waiting'), 0) + (select coalesce(sum(f.each), 0) from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id
      where p.user_id = p_uid and f.club_id = p_club and f.day between p_from and p_to and public.slot_from(f, p.slot + 1) <= now()
        and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = p_uid)))::integer
  from public.club_hours h where h.club_id = p_club and h.user_id = p_uid and h.day between p_from and p_to;
$$;
-- The quarter today is in, or the next one, or the last.
create function public.quarter_now(p_club bigint)
returns public.club_quarters language sql stable security definer set search_path = '' as $$
  select q from public.club_quarters q where q.club_id = p_club and q.year = public.school_year(public.la_today())
  order by case when public.la_today() between q.starts and q.ends then 0 when q.starts > public.la_today() then 1 else 2 end,
    case when q.starts > public.la_today() then q.starts - public.la_today() else public.la_today() - q.ends end limit 1;
$$;

-- ---------- who may do what: the president only ----------

create function public.set_jobs(p_club bigint, p_username text, p_board boolean, p_purchaser boolean, p_team boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  other uuid := public.account_of(p_username);
  was public.club_members;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) or other is null then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('title', 100) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select * into was from public.club_members m where m.club_id = p_club and m.user_id = other for no key update;
  -- A block either way stops giving a job, never taking one away: nobody keeps one by blocking the president.
  if not found or (other <> auth.uid() and public.is_blocked_between(auth.uid(), other) and ((coalesce(p_board, false) and not was.board) or (coalesce(p_purchaser, false) and not was.purchaser) or (coalesce(p_team, false) and not was.on_team))) then
    return jsonb_build_object('ok', false);
  end if;
  -- The president can do both jobs already; only the team is a choice for them.
  update public.club_members m set board = coalesce(p_board, false) and m.role <> 'admin', purchaser = coalesce(p_purchaser, false) and m.role <> 'admin', on_team = coalesce(p_team, false)
    where m.club_id = p_club and m.user_id = other;
  if was.role <> 'admin' and was.board <> coalesce(p_board, false) then
    perform public.club_log(p_club, case when p_board then 'put ' || public.name_of(other) || ' on the executive board' else 'took ' || public.name_of(other) || ' off the executive board' end);
  end if;
  if was.role <> 'admin' and was.purchaser <> coalesce(p_purchaser, false) then
    perform public.club_log(p_club, case when p_purchaser then 'made ' || public.name_of(other) || ' a team purchaser' else 'stopped ' || public.name_of(other) || ' being a team purchaser' end);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.set_team(p_club bigint, p_usernames text[])
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('title', 100) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Someone the president can't see on the page (paused, or a block) stays as they were.
  update public.club_members m set on_team = p.username = any (coalesce(p_usernames[1:1000], '{}')) from public.profiles p
    where m.club_id = p_club and p.id = m.user_id and p.closed_at is null and (m.user_id = auth.uid() or not public.is_blocked_between(auth.uid(), m.user_id));
  perform public.club_log(p_club, 'chose the competition team');
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.set_president(p_club bigint, p_uid uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.clubs c where c.id = p_club and c.status = 'approved' for no key update;
  if not found then
    return false;
  end if;
  perform 1 from public.club_members m where m.club_id = p_club and (m.user_id = p_uid or m.role = 'admin') order by m.user_id for update;
  if not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
      where m.club_id = p_club and m.user_id = p_uid and m.role <> 'admin') then
    return false;
  end if;
  update public.club_members m set role = case when exists (select 1 from public.coach_links l where l.club_id = p_club and l.coach = m.user_id) then 'coach' else 'skater' end, title = null, can_lock = false, board = false, purchaser = false
    where m.club_id = p_club and m.role = 'admin';
  update public.club_members m set role = 'admin', title = null, can_lock = false, board = false, purchaser = false where m.club_id = p_club and m.user_id = p_uid;
  perform public.tend_channel(q.id) from (select c.id from public.chats c where c.club_id = p_club and c.locked and c.ended_at is null order by c.id) q;
  return true;
end;
$$;

create or replace function public.club_roster(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := public.my_role(p_club);
begin
  perform public.ready_or_stop();
  if me is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'role', me,
    'name', (select c.name from public.clubs c where c.id = p_club),
    'checked', public.club_checked(p_club), 'grown', case when me = 'admin' then public.club_open_young(p_club) end,
    'page', case when me = 'admin' then (select c.page from public.clubs c where c.id = p_club) end,
    'general', (select x.id from public.chats x where x.club_id = p_club and x.main),
    'short', (select c.short_name from public.clubs c where c.id = p_club), 'logo', (select c.logo_at from public.clubs c where c.id = p_club),
    'members', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'role', m.role, 'title', m.title,
        'me', m.user_id = auth.uid(), 'my_coach', exists (select 1 from public.coach_links l where l.coach = m.user_id and l.student = auth.uid()))
        || case when me = 'admin' then jsonb_build_object('can_lock', m.can_lock) || case when public.club_life_on() then jsonb_build_object('board', m.board, 'purchaser', m.purchaser, 'on_team', m.on_team) else '{}'::jsonb end else '{}'::jsonb end
        order by m.role <> 'admin', m.title is null, (m.role = 'skater'), p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      -- The president always sees who holds a job, even across a block, so it can be taken away.
      where m.club_id = p_club and p.closed_at is null and (m.user_id = auth.uid() or (me = 'admin' and (m.board or m.purchaser)) or not public.is_blocked_between(auth.uid(), m.user_id))), '[]'::jsonb),
    'link', case when me = 'admin' then (select jsonb_build_object('code', l.code, 'until', l.expires_at, 'most', l.most, 'used', case when public.club_checked(p_club) then l.used end, 'ask', l.ask)
      from public.club_links l where l.club_id = p_club and l.expires_at > now()) end,
    'asks', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'at', a.at) order by a.at, p.username)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(auth.uid(), a.user_id)), '[]'::jsonb) end,
    'history', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc)
        from (select k.*, row_number() over (partition by public.history_kind(k.action) order by k.at desc) as nth from public.club_history k where k.club_id = p_club) h
        where h.nth <= case public.history_kind(h.action) when 'all' then 50 else 25 end), '[]'::jsonb) end);
end;
$$;

-- ---------- the Club page's four doors ----------

create function public.club_life(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j record;
  q public.club_quarters;
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  select * into j from public.my_jobs(p_club);
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  q := public.quarter_now(p_club);
  return jsonb_build_object('ok', true, 'president', j.role = 'admin', 'board', j.board, 'purchaser', j.purchaser, 'on_team', j.on_team, 'today', today,
    'coming', coalesce((select jsonb_agg(to_jsonb(x) order by x.day, x.at nulls first, x.title) from (select * from public.club_days(p_club, today, today + 180) d
        where d.what <> 'order' or exists (select 1 from public.club_orders o where o.id = d.ref and o.closes_at > now()) order by d.day, d.at nulls first, d.title limit 4) x), '[]'::jsonb),
    'open', (select coalesce(sum(public.places_open(f)), 0) from public.club_fundraisers f where f.club_id = p_club and f.day >= today),
    'fundraisers', (select count(*) from public.club_fundraisers f where f.club_id = p_club and f.day >= today),
    'hours', case when q.club_id is not null then (select jsonb_build_object('term', q.term, 'needed', q.needed, 'ends', q.ends, 'served', h.served, 'waiting', h.waiting) from public.minutes_of(p_club, me, q.starts, q.ends) h) end,
    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,
    'order', (select jsonb_build_object('name', o.name, 'closes', o.closes_at, 'sent', exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = me))
      from public.club_orders o where o.club_id = p_club and o.opened_at is not null and o.closes_at > now() order by o.closes_at limit 1));
end;
$$;

-- ---------- the calendar and its reminders ----------

create function public.club_calendar(p_club bigint, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) or p_from is null or p_to is null or p_to - p_from not between 0 and 62 then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_edit', public.my_role(p_club) = 'admin',
    'days', coalesce((select jsonb_agg(to_jsonb(d) order by d.day, d.at nulls first, d.title) from public.club_days(p_club, p_from, p_to) d), '[]'::jsonb));
end;
$$;

create function public.club_date(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d public.club_dates;
begin
  perform public.ready_or_stop();
  select * into d from public.club_dates x where x.id = p_id;
  if not found or not public.in_club_life(d.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'club', d.club_id, 'can_edit', public.my_role(d.club_id) = 'admin', 'remind', public.my_reminders_on('date', d.id)) || to_jsonb(d) - 'club_id';
end;
$$;

-- p_id null: a new one.
create function public.save_club_date(p_club bigint, p_id bigint, p_kind text, p_title text, p_day date, p_last date, p_at time, p_place text, p_details text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_title text := public.clean_line(p_title, 60);
  v_place text := nullif(trim(coalesce(p_place, '')), '');
  v_details text := nullif(trim(coalesce(p_details, '')), '');
  was public.club_dates;
  v_id bigint := p_id;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if p_kind is null or p_kind not in ('fundraiser', 'bonding', 'registration', 'collegiate', 'practice', 'competition', 'other') then
    return jsonb_build_object('ok', false, 'why', 'kind');
  end if;
  if v_title is null or (v_place is not null and public.clean_line(v_place, 80) is null) or (v_details is not null and public.clean_words(v_details, 500) is null) then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  if p_day is null or p_day not between public.la_today() - 400 and public.la_today() + 730 or (p_last is not null and (p_last < p_day or p_last > p_day + 31)) then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if not public.safety_try('date', 150) or (p_id is null and (select count(*) from public.club_dates d where d.club_id = p_club) >= 1000) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if p_id is null then
    insert into public.club_dates (club_id, kind, title, day, last_day, at, place, details)
      values (p_club, p_kind, v_title, p_day, nullif(p_last, p_day), p_at, public.clean_line(v_place, 80), public.clean_words(v_details, 500)) returning id into v_id;
  else
    select * into was from public.club_dates d where d.id = p_id and d.club_id = p_club for update;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    update public.club_dates d set kind = p_kind, title = v_title, day = p_day, last_day = nullif(p_last, p_day), at = p_at, place = public.clean_line(v_place, 80), details = public.clean_words(v_details, 500) where d.id = p_id;
    perform public.move_reminders('date', p_id, was.day, was.at);
  end if;
  perform public.club_log(p_club, case when p_id is null then 'added ' else 'changed ' end || v_title || ' on the calendar');
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create function public.remove_club_date(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  d record;
begin
  perform public.ready_or_stop();
  select x.club_id, x.title into d from public.club_dates x where x.id = p_id;
  perform 1 from public.clubs c where c.id = d.club_id for no key update;
  if d.club_id is null or public.my_role(d.club_id) is distinct from 'admin' or not public.in_club_life(d.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.club_dates x where x.id = p_id;
  delete from public.club_reminders r where r.what = 'date' and r.ref = p_id;
  perform public.club_log(d.club_id, 'took ' || d.title || ' off the calendar');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.set_reminder(p_what text, p_ref bigint, p_lead text, p_on boolean, p_at timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  t record;
  due timestamptz;
begin
  perform public.ready_or_stop();
  select * into t from public.club_thing(p_what, p_ref);
  if not found or not public.in_club_life(t.club_id) or p_lead is null or p_lead not in ('week', 'day', 'morning', 'own') then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('life', 400) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if not coalesce(p_on, false) then
    delete from public.club_reminders r where r.user_id = auth.uid() and r.what = p_what and r.ref = p_ref and r.lead = p_lead;
    return jsonb_build_object('ok', true, 'remind', public.my_reminders_on(p_what, p_ref));
  end if;
  due := coalesce(public.lead_at(p_lead, t.day, t.at), p_at);
  if due is null or due <= now() or due > now() + interval '800 days' then
    return jsonb_build_object('ok', false, 'why', 'past');
  end if;
  if (select count(*) from public.club_reminders r where r.user_id = auth.uid() and r.sent_at is null) >= 200 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  insert into public.club_reminders (user_id, what, ref, lead, due_at) values (auth.uid(), p_what, p_ref, p_lead, due)
    on conflict (user_id, what, ref, lead) do update set due_at = excluded.due_at, sent_at = null;
  return jsonb_build_object('ok', true, 'remind', public.my_reminders_on(p_what, p_ref));
end;
$$;

-- Claimed once each, by the server only. The alert says that something on the club's calendar is coming up, and nothing else.
create function public.push_due_reminders()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
  who uuid[];
  out jsonb;
begin
  -- Switched off, they wait.
  if not public.push_on() or not public.club_life_on() then
    return '[]'::jsonb;
  end if;
  with due as (
    -- One in a paused club, or about an order that has closed, waits where it is, and never uses up the 300.
    select r.id from public.club_reminders r where r.sent_at is null and r.due_at <= now()
        and exists (select 1 from public.club_thing(r.what, r.ref) t join public.club_members m on m.club_id = t.club_id and m.user_id = r.user_id join public.clubs c on c.id = t.club_id and c.status = 'approved')
        and (r.what <> 'order' or exists (select 1 from public.club_orders o where o.id = r.ref and o.closes_at > now()))
      order by r.due_at limit 300 for update skip locked
  ), marked as (
    update public.club_reminders r set sent_at = now() from due where r.id = due.id returning r.user_id, r.what, r.ref, r.lead, r.due_at
  )
  select coalesce(array_agg(distinct k.user_id), '{}') into who from marked k cross join lateral public.club_thing(k.what, k.ref) t
    where t.day >= today or (k.lead = 'own' and k.due_at > now() - interval '1 day');
  if cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  with counted as (
    insert into public.push_sends as s (user_id, day, reminders) select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set reminders = least(s.reminders + 1, 1000)
    returning s.user_id, s.reminders
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb) into out
  from counted c join public.push_phones p on p.user_id = c.user_id join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.reminders <= 20;
  return out;
end;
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
    select t.rink_id, k.name, t.first_visit, row_number() over (order by t.first_visit, t.rink_id) as nth,
      count(*) over (partition by t.first_visit) as same_day
    from public.rink_stamps t join public.rinks k on k.id = t.rink_id where t.user_id = p_uid
  ),
  everything as (
    select 'stamp:' || s.rink_id as key, 'stamp' as kind, 'New stamp: ' || s.name as title,
           -- Two new rinks on one day have no order kept, so neither gets a number (bug hunt GAME-7).
           case when s.same_day > 1 then 'A new rink on your passport'
                else 'Your ' || s.nth || (case when s.nth % 100 between 11 and 13 then 'th' when s.nth % 10 = 1 then 'st' when s.nth % 10 = 2 then 'nd' when s.nth % 10 = 3 then 'rd' else 'th' end) || ' rink' end as detail,
           s.first_visit as day
    from stamps s
    union all select 'level:' || l.level, 'level', 'Level ' || l.level,
      case when l.level <= (select max(r.level) from public.level_rewards r) then 'See what it unlocks on the level road' else 'More rewards are coming' end, l.day from levels l
    union all select 'badge:' || (b ->> 'id'), 'badge', 'Badge: ' || (b ->> 'name'), b ->> 'text', (b ->> 'earned')::date
      from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null
    union all select 'ring:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD'), 'ring', 'Goal ring closed', 'Week of ' || to_char(date_trunc('week', r.v::date), 'FMMonth FMDD'), r.v::date
      from jsonb_array_elements_text(st -> 'ring_days') as r(v)
    union all select 'challenge:' || i.ref, 'challenge', 'Challenge done: ' || (i.parts ->> 'title'), '25 XP', i.day
      from unnest(items) i where i.kind = 'challenge'
    -- A session you picked changed (0017): what, and where the change came from, never who.
    union all select 'ice:' || a.what || ':' || c.id, 'ice',
      case when a.what = 'undone' and c.action = 'add' then 'Removed: ' || public.kind_words(c.kind)
           when a.what = 'undone' then 'Back as it was: ' || public.kind_words(c.kind)
           when c.action = 'cancel' then 'Cancelled: ' || public.kind_words(c.kind)
           when c.action = 'move' then 'Your ' || public.kind_words(c.kind) || ' changed'
           else 'New: ' || public.kind_words(c.kind) end,
      k.name || ' · ' || case when a.what = 'undone' and c.before is not null
                                then public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time)
                              when a.what = 'undone' or c.action = 'cancel' then public.when_words(c.day, c.start_time, c.end_time)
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
      k.name || ' · ' || concat_ws(' ',
        case when c.reach >= 3 then 'It reached ' || c.reach || ' skaters who count themselves.' end,
        case when exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'You earned a Fresh Ice token.' end,
        case when c.reach < 3 and not exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'Thanks for keeping it right.' end),
      (c.live_at at time zone 'America/Los_Angeles')::date
      from public.session_changes c join public.rinks k on k.id = c.rink_id
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong'
    -- A code for a new password was made for you, or used (0057).
    union all select 'password:' || w.id, 'password',
      case when w.used then 'Your password was changed with a code' else 'A new-password code was made for you' end,
      case when w.used then 'If that wasn''t you, tell Skate Lodge.' when w.by_club then 'By your club''s president. If you didn''t ask, tell Skate Lodge.' else 'By Skate Lodge. If you didn''t ask, tell us.' end,
      (w.at at time zone 'America/Los_Angeles')::date
      from public.password_notices w where w.user_id = p_uid
    union all select 'club:' || c.id, 'club', c.name || ' is ready', 'Open its link again to ask to join.', (c.open_at at time zone 'America/Los_Angeles')::date
      from public.club_waits w join public.clubs c on c.id = w.club_id and c.status = 'approved' and c.open_at is not null
      where w.user_id = p_uid and public.club_open_young(c.id)
    -- A reminder the skater set on their club's calendar (0060). Its day has to be near, and they have to be in the club still.
    union all select 'remind:' || r.id, 'remind', t.title, public.day_words(t.day) || case when r.what = 'order' then ' · closes' else '' end, (r.due_at at time zone 'America/Los_Angeles')::date
      from public.club_reminders r cross join lateral public.club_thing(r.what, r.ref) t join public.club_members m on m.club_id = t.club_id and m.user_id = p_uid
      join public.clubs c on c.id = t.club_id and c.status = 'approved'
      where r.user_id = p_uid and r.due_at <= now() and r.due_at > now() - interval '14 days' and public.club_life_on()
        and (r.what <> 'order' or r.sent_at is not null or exists (select 1 from public.club_orders o where o.id = r.ref and o.closes_at > now()))
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

-- ---------- fundraisers ----------

create function public.club_fundraisers_list(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_run', public.is_board(p_club), 'list', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'place', f.place, 'day', f.day, 'from', f.starts, 'until', f.ends,
      'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', f.day < today,
      'mine', (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid())) order by f.day, f.starts, f.id)
    from public.club_fundraisers f where f.club_id = p_club and f.day >= today - 60), '[]'::jsonb));
end;
$$;

create function public.fundraiser(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  f public.club_fundraisers;
  boss boolean;
  over boolean;
begin
  perform public.ready_or_stop();
  select * into f from public.club_fundraisers x where x.id = p_id;
  if not found or not public.in_club_life(f.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  boss := public.is_board(f.club_id);
  over := f.day < public.la_today();
  return jsonb_build_object('ok', true, 'id', f.id, 'club', f.club_id, 'name', f.name, 'place', f.place, 'details', f.details, 'day', f.day, 'from', f.starts, 'until', f.ends, 'each', f.each, 'people', f.people,
    'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', over, 'can_run', boss, 'can_type', public.is_adult(me), 'remind', public.my_reminders_on('fundraiser', f.id),
    'slots', (select jsonb_agg(jsonb_build_object('n', s, 'from', f.starts + make_interval(mins => f.each * s), 'until', f.starts + make_interval(mins => f.each * (s + 1)), 'started', public.slot_from(f, s) <= now(),
        'taken', (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s),
        'mine', exists (select 1 from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s and p.user_id = me),
        -- Once the day is past, only the people who run it see who was there. Someone either side of a block is a taken place with
        -- no name, for the board too; once their time has ended they are in 'came', since their hours still need approving.
        'who', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.shown, u.username), 'username', u.username, 'me', p.user_id = me) order by p.at)
          from public.fundraiser_places p join public.profiles u on u.id = p.user_id and u.closed_at is null
          where p.fundraiser_id = f.id and p.slot = s and (p.user_id = me or ((boss or not over) and not public.is_blocked_between(me, p.user_id)))), '[]'::jsonb)) order by s)
      from generate_series(0, public.slots_in(f) - 1) s),
    'came', case when boss then coalesce((select jsonb_agg(jsonb_build_object('slot', p.slot, 'from', f.starts + make_interval(mins => f.each * p.slot), 'until', f.starts + make_interval(mins => f.each * (p.slot + 1)),
        'name', coalesce(p.shown, u.username), 'username', u.username, 'colour', u.avatar_colour, 'outfit', u.outfit, 'wearing', u.wearing, 'me', p.user_id = me, 'asked', f.each,
        'state', coalesce(h.state, 'waiting'), 'minutes', h.minutes, 'by', public.name_of(h.decided_by), 'note', h.note) order by p.slot, p.at)
      from public.fundraiser_places p join public.profiles u on u.id = p.user_id and u.closed_at is null left join public.club_hours h on h.fundraiser_id = f.id and h.slot = p.slot and h.user_id = p.user_id
      where p.fundraiser_id = f.id and public.slot_from(f, p.slot + 1) <= now()), '[]'::jsonb) end);
end;
$$;

-- p_id null: a new one. Once anyone has taken a time, its day and times stay; its words, and more places, can still change.
create function public.save_fundraiser(p_club bigint, p_id bigint, p_name text, p_place text, p_details text, p_day date, p_from time, p_until time, p_each integer, p_people integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name text := public.clean_line(p_name, 60);
  v_place text := public.clean_line(p_place, 80);
  v_details text := nullif(trim(coalesce(p_details, '')), '');
  f public.club_fundraisers;
  v_id bigint := p_id;
  mins integer := (extract(epoch from (p_until - p_from)) / 60)::integer;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if v_name is null or v_place is null or (v_details is not null and public.clean_words(v_details, 300) is null) then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  if p_people is null or p_people not between 1 and 50 or p_each is null or p_each not between 15 and 480 then
    return jsonb_build_object('ok', false, 'why', 'people');
  end if;
  if p_day is null or p_day not between public.la_today() and public.la_today() + 400 then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if mins is null or mins <= 0 or mins % p_each <> 0 or mins / p_each > 48 then
    return jsonb_build_object('ok', false, 'why', 'times');
  end if;
  if not public.safety_try('fundraiser', 40) or (p_id is null and (select count(*) from public.club_fundraisers x where x.club_id = p_club and x.day >= public.la_today()) >= 60) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if p_id is null then
    insert into public.club_fundraisers (club_id, name, place, details, day, starts, ends, each, people, made_by)
      values (p_club, v_name, v_place, public.clean_words(v_details, 300), p_day, p_from, p_until, p_each, p_people, auth.uid()) returning id into v_id;
  else
    select * into f from public.club_fundraisers x where x.id = p_id and x.club_id = p_club for update;
    if not found or f.day < public.la_today() then
      return jsonb_build_object('ok', false);
    end if;
    if (f.day, f.starts, f.ends, f.each) is distinct from (p_day, p_from, p_until, p_each) and exists (select 1 from public.fundraiser_places p where p.fundraiser_id = p_id)
       or p_people < (select coalesce(max(n), 0) from (select count(*) n from public.fundraiser_places p where p.fundraiser_id = p_id group by p.slot) z) then
      return jsonb_build_object('ok', false, 'why', 'taken');
    end if;
    update public.club_fundraisers x set name = v_name, place = v_place, details = public.clean_words(v_details, 300), day = p_day, starts = p_from, ends = p_until, each = p_each, people = p_people where x.id = p_id;
    perform public.move_reminders('fundraiser', p_id, f.day, f.starts);
    perform public.stamp_cards(p_id);
  end if;
  perform public.club_log(p_club, case when p_id is null then 'made the fundraiser ' else 'changed the fundraiser ' end || v_name);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Called off. One whose hours are being counted stays.
create function public.end_fundraiser(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  f public.club_fundraisers;
begin
  perform public.ready_or_stop();
  select * into f from public.club_fundraisers x where x.id = p_id;
  perform 1 from public.clubs c where c.id = f.club_id for no key update;
  if f.id is null or not public.is_board(f.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  perform 1 from public.club_fundraisers x where x.id = p_id for update;
  if exists (select 1 from public.fundraiser_places p where p.fundraiser_id = p_id and public.slot_from(f, p.slot) <= now()) then
    return jsonb_build_object('ok', false, 'why', 'started');
  end if;
  perform public.stamp_cards(p_id);
  delete from public.club_fundraisers x where x.id = p_id;
  delete from public.club_reminders r where r.what = 'fundraiser' and r.ref = p_id;
  perform public.club_log(f.club_id, 'called off the fundraiser ' || f.name);
  return jsonb_build_object('ok', true);
end;
$$;

create function public.take_time(p_id bigint, p_slot integer, p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  f public.club_fundraisers;
  v text := nullif(trim(coalesce(p_name, '')), '');
begin
  perform public.ready_or_stop();
  -- The membership is held first, so someone being removed at the same moment doesn't leave a place behind.
  perform 1 from public.club_members m join public.club_fundraisers x on x.club_id = m.club_id where x.id = p_id and m.user_id = me for share of m;
  select * into f from public.club_fundraisers x where x.id = p_id for no key update;
  if not found or not public.in_club_life(f.club_id) or p_slot is null or p_slot not between 0 and public.slots_in(f) - 1 then
    return jsonb_build_object('ok', false);
  end if;
  if public.slot_from(f, p_slot) <= now() then
    return jsonb_build_object('ok', false, 'why', 'started');
  end if;
  -- Under 18, only the username ever shows.
  if not public.is_adult(me) then
    v := null;
  elsif v is not null then
    v := public.clean_line(v, 30);
    if v is null or v ~* '(https?:|www\.|@)' then
      return jsonb_build_object('ok', false, 'why', 'name');
    end if;
  end if;
  if not public.safety_try('life', 400) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Nobody is in two places at once, so no hour counts twice.
  if exists (select 1 from public.fundraiser_places p join public.club_fundraisers x on x.id = p.fundraiser_id where p.user_id = me and x.id <> p_id and x.day = f.day
      and public.slot_from(x, p.slot) < public.slot_from(f, p_slot + 1) and public.slot_from(x, p.slot + 1) > public.slot_from(f, p_slot)) then
    return jsonb_build_object('ok', false, 'why', 'busy');
  end if;
  if not exists (select 1 from public.fundraiser_places p where p.fundraiser_id = p_id and p.slot = p_slot and p.user_id = me)
     and (select count(*) from public.fundraiser_places p where p.fundraiser_id = p_id and p.slot = p_slot) >= f.people then
    return jsonb_build_object('ok', false, 'why', 'full');
  end if;
  insert into public.fundraiser_places (fundraiser_id, slot, user_id, shown) values (p_id, p_slot, me, v)
    on conflict (fundraiser_id, slot, user_id) do update set shown = excluded.shown;
  perform public.stamp_cards(p_id);
  return jsonb_build_object('ok', true);
end;
$$;

-- p_username null: your own place. Otherwise the board or president clears someone's.
create function public.free_time(p_id bigint, p_slot integer, p_username text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  f public.club_fundraisers;
  who uuid := case when p_username is null then auth.uid() else public.account_of(p_username) end;
begin
  perform public.ready_or_stop();
  select * into f from public.club_fundraisers x where x.id = p_id for no key update;
  if not found or not public.in_club_life(f.club_id) or who is null or (who <> auth.uid() and not public.is_board(f.club_id)) then
    return jsonb_build_object('ok', false);
  end if;
  if public.slot_from(f, p_slot) <= now() then
    return jsonb_build_object('ok', false, 'why', 'started');
  end if;
  delete from public.fundraiser_places p where p.fundraiser_id = p_id and p.slot = p_slot and p.user_id = who;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  perform public.stamp_cards(p_id);
  if who <> auth.uid() then
    perform public.club_log(f.club_id, 'took ' || public.name_of(who) || ' off a time at ' || f.name);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- A message in one of the club's channels with the fundraiser's card on it: both, or neither. send_message (0058) makes every check it always makes.
create function public.post_fundraiser(p_fundraiser bigint, p_chat bigint, p_id uuid, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_club bigint;
  r jsonb;
begin
  perform public.ready_or_stop();
  select f.club_id into v_club from public.club_fundraisers f where f.id = p_fundraiser;
  if v_club is null or not public.is_board(v_club) or not exists (select 1 from public.chats c where c.id = p_chat and c.club_id = v_club) or p_body is null then
    return jsonb_build_object('ok', false);
  end if;
  -- The same post sent twice is one post; another message's id is never turned into a post.
  if exists (select 1 from public.messages m where m.id = p_id) and not exists (select 1 from public.message_cards k where k.message_id = p_id and k.fundraiser_id = p_fundraiser) then
    return jsonb_build_object('ok', false);
  end if;
  r := public.send_message(p_chat, p_id, p_body);
  if r ->> 'ok' = 'true' then
    insert into public.message_cards (message_id, fundraiser_id) values (p_id, p_fundraiser) on conflict do nothing;
  end if;
  return r;
end;
$$;

create or replace function public.message_seen(p_uid uuid, m public.messages, p_hidden uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'seq', m.seq, 'at', m.at, 'mine', m.sender is not distinct from p_uid, 'parent', m.parent)
    || case when m.official then '{"official": true}'::jsonb else '{}'::jsonb end
    -- A block never hides the club's own posts, but pausing whoever wrote one does.
    || case when m.gone_at is null and case when m.official then exists (select 1 from public.profiles p where p.id = m.sender and p.closed_at is not null) else m.sender = any (p_hidden) end then '{"gone": "hidden"}'::jsonb
            when m.gone_at is not null then case when m.sender <> p_uid and (m.body is not null or m.fwd is not null or m.photo)
                then jsonb_build_object('gone', 'deleted', 'can_report', true, 'from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end) else '{"gone": "deleted"}'::jsonb end
            else jsonb_build_object('from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end, 'body', m.body, 'photo', m.photo,
              'card', public.message_card(m.id),
              'at_names', coalesce((select jsonb_agg(p.username order by p.username) from public.message_mentions t join public.profiles p on p.id = t.user_id where t.message_id = m.id and p.id <> all (p_hidden)), '[]'::jsonb),
              'at_me', exists (select 1 from public.message_mentions t where t.message_id = m.id and t.user_id = p_uid),
              'reactions', coalesce((select jsonb_agg(jsonb_build_object('e', r.emoji, 'n', r.n, 'mine', r.mine) order by r.n desc, r.emoji)
                from (select x.emoji, count(*) n, bool_or(x.user_id = p_uid) mine from public.message_reactions x
                      where x.message_id = m.id and x.user_id <> all (p_hidden) group by x.emoji) r), '[]'::jsonb),
              'forwarded', case when m.forwarded then coalesce((
                select case when o.gone_at is not null or o.sender is null or case when o.official then exists (select 1 from public.profiles p where p.id = o.sender and p.closed_at is not null) else o.sender = any (p_hidden) end then '{"gone": true}'::jsonb
                  else jsonb_build_object('id', o.id, 'chat', o.chat_id, 'body', o.body, 'photo', o.photo)
                    -- Who wrote it and where, only for someone who can read that channel.
                    || case when public.can_read_chat(p_uid, o.chat_id) then jsonb_build_object('at', o.at,
                         'from', case when o.official then public.club_sign((select c.club_id from public.chats c where c.id = o.chat_id)) else (select p.username from public.profiles p where p.id = o.sender) end,
                         'channel', (select c.name from public.chats c where c.id = o.chat_id)) else '{}'::jsonb end end
                from public.messages o where o.id = m.fwd), '{"gone": true}'::jsonb) end)
       end
    -- A thread holds at most 500 replies (send_message), so this stays quick.
    || case when m.parent is null then jsonb_build_object('replies', (
         with q as materialized (select z.sender, z.at, z.seq, z.official from public.messages z where z.parent = m.id and z.gone_at is null and (z.official or z.sender <> all (p_hidden)))
         select case when count(*) = 0 then null else jsonb_build_object('n', count(*), 'last', max(q.at),
           'who', coalesce((select jsonb_agg(p.username order by w.s) from (select sender, min(seq) s from q where not official group by sender order by 2 limit 3) w join public.profiles p on p.id = w.sender), '[]'::jsonb)) end
         from q)) else '{}'::jsonb end;
$$;

-- ---------- volunteer hours ----------

create function public.my_hours(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j record;
  yr integer := public.school_year(public.la_today());
begin
  perform public.ready_or_stop();
  select * into j from public.my_jobs(p_club);
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'president', j.role = 'admin', 'board', j.board, 'on_team', j.on_team, 'today', public.la_today(), 'now', (public.quarter_now(p_club)).term,
    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,
    'quarters', coalesce((select jsonb_agg(jsonb_build_object('term', q.term, 'starts', q.starts, 'ends', q.ends, 'needed', q.needed, 'served', h.served, 'waiting', h.waiting) order by q.starts)
      from public.club_quarters q cross join lateral public.minutes_of(p_club, me, q.starts, q.ends) h where q.club_id = p_club and q.year = yr), '[]'::jsonb),
    -- The whole school year; the page shows one quarter of it at a time.
    'list', coalesce((select jsonb_agg(to_jsonb(x) order by x.day desc, x."from" desc nulls last, x.what) from (
      select h.id, h.what, h.day, h.state, h.asked, h.minutes, public.name_of(h.decided_by) as by, h.note, h.fundraiser_id is null and h.slot is null as own,
          (select f.starts + make_interval(mins => f.each * h.slot) from public.club_fundraisers f where f.id = h.fundraiser_id) as "from",
          (select f.starts + make_interval(mins => f.each * (h.slot + 1)) from public.club_fundraisers f where f.id = h.fundraiser_id) as until
        from public.club_hours h where h.club_id = p_club and h.user_id = me and public.school_year(h.day) = yr
      union all
      select null, f.name, f.day, 'waiting', f.each, 0, null, null, false, f.starts + make_interval(mins => f.each * p.slot), f.starts + make_interval(mins => f.each * (p.slot + 1))
        from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id
        where p.user_id = me and f.club_id = p_club and public.slot_from(f, p.slot + 1) <= now()
          and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = me)) x), '[]'::jsonb));
end;
$$;

create function public.add_hours(p_club bigint, p_what text, p_day date, p_minutes integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v text := public.clean_line(p_what, 60);
begin
  perform public.ready_or_stop();
  perform 1 from public.club_members m where m.club_id = p_club and m.user_id = auth.uid() for share;
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if v is null then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  if p_day is null or p_day not between public.la_today() - 200 and public.la_today() then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if p_minutes is null or p_minutes not between 1 and 1440 then
    return jsonb_build_object('ok', false, 'why', 'minutes');
  end if;
  if (select count(*) from public.club_hours h where h.club_id = p_club and h.user_id = auth.uid() and h.state = 'waiting') >= 30 then
    return jsonb_build_object('ok', false, 'why', 'waiting');
  end if;
  if not public.safety_try('hours', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- The same thing sent twice in two minutes is a double tap, or an answer that got lost on the way.
  if exists (select 1 from public.club_hours h where h.club_id = p_club and h.user_id = auth.uid() and h.fundraiser_id is null and h.what = v and h.day = p_day and h.asked = p_minutes and h.state = 'waiting' and h.made_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', true);
  end if;
  insert into public.club_hours (club_id, user_id, what, day, asked) values (p_club, auth.uid(), v, p_day, p_minutes);
  return jsonb_build_object('ok', true);
end;
$$;

-- Your own, while nobody has looked at it.
create function public.take_back_hours(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  delete from public.club_hours h where h.id = p_id and h.user_id = auth.uid() and h.state = 'waiting';
  return jsonb_build_object('ok', found);
end;
$$;

-- How many times the caller could approve: ended places and hours sent in, without their own.
create function public.hours_to_look_at(p_club bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select ((select count(*) from public.club_hours h join public.profiles u on u.id = h.user_id and u.closed_at is null join public.club_members m on m.club_id = p_club and m.user_id = h.user_id
      where h.club_id = p_club and h.state = 'waiting' and h.user_id <> auth.uid())
    + (select count(*) from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id and f.club_id = p_club join public.profiles u on u.id = p.user_id and u.closed_at is null
      where p.user_id <> auth.uid() and f.day >= public.la_today() - 200 and public.slot_from(f, p.slot + 1) <= now()
        and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = p.user_id)))::integer;
$$;

-- For the board: fundraisers with someone still to look at, and hours sent in.
create function public.hours_waiting(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true,
    'fundraisers', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'day', f.day, 'n', x.n) order by f.day desc) from public.club_fundraisers f cross join lateral (
        select count(*) n from public.fundraiser_places p join public.profiles u on u.id = p.user_id and u.closed_at is null where p.fundraiser_id = f.id and public.slot_from(f, p.slot + 1) <= now()
          and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = p.user_id)) x
      where f.club_id = p_club and f.day >= public.la_today() - 200 and x.n > 0), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'what', h.what, 'day', h.day, 'asked', h.asked, 'username', u.username, 'colour', u.avatar_colour, 'outfit', u.outfit, 'wearing', u.wearing, 'me', h.user_id = auth.uid()) order by h.day, h.id)
      from (select x.* from public.club_hours x join public.club_members m on m.club_id = p_club and m.user_id = x.user_id join public.profiles v on v.id = x.user_id and v.closed_at is null
        where x.club_id = p_club and x.state = 'waiting' order by x.day, x.id limit 200) h
      join public.profiles u on u.id = h.user_id), '[]'::jsonb));
end;
$$;

-- p_items: [{ "f": fundraiser, "slot": n, "username": "...", "minutes": 60, "why": "..." }] for a place, or [{ "id": n, "minutes": 60, "why": "..." }] for hours
-- sent in. 0 minutes: didn't come, or no. Nobody decides their own, the president included. More than was asked for needs a reason. All of them, or none.
create function public.decide_hours(p_club bigint, p_items jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  i jsonb;
  who uuid;
  v_what text;
  v_day date;
  v_asked integer;
  v_min integer;
  v_why text;
  v_f bigint;
  v_slot integer;
  v_id bigint;
  f public.club_fundraisers;
  h public.club_hours;
  yes integer := 0;
  names text[] := '{}';
  about text;
  seen text[] := '{}';
  same boolean;
  was integer;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_board(p_club) or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 200 then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('approve', 300) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  begin
    for i in select e from jsonb_array_elements(p_items) e loop
      if jsonb_typeof(i) <> 'object' or coalesce(i ->> 'minutes', '') !~ '^[0-9]{1,4}$' or coalesce(i ->> 'id', '1') !~ '^[0-9]{1,15}$' or coalesce(i ->> 'f', '1') !~ '^[0-9]{1,15}$' or coalesce(i ->> 'slot', '1') !~ '^[0-9]{1,3}$' then
        raise exception 'shape' using errcode = 'SL001';
      end if;
      v_min := (i ->> 'minutes')::integer;
      v_why := nullif(trim(coalesce(i ->> 'why', '')), '');
      if v_min > 1440 then
        raise exception 'minutes' using errcode = 'SL001';
      end if;
      if v_why is not null then
        v_why := public.clean_line(v_why, 120);
        if v_why is null then
          raise exception 'words' using errcode = 'SL001';
        end if;
      end if;
      v_id := (i ->> 'id')::bigint;
      if v_id is not null then
        select * into h from public.club_hours x where x.id = v_id and x.club_id = p_club for update;
        if not found then
          raise exception 'gone' using errcode = 'SL001';
        end if;
        who := h.user_id; v_what := h.what; v_day := h.day; v_asked := h.asked; v_f := h.fundraiser_id; v_slot := h.slot;
      else
        v_f := (i ->> 'f')::bigint; v_slot := (i ->> 'slot')::integer;
        select x.* into f from public.club_fundraisers x where x.id = v_f and x.club_id = p_club for no key update;
        select p.user_id into who from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = v_slot and p.user_id = public.account_of(i ->> 'username');
        if f.id is null or who is null or public.slot_from(f, v_slot + 1) > now() then
          raise exception 'gone' using errcode = 'SL001';
        end if;
        v_what := f.name; v_day := f.day; v_asked := f.each;
      end if;
      if who = me then
        raise exception 'own' using errcode = 'SL001';
      end if;
      if v_f::text || ' ' || v_slot || ' ' || who = any (seen) or v_id::text = any (seen) then
        raise exception 'shape' using errcode = 'SL001';
      end if;
      seen := seen || array_remove(array[v_f::text || ' ' || v_slot || ' ' || who, v_id::text], null);
      if v_min > v_asked and char_length(coalesce(v_why, '')) < 3 then
        raise exception 'reason' using errcode = 'SL001';
      end if;
      -- What the list on the screen said ("was": the minutes, or null for waiting). If someone else has decided since, nothing changes.
      if i ? 'was' then
        was := (select x.minutes from public.club_hours x where (x.id = v_id or (x.fundraiser_id = v_f and x.slot = v_slot and x.user_id = who)) and x.state <> 'waiting');
        if was is distinct from (case when i ->> 'was' ~ '^[0-9]{1,4}$' then (i ->> 'was')::integer end) then
          raise exception 'gone' using errcode = 'SL001';
        end if;
      end if;
      same := exists (select 1 from public.club_hours x where (x.id = v_id or (x.fundraiser_id = v_f and x.slot = v_slot and x.user_id = who)) and x.state <> 'waiting' and x.minutes = v_min and x.note is not distinct from v_why);
      yes := yes + (v_min > 0)::integer;
      if same then
        continue;
      end if;
      if v_id is not null then
        update public.club_hours x set minutes = v_min, state = case when v_min > 0 then 'yes' else 'no' end, decided_by = me, decided_at = now(), note = v_why where x.id = v_id;
      else
        insert into public.club_hours (club_id, user_id, fundraiser_id, slot, what, day, asked, minutes, state, decided_by, decided_at, note)
          values (p_club, who, v_f, v_slot, v_what, v_day, v_asked, v_min, case when v_min > 0 then 'yes' else 'no' end, me, now(), v_why)
          on conflict (fundraiser_id, slot, user_id) do update set minutes = excluded.minutes, state = excluded.state, decided_by = me, decided_at = now(), note = excluded.note;
      end if;
      -- Each one named in the history, beside what it was for; the hours themselves always keep who approved them.
      if about is distinct from v_what and cardinality(names) > 0 then
        perform public.club_log(p_club, 'decided hours for ' || left(about, 30) || ': ' || array_to_string(names, ', '));
        names := '{}';
      end if;
      about := v_what;
      names := names || (public.name_of(who) || ' ' || case when v_min > 0 then public.minute_words(v_min) else 'none' end || case when v_min > v_asked then ' (more than ' || public.minute_words(v_asked) || ': ' || v_why || ')' else '' end);
      if cardinality(names) = 4 or char_length(array_to_string(names, ', ')) > 110 then
        perform public.club_log(p_club, 'decided hours for ' || left(about, 30) || ': ' || array_to_string(names, ', '));
        names := '{}';
      end if;
    end loop;
    if cardinality(names) > 0 then
      perform public.club_log(p_club, 'decided hours for ' || left(about, 30) || ': ' || array_to_string(names, ', '));
    end if;
  exception when sqlstate 'SL001' then
    return jsonb_build_object('ok', false, 'why', sqlerrm);
  end;
  return jsonb_build_object('ok', true, 'n', yes);
end;
$$;

-- The president: a quarter's days and the minutes each skater on the competition team needs.
create function public.set_quarter(p_club bigint, p_term text, p_starts date, p_ends date, p_needed integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  yr integer := public.school_year(public.la_today());
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) or p_term is null or p_term not in ('autumn', 'winter', 'spring') then
    return jsonb_build_object('ok', false);
  end if;
  if p_starts is null or p_ends is null or p_ends <= p_starts or p_ends > p_starts + 200 or p_starts < make_date(yr, 7, 1) or p_ends > make_date(yr + 1, 6, 30) then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if p_needed is null or p_needed not between 0 and 30000 then
    return jsonb_build_object('ok', false, 'why', 'minutes');
  end if;
  -- No day in two quarters: its hours would count twice.
  if exists (select 1 from public.club_quarters q where q.club_id = p_club and (q.year, q.term) <> (yr, p_term) and q.starts <= p_ends and q.ends >= p_starts) then
    return jsonb_build_object('ok', false, 'why', 'overlap');
  end if;
  if not public.safety_try('life', 400) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.club_quarters (club_id, year, term, starts, ends, needed) values (p_club, yr, p_term, p_starts, p_ends, p_needed)
    on conflict (club_id, year, term) do update set starts = excluded.starts, ends = excluded.ends, needed = excluded.needed;
  perform public.club_log(p_club, 'set ' || p_term || ' quarter: ' || public.minute_words(p_needed) || ' each');
  return jsonb_build_object('ok', true);
end;
$$;

-- For the president and the board: how everyone on the team is doing.
create function public.team_hours(p_club bigint, p_term text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q public.club_quarters;
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if p_term is null then
    q := public.quarter_now(p_club);
  else
    select * into q from public.club_quarters x where x.club_id = p_club and x.year = public.school_year(public.la_today()) and x.term = p_term;
  end if;
  return jsonb_build_object('ok', true, 'can_edit', public.my_role(p_club) = 'admin', 'term', coalesce(q.term, p_term, 'autumn'),
    'quarter', case when q.club_id is not null then jsonb_build_object('starts', q.starts, 'ends', q.ends, 'needed', q.needed) end,
    'year', public.school_year(public.la_today()),
    'team', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'served', coalesce(h.served, 0), 'waiting', coalesce(h.waiting, 0)) order by p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null left join lateral public.minutes_of(p_club, m.user_id, q.starts, q.ends) h on q.club_id is not null
      where m.club_id = p_club and m.on_team), '[]'::jsonb));
end;
$$;

-- ---------- team orders ----------

create function public.order_open(o public.club_orders)
returns boolean language sql stable set search_path = '' as $$ select o.opened_at is not null and o.closes_at > now(); $$;

-- Holds the order for a change by someone who runs orders, or answers null.
create function public.hold_order(p_order bigint)
returns public.club_orders language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  select * into o from public.club_orders x where x.id = p_order;
  if not found then
    return null;
  end if;
  perform 1 from public.clubs c where c.id = o.club_id for no key update;
  if not public.is_purchaser(o.club_id) then
    return null;
  end if;
  select * into o from public.club_orders x where x.id = p_order for no key update;
  return o;
end;
$$;

create function public.club_orders_list(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  boss boolean := public.is_purchaser(p_club);
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_run', boss, 'list', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'closes', o.closes_at, 'open', public.order_open(o), 'draft', o.opened_at is null,
      'things', (select count(*) from public.order_items i where i.order_id = o.id), 'sent', exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = auth.uid())) order by public.order_open(o) desc, o.closes_at desc)
    from public.club_orders o where o.club_id = p_club and (o.opened_at is not null or boss)), '[]'::jsonb));
end;
$$;

create function public.club_order(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.club_orders;
  boss boolean;
begin
  perform public.ready_or_stop();
  select * into o from public.club_orders x where x.id = p_id;
  if not found or not public.in_club_life(o.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  boss := public.is_purchaser(o.club_id);
  if o.opened_at is null and not boss then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'id', o.id, 'club', o.club_id, 'name', o.name, 'closes', o.closes_at, 'open', public.order_open(o), 'draft', o.opened_at is null, 'can_run', boss,
    'pictures', public.club_checked(o.club_id), 'can_report', o.opened_at is not null and coalesce(o.pay_by, o.made_by) <> me, 'remind', public.my_reminders_on('order', o.id),
    'pay', o.pay, 'pay_by', public.name_of(o.pay_by), 'pay_job', (select case when m.role = 'admin' then 'president' when m.purchaser then 'team purchaser' end from public.club_members m where m.club_id = o.club_id and m.user_id = o.pay_by), 'pay_at', o.pay_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'side', i.side, 'name', i.name, 'cents', i.cents, 'sizes', to_jsonb(i.sizes), 'photo', i.photo_at) order by i.id) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'sent', (select s.at from public.orders_sent s where s.order_id = o.id and s.user_id = me),
    'mine', coalesce((select jsonb_object_agg(k.item_id, k.size) from public.order_choices k where k.order_id = o.id and k.user_id = me), '{}'::jsonb))
    || case when boss then jsonb_build_object('people', (select count(*) from public.orders_sent s where s.order_id = o.id), 'members', (select count(*) from public.club_members m where m.club_id = o.club_id),
      'counts', coalesce((select jsonb_object_agg(z.item_id, z.sizes) from (select y.item_id, jsonb_object_agg(y.size, y.n) as sizes from (select k.item_id, k.size, count(*) n from public.order_choices k where k.order_id = o.id group by 1, 2) y group by 1) z), '{}'::jsonb))
      else '{}'::jsonb end;
end;
$$;

-- Everyone's choices, for whoever runs orders only.
create function public.order_list(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  select * into o from public.club_orders x where x.id = p_id;
  if not found or not public.is_purchaser(o.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'name', o.name, 'list', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by p.username, i.id)
    from public.order_choices k join public.order_items i on i.id = k.item_id join public.profiles p on p.id = k.user_id where k.order_id = p_id), '[]'::jsonb));
end;
$$;

-- p_id null: a new one, which only the people who run orders see until it is opened.
create function public.save_order(p_club bigint, p_id bigint, p_name text, p_closes timestamptz, p_pay text, p_open boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name text := public.clean_line(p_name, 60);
  v_pay text := nullif(trim(e' \n\t' from coalesce(p_pay, '')), '');
  o public.club_orders;
  v_id bigint := p_id;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not public.is_purchaser(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if v_name is null then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  if v_pay is not null then
    v_pay := public.clean_words(v_pay, 600);
    if v_pay is null then
      return jsonb_build_object('ok', false, 'why', 'pay');
    end if;
  end if;
  if p_closes is null or p_closes > now() + interval '200 days' then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if not public.safety_try('order', 150) or (p_id is null and (select count(*) from public.club_orders x where x.club_id = p_club) >= 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if p_id is null then
    if p_closes <= now() then
      return jsonb_build_object('ok', false, 'why', 'day');
    end if;
    insert into public.club_orders (club_id, name, closes_at, pay, pay_by, pay_at, made_by)
      values (p_club, v_name, p_closes, v_pay, case when v_pay is not null then auth.uid() end, case when v_pay is not null then now() end, auth.uid()) returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  select * into o from public.club_orders x where x.id = p_id and x.club_id = p_club for no key update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  -- The page sends the minute; "Close now" keeps the seconds. The same minute is the same time.
  if date_trunc('minute', p_closes) = date_trunc('minute', o.closes_at) then
    p_closes := o.closes_at;
  end if;
  if (p_closes is distinct from o.closes_at or (coalesce(p_open, false) and o.opened_at is null)) and p_closes <= now() then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if coalesce(p_open, false) and not exists (select 1 from public.order_items i where i.order_id = p_id) then
    return jsonb_build_object('ok', false, 'why', 'empty');
  end if;
  -- Who wrote the words about paying, and when, is always the last person who changed them.
  update public.club_orders x set name = v_name, closes_at = p_closes, pay = v_pay, pay_by = case when v_pay is distinct from o.pay then auth.uid() else o.pay_by end,
    pay_at = case when v_pay is distinct from o.pay then now() else o.pay_at end, opened_at = case when coalesce(p_open, false) then coalesce(o.opened_at, now()) else o.opened_at end where x.id = p_id;
  if o.opened_at is null and coalesce(p_open, false) then
    perform public.club_log(p_club, 'opened the order ' || v_name);
  elsif o.opened_at is not null then
    if v_pay is distinct from o.pay then
      perform public.club_log(p_club, 'changed how to pay for ' || v_name);
    end if;
    if p_closes is distinct from o.closes_at then
      perform public.club_log(p_club, 'moved when ' || v_name || ' closes to ' || to_char(p_closes at time zone 'America/Los_Angeles', 'FMMonth FMDD, FMHH12:MI am'));
      perform public.move_reminders('order', p_id, (o.closes_at at time zone 'America/Los_Angeles')::date, (o.closes_at at time zone 'America/Los_Angeles')::time, o.closes_at > now());
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

-- p_closes null: close it now.
create function public.move_order(p_id bigint, p_closes timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  o := public.hold_order(p_id);
  if o.id is null or o.opened_at is null or (p_closes is null and o.closes_at <= now()) then
    return jsonb_build_object('ok', false);
  end if;
  if p_closes <= now() or p_closes > now() + interval '200 days' then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  if not public.safety_try('order', 150) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  update public.club_orders x set closes_at = coalesce(p_closes, now()) where x.id = p_id;
  if p_closes is null then
    -- Its reminders are kept, in case it opens again, and don't ring while it's closed (push_due_reminders).
    perform public.club_log(o.club_id, 'closed the order ' || o.name);
  else
    perform public.move_reminders('order', p_id, (o.closes_at at time zone 'America/Los_Angeles')::date, (o.closes_at at time zone 'America/Los_Angeles')::time, o.closes_at > now());
    perform public.club_log(o.club_id, 'moved when ' || o.name || ' closes to ' || to_char(p_closes at time zone 'America/Los_Angeles', 'FMMonth FMDD, FMHH12:MI am'));
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.remove_order(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  o := public.hold_order(p_id);
  if o.id is null then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.club_orders x where x.id = p_id;
  delete from public.club_reminders r where r.what = 'order' and r.ref = p_id;
  if o.opened_at is not null then
    perform public.club_log(o.club_id, 'deleted the order ' || o.name);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- p_item null: a new one. Nothing about a thing changes, its picture included, once someone has chosen it.
create function public.save_order_item(p_order bigint, p_item bigint, p_side text, p_name text, p_cents integer, p_sizes text[])
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
  v_name text := public.clean_line(p_name, 50);
  v_sizes text[];
  v_id bigint := p_item;
begin
  perform public.ready_or_stop();
  o := public.hold_order(p_order);
  if o.id is null or p_side is null or p_side not in ('women', 'men') then
    return jsonb_build_object('ok', false);
  end if;
  if v_name is null then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  if p_cents is null or p_cents not between 0 and 200000 then
    return jsonb_build_object('ok', false, 'why', 'price');
  end if;
  select array_agg(z.s order by z.n) into v_sizes from (select trim(s) as s, min(n) as n from unnest(p_sizes[1:20]) with ordinality u(s, n) where trim(s) <> '' group by trim(s)) z;
  if v_sizes is null or cardinality(v_sizes) > 12 or exists (select 1 from unnest(v_sizes) s where s !~ '^[A-Za-z0-9][A-Za-z0-9 ./-]{0,7}$' or public.clean_line(s, 8) is null) then
    return jsonb_build_object('ok', false, 'why', 'sizes');
  end if;
  if not public.safety_try('order', 150) or (p_item is null and (select count(*) from public.order_items i where i.order_id = p_order) >= 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if p_item is null then
    insert into public.order_items (order_id, side, name, cents, sizes) values (p_order, p_side, v_name, p_cents, v_sizes) returning id into v_id;
  else
    if exists (select 1 from public.order_choices k where k.item_id = p_item) then
      return jsonb_build_object('ok', false, 'why', 'ordered');
    end if;
    update public.order_items i set side = p_side, name = v_name, cents = p_cents, sizes = v_sizes where i.id = p_item and i.order_id = p_order;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create function public.remove_order_item(p_item bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  o := public.hold_order((select i.order_id from public.order_items i where i.id = p_item));
  if o.id is null then
    return jsonb_build_object('ok', false);
  end if;
  if exists (select 1 from public.order_choices k where k.item_id = p_item) then
    return jsonb_build_object('ok', false, 'why', 'ordered');
  end if;
  if public.order_open(o) and (select count(*) from public.order_items i where i.order_id = o.id) = 1 then
    return jsonb_build_object('ok', false, 'why', 'empty');
  end if;
  delete from public.order_items i where i.id = p_item;
  return jsonb_build_object('ok', true);
end;
$$;

-- p_body: the picture, locked by our server; '' takes it away. Only in a club Skate Lodge has checked, like photos (0058).
create function public.set_order_picture(p_item bigint, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  o := public.hold_order((select i.order_id from public.order_items i where i.id = p_item));
  if o.id is null or p_body is null then
    return jsonb_build_object('ok', false);
  end if;
  if exists (select 1 from public.order_choices k where k.item_id = p_item) then
    return jsonb_build_object('ok', false, 'why', 'ordered');
  end if;
  if p_body = '' then
    delete from public.order_pictures x where x.item_id = p_item;
    update public.order_items i set photo_at = null where i.id = p_item;
    return jsonb_build_object('ok', true);
  end if;
  if not public.club_checked(o.club_id) then
    return jsonb_build_object('ok', false, 'why', 'unchecked');
  end if;
  if p_body !~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' or char_length(p_body) not between 200 and 260000 then
    return jsonb_build_object('ok', false, 'why', 'photo');
  end if;
  -- Room for everyone (500 MB in all), and no club uses up everyone's.
  if (select coalesce(sum(x.size), 0) from public.order_pictures x where x.item_id <> p_item) + char_length(p_body) > 60000000
     or (select coalesce(sum(x.size), 0) from public.order_pictures x join public.order_items i on i.id = x.item_id join public.club_orders k on k.id = i.order_id where k.club_id = o.club_id and x.item_id <> p_item) + char_length(p_body) > 15000000 then
    return jsonb_build_object('ok', false, 'why', 'space');
  end if;
  if not public.safety_try('orderpic', 80) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.order_pictures (item_id, size, by_user, body) values (p_item, char_length(p_body), auth.uid(), p_body) on conflict (item_id) do update set size = excluded.size, by_user = excluded.by_user, body = excluded.body;
  update public.order_items i set photo_at = clock_timestamp() where i.id = p_item;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.order_picture(p_item bigint)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return (select x.body from public.order_pictures x join public.order_items i on i.id = x.item_id join public.club_orders o on o.id = i.order_id
    where x.item_id = p_item and public.in_club_life(o.club_id) and (o.opened_at is not null or public.is_purchaser(o.club_id)));
end;
$$;

-- p_choices: { "item": "size" }. All of it replaces what was sent before; nothing chosen takes the order back.
create function public.send_order(p_id bigint, p_choices jsonb, p_total integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.club_orders;
begin
  perform public.ready_or_stop();
  perform 1 from public.club_members m join public.club_orders x on x.club_id = m.club_id where x.id = p_id and m.user_id = me for share of m;
  -- Held, so it can't close, and nothing in it can change, in the middle of this.
  select * into o from public.club_orders x where x.id = p_id for share;
  if not found or o.opened_at is null or not public.in_club_life(o.club_id) or jsonb_typeof(p_choices) is distinct from 'object' then
    return jsonb_build_object('ok', false);
  end if;
  -- By the clock now, not when this began: it may have waited while the purchaser closed it.
  if o.closes_at <= clock_timestamp() then
    return jsonb_build_object('ok', false, 'why', 'closed');
  end if;
  if exists (select 1 from jsonb_each_text(p_choices) c where not exists (select 1 from public.order_items i where i.order_id = p_id and i.id::text = c.key and c.value = any (i.sizes)))
     -- The total on the skater's screen, so a price that moved while they were choosing is never agreed to unseen.
     or p_total <> (select coalesce(sum(i.cents), 0) from public.order_items i where i.order_id = p_id and p_choices ? i.id::text) then
    return jsonb_build_object('ok', false, 'why', 'changed');
  end if;
  if not public.safety_try('life', 400) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  delete from public.orders_sent s where s.order_id = p_id and s.user_id = me;
  if p_choices <> '{}'::jsonb then
    insert into public.orders_sent (order_id, user_id) values (p_id, me);
    insert into public.order_choices (order_id, user_id, item_id, size) select p_id, me, c.key::bigint, c.value from jsonb_each_text(p_choices) c;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Tells Skate Lodge about an order's words or pictures, against whoever wrote how to pay, or made it.
create function public.report_order(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  select * into o from public.club_orders x where x.id = p_id;
  if not found or o.opened_at is null or not public.in_club_life(o.club_id) or coalesce(o.pay_by, o.made_by) is null or coalesce(o.pay_by, o.made_by) = auth.uid() then
    return jsonb_build_object('ok', false);
  end if;
  -- Whoever else put a picture in it is named, so the right person is looked at.
  return public.report_account(public.name_of(coalesce(o.pay_by, o.made_by)), 'other', left('Team order ' || o.id || ', ' || o.name
    || coalesce(' (pictures by ' || (select string_agg(distinct public.name_of(x.by_user), ', ') from public.order_pictures x join public.order_items i on i.id = x.item_id where i.order_id = o.id and x.by_user is not null) || ')', '')
    || ': ' || coalesce(o.pay, ''), 200), false);
end;
$$;

-- ---------- the calendar on a phone ----------

-- The caller's link. p_new left out: only look, and the key is null if there is none. False: make one if there is none. True:
-- another one, and the old one stops.
create function public.calendar_link(p_club bigint, p_new boolean default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v text;
begin
  perform public.ready_or_stop();
  -- Held, so someone being removed at the same moment doesn't keep a link.
  perform 1 from public.club_members m where m.club_id = p_club and m.user_id = auth.uid() for share;
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  select f.key into v from public.club_feeds f where f.club_id = p_club and f.user_id = auth.uid();
  if p_new or (v is null and p_new is not null) then
    if not public.safety_try('life', 400) then
      return jsonb_build_object('ok', false, 'why', 'limit');
    end if;
    -- Two random ids, scrambled together: 256 bits, about 244 of them chance.
    v := rtrim(translate(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'base64'), '+/', '-_'), '=');
    insert into public.club_feeds as f (user_id, club_id, key) values (auth.uid(), p_club, v)
      on conflict (user_id, club_id) do update set key = case when p_new then excluded.key else f.key end, made_at = case when p_new then now() else f.made_at end
      returning f.key into v;
  end if;
  return jsonb_build_object('ok', true, 'key', v);
end;
$$;
-- Off is always allowed, whatever else is switched off.
create function public.stop_calendar_link(p_club bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  delete from public.club_feeds f where f.club_id = p_club and f.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;
-- As far ahead as a date can be saved, and what's coming before what's gone if there are ever too many.
-- For api/club-dates.js only: what, when and where, or null for a key that opens nothing now. A phone can't sign in, so whose key it
-- is stands in for that: still a member, their account open, the club running.
create function public.club_feed(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', c.name, 'days', coalesce((select jsonb_agg(jsonb_build_object('what', d.what, 'ref', d.ref, 'title', d.title, 'day', d.day, 'last_day', d.last_day, 'at', d.at, 'until', d.until, 'place', d.place) order by d.day, d.what, d.ref)
      from (select * from public.club_days(f.club_id, public.la_today() - 60, public.la_today() + 730) x order by x.day < public.la_today(), abs(x.day - public.la_today()) limit 1500) d), '[]'::jsonb))
    from public.club_feeds f join public.club_members m on m.club_id = f.club_id and m.user_id = f.user_id join public.profiles p on p.id = f.user_id and p.closed_at is null
      join public.clubs c on c.id = f.club_id and c.status = 'approved'
    where f.key = p_key and public.club_life_on();
$$;

-- ---------- leaving, taking it with you, and tidying ----------

-- Someone who leaves, or is removed: times still to come, their reminders there, and an order that hasn't closed.
create function public.on_member_gone_life()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.fundraiser_places p using public.club_fundraisers f where f.id = p.fundraiser_id and f.club_id = old.club_id and p.user_id = old.user_id and public.slot_from(f, p.slot) > now();
  delete from public.club_reminders r where r.user_id = old.user_id and exists (select 1 from public.club_thing(r.what, r.ref) t where t.club_id = old.club_id);
  delete from public.club_feeds f where f.club_id = old.club_id and f.user_id = old.user_id;
  delete from public.orders_sent s using public.club_orders o where o.id = s.order_id and o.club_id = old.club_id and s.user_id = old.user_id and o.closes_at > now();
  return null;
end;
$$;
create trigger on_member_gone_life after delete on public.club_members for each row execute function public.on_member_gone_life();

create function public.my_club_life()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'times', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'fundraiser', f.name, 'day', f.day, 'from', f.starts + make_interval(mins => f.each * p.slot), 'name_shown', p.shown) order by f.day, p.slot)
      from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id join public.clubs c on c.id = f.club_id where p.user_id = auth.uid()), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', h.what, 'day', h.day, 'minutes_asked', h.asked, 'minutes_approved', h.minutes, 'state', h.state, 'decided_at', h.decided_at, 'note', h.note) order by h.day, h.id)
      from public.club_hours h join public.clubs c on c.id = h.club_id where h.user_id = auth.uid()), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'sent_at', s.at, 'things', (select jsonb_agg(jsonb_build_object('side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by i.id)
        from public.order_choices k join public.order_items i on i.id = k.item_id where k.order_id = o.id and k.user_id = auth.uid())) order by s.at)
      from public.orders_sent s join public.club_orders o on o.id = s.order_id join public.clubs c on c.id = o.club_id where s.user_id = auth.uid()), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('about', t.title, 'rings_at', r.due_at) order by r.due_at) from public.club_reminders r cross join lateral public.club_thing(r.what, r.ref) t where r.user_id = auth.uid()), '[]'::jsonb),
    'calendar_links', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'made_at', f.made_at) order by f.made_at) from public.club_feeds f join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb));
end;
$$;

create function public.tidy_club_life()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  -- Sizes and who chose them, and the pictures: 90 days after an order closes. One never opened goes the same way.
  delete from public.club_orders o where o.closes_at < now() - interval '90 days';
  -- The name someone typed, 30 days after; the place itself, once its hours can't be asked for any more.
  update public.fundraiser_places p set shown = null from public.club_fundraisers f where f.id = p.fundraiser_id and p.shown is not null and f.day < today - 30;
  delete from public.club_fundraisers f where f.day < today - 400;
  -- Hours and quarters stay for their school year, and two months more.
  delete from public.club_hours h where public.school_year(h.day) < public.school_year(today - 60);
  delete from public.club_quarters q where q.year < public.school_year(today - 60);
  delete from public.club_dates d where coalesce(d.last_day, d.day) < today - 400;
  delete from public.club_reminders r where r.sent_at < now() - interval '30 days' or not exists (select 1 from public.club_thing(r.what, r.ref));
end;
$$;

-- ---------- who may call what ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('club_life_on', 'my_jobs', 'in_club_life', 'is_board', 'is_purchaser', 'la_at', 'day_words', 'minute_words',
      'school_year', 'clean_words', 'club_thing', 'history_kind', 'club_log', 'lead_at', 'move_reminders', 'my_reminders_on', 'club_days', 'slot_from', 'slots_in', 'places_open', 'message_card', 'stamp_cards', 'minutes_of', 'quarter_now', 'hours_to_look_at',
      'order_open', 'hold_order', 'on_member_gone_life', 'tidy_club_life', 'push_due_reminders', 'club_feed') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('set_jobs', 'set_team', 'club_life', 'club_calendar', 'club_date', 'save_club_date', 'remove_club_date',
      'set_reminder', 'club_fundraisers_list', 'fundraiser', 'save_fundraiser', 'end_fundraiser', 'take_time', 'free_time', 'post_fundraiser', 'my_hours', 'add_hours', 'take_back_hours', 'hours_waiting', 'decide_hours', 'set_quarter',
      'team_hours', 'club_orders_list', 'club_order', 'order_list', 'save_order', 'move_order', 'remove_order', 'save_order_item', 'remove_order_item', 'set_order_picture', 'order_picture', 'send_order', 'report_order', 'my_club_life', 'calendar_link', 'stop_calendar_link') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function public.my_club_life() to authenticated;
grant execute on function public.push_due_reminders() to service_role;
grant execute on function public.club_feed(text) to service_role;

do $do$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('tidy-club-life', '41 10 * * *', 'select public.tidy_club_life()')$cron$;
    exception when others then
      raise warning 'Clearing old orders and hours could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end $do$;
