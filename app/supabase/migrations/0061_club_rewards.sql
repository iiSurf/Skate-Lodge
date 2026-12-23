-- Club rewards (the owner, 2026-12-23; drawn in design/club-rewards.jpg and design/order-payments.jpg, approved the same day):
-- who came to a club's event, with XP and trophies for it; who ordered what and who has paid; an order cleared 14 days after it
-- closes; and a club whose members wear every set. Run after 0060.

-- ---------- tables ----------

-- One row for each thing someone came to. It stands on its own, so what it earned stays when the event itself is tidied away,
-- when its club goes, and when its skater leaves the club. ref is a club_dates or club_fundraisers id, as what says.
create table public.club_visits (
  user_id uuid not null references auth.users on delete cascade,
  what text not null check (what in ('date', 'fundraiser')),
  ref bigint not null,
  club_id bigint references public.clubs on delete set null,
  kind text not null check (kind in ('fundraiser', 'bonding', 'collegiate', 'practice', 'competition', 'other')),
  title text not null check (char_length(title) between 1 and 60),
  day date not null, -- its last day, so a long one never pays for days before someone was there
  by_user uuid references auth.users on delete set null,
  at timestamptz not null default now(),
  primary key (user_id, what, ref),
  check (by_user is distinct from user_id)
);
create index club_visits_thing on public.club_visits (what, ref);
create index club_visits_club on public.club_visits (club_id);
create index club_visits_by on public.club_visits (by_user);

-- What the purchaser says someone has paid: the amount then, so an order changed afterwards shows what is still owed. Only a
-- note: no bank or card details are ever asked for. Apart from orders_sent, which is written again each time an order is changed.
create table public.order_payments (
  order_id bigint not null references public.club_orders on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  cents integer not null check (cents between 1 and 100000000),
  by_user uuid references auth.users on delete set null,
  at timestamptz not null default now(),
  primary key (order_id, user_id)
);
create index order_payments_user on public.order_payments (user_id);
create index order_payments_by on public.order_payments (by_user);

-- A cleared order keeps its name, its day, and these two counts.
alter table public.club_orders add column cleared_at timestamptz, add column people integer, add column things integer;
-- What was still unpaid when the order was cleared.
alter table public.orders_sent add column due integer check (due > 0);
-- Only the owner sets this (owner_club_sets). Never worked out from a club's name, which anyone could type.
alter table public.clubs add column all_sets boolean not null default false;

do $$
declare t text;
begin
  foreach t in array array['club_visits', 'order_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- who came ----------

-- As in 0060. Who came goes with the hours, and who paid has a place of its own.

create or replace function public.history_kind(p_action text)
returns text language sql immutable set search_path = '' as $$
  select case when p_action like 'decided hours for %' or p_action like 'ticked who came to %' then 'hours'
    when p_action like 'marked % as paid for %' or p_action like 'took back that % paid for %' then 'paid'
    when p_action like 'changed how to pay for %' or p_action like 'put % on the executive board' or p_action like 'took % off the executive board' or p_action like 'made % a team purchaser' or p_action like 'stopped % being a team purchaser' then 'trust'
    else 'all' end;
$$;

-- Enough people for an event to count: four accounts that are open. Nobody checks clubs by hand for this.
create function public.club_counts(p_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club) >= 4;
$$;

-- The events that pay: one a day at most, the first one ticked, since the account opened and since any fresh start. fund and comp
-- say whether a fundraiser or a competition was among that day's.
create function public.paid_visits(p_uid uuid)
returns table (day date, what text, ref bigint, title text, fund boolean, comp boolean)
language sql stable security definer set search_path = '' as $$
  select distinct on (v.day) v.day, v.what, v.ref, v.title, bool_or(v.kind = 'fundraiser') over (partition by v.day), bool_or(v.kind = 'competition') over (partition by v.day)
  from public.club_visits v join public.profiles p on p.id = v.user_id
  where v.user_id = p_uid and v.day >= (p.created_at at time zone 'America/Los_Angeles')::date
    and v.at > coalesce((select f.at from public.fresh_starts f where f.user_id = p_uid), '-infinity')
  order by v.day, v.at, v.what, v.ref;
$$;

-- For the page of an event that is over: the caller's own part, and for the board of a calendar date, the list to tick. A
-- fundraiser's own list is its hours. A registration deadline is nothing to come to.
create function public.event_came(p_what text, p_ref bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  d public.club_dates;
  v_club bigint;
  last date;
begin
  perform public.ready_or_stop();
  if p_what = 'date' then
    select * into d from public.club_dates x where x.id = p_ref;
    v_club := d.club_id; last := coalesce(d.last_day, d.day);
  else
    select f.club_id, f.day into v_club, last from public.club_fundraisers f where p_what = 'fundraiser' and f.id = p_ref;
  end if;
  if v_club is null or not public.in_club_life(v_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true,
    'mine', (select jsonb_build_object('xp', case when exists (select 1 from public.paid_visits(me) e where e.what = v.what and e.ref = v.ref) then 40 else 0 end,
        'events', (select count(*) from public.paid_visits(me)), 'day', v.day,
        'other', exists (select 1 from public.paid_visits(me) e where e.day = v.day and (e.what, e.ref) <> (v.what, v.ref)))
      from public.club_visits v where v.user_id = me and v.what = p_what and v.ref = p_ref))
    || case when p_what = 'date' and d.kind <> 'registration' and last < public.la_today() and public.is_board(v_club) then jsonb_build_object(
      'small', not public.club_counts(v_club), 'until', last + 14, 'can_tick', last >= public.la_today() - 14,
      -- Someone either side of a block isn't named; anyone else on the board can tick them.
      'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', p.id = me,
          'came', exists (select 1 from public.club_visits v where v.user_id = p.id and v.what = 'date' and v.ref = p_ref)) order by p.username)
        from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
        where m.club_id = v_club and (m.since at time zone 'America/Los_Angeles')::date <= last and (p.id = me or not public.is_blocked_between(me, p.id))), '[]'::jsonb))
      else '{}'::jsonb end;
end;
$$;

-- p_changes: { "username": true or false }, only the ones changed, so two people ticking at once don't undo each other. Nobody
-- ticks themself, the president included. All of them, or none.
create function public.save_came(p_id bigint, p_changes jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  d public.club_dates;
  last date;
  c record;
  who uuid;
  names text[] := '{}';
  n integer;
begin
  perform public.ready_or_stop();
  select * into d from public.club_dates x where x.id = p_id;
  perform 1 from public.clubs k where k.id = d.club_id for no key update;
  if d.id is null or not public.is_board(d.club_id) or jsonb_typeof(p_changes) is distinct from 'object' then
    return jsonb_build_object('ok', false);
  end if;
  -- Held, so its day can't move and it can't be removed in the middle of this.
  select * into d from public.club_dates x where x.id = p_id for update;
  if not found or d.kind = 'registration' then
    return jsonb_build_object('ok', false);
  end if;
  last := coalesce(d.last_day, d.day);
  if last >= public.la_today() then
    return jsonb_build_object('ok', false, 'why', 'early');
  elsif last < public.la_today() - 14 then
    return jsonb_build_object('ok', false, 'why', 'late');
  elsif not public.club_counts(d.club_id) then
    return jsonb_build_object('ok', false, 'why', 'small');
  end if;
  if (select count(*) from jsonb_object_keys(p_changes)) not between 1 and 500 or not public.safety_try('approve', 300) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  begin
    for c in select e.key, e.value from jsonb_each(p_changes) e order by e.key loop
      if jsonb_typeof(c.value) <> 'boolean' then
        raise exception 'gone' using errcode = 'SL001';
      end if;
      who := public.account_of(c.key);
      if who = me then
        raise exception 'themself' using errcode = 'SL001';
      end if;
      if who is null or public.is_blocked_between(me, who)
         or not exists (select 1 from public.club_members m where m.club_id = d.club_id and m.user_id = who and (m.since at time zone 'America/Los_Angeles')::date <= last) then
        raise exception 'gone' using errcode = 'SL001';
      end if;
      if c.value::boolean then
        insert into public.club_visits (user_id, what, ref, club_id, kind, title, day, by_user) values (who, 'date', d.id, d.club_id, d.kind, d.title, last, me) on conflict do nothing;
      else
        delete from public.club_visits v where v.user_id = who and v.what = 'date' and v.ref = d.id;
      end if;
      get diagnostics n = row_count;
      if n > 0 then
        names := names || (public.name_of(who) || case when c.value::boolean then '' else ' (no)' end);
      end if;
      if cardinality(names) = 6 then
        perform public.club_log(d.club_id, 'ticked who came to ' || left(d.title, 30) || ': ' || array_to_string(names, ', '));
        names := '{}';
      end if;
    end loop;
    if cardinality(names) > 0 then
      perform public.club_log(d.club_id, 'ticked who came to ' || left(d.title, 30) || ': ' || array_to_string(names, ', '));
    end if;
  exception when sqlstate 'SL001' then
    return jsonb_build_object('ok', false, 'why', sqlerrm);
  end;
  return jsonb_build_object('ok', true, 'n', (select count(*) from public.club_visits v where v.what = 'date' and v.ref = d.id));
end;
$$;

-- At a fundraiser, the times the board approves say who came. Turned down again, it goes. Hours tidied away later change nothing.
create function public.on_hours_came()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select 1 from public.club_hours h where h.fundraiser_id = new.fundraiser_id and h.user_id = new.user_id and h.state = 'yes') then
    insert into public.club_visits (user_id, what, ref, club_id, kind, title, day, by_user)
      select new.user_id, 'fundraiser', f.id, f.club_id, 'fundraiser', f.name, f.day, new.decided_by from public.club_fundraisers f
      where f.id = new.fundraiser_id and public.club_counts(f.club_id) on conflict do nothing;
  else
    delete from public.club_visits v where v.user_id = new.user_id and v.what = 'fundraiser' and v.ref = new.fundraiser_id;
  end if;
  return null;
end;
$$;
create trigger on_hours_came after insert or update of state on public.club_hours for each row when (new.fundraiser_id is not null) execute function public.on_hours_came();
-- The hours already approved, from when they were, so a fresh start since then stays fresh.
insert into public.club_visits (user_id, what, ref, club_id, kind, title, day, by_user, at)
  select distinct on (h.user_id, f.id) h.user_id, 'fundraiser', f.id, f.club_id, 'fundraiser', f.name, f.day, h.decided_by, coalesce(h.decided_at, h.made_at)
  from public.club_hours h join public.club_fundraisers f on f.id = h.fundraiser_id where h.state = 'yes' and public.club_counts(f.club_id) order by h.user_id, f.id, h.id
  on conflict do nothing;

-- As in 0060. Once someone is ticked, its days and kind stay as they are; a new name reaches the ticks too.

create or replace function public.save_club_date(p_club bigint, p_id bigint, p_kind text, p_title text, p_day date, p_last date, p_at time, p_place text, p_details text)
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
    if exists (select 1 from public.club_visits v where v.what = 'date' and v.ref = p_id) then
      if (p_kind, p_day, nullif(p_last, p_day)) is distinct from (was.kind, was.day, was.last_day) then
        return jsonb_build_object('ok', false, 'why', 'ticked');
      end if;
      update public.club_visits v set title = v_title where v.what = 'date' and v.ref = p_id;
    end if;
    update public.club_dates d set kind = p_kind, title = v_title, day = p_day, last_day = nullif(p_last, p_day), at = p_at, place = public.clean_line(v_place, 80), details = public.clean_words(v_details, 500) where d.id = p_id;
    perform public.move_reminders('date', p_id, was.day, was.at);
  end if;
  perform public.club_log(p_club, case when p_id is null then 'added ' else 'changed ' end || v_title || ' on the calendar');
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- As in 0060. Taken off within the 14 days, its ticks go too: it was put there by mistake. Later, what was earned stays.

create or replace function public.remove_club_date(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  d record;
begin
  perform public.ready_or_stop();
  select x.club_id, x.title, coalesce(x.last_day, x.day) as last into d from public.club_dates x where x.id = p_id;
  perform 1 from public.clubs c where c.id = d.club_id for no key update;
  if d.club_id is null or public.my_role(d.club_id) is distinct from 'admin' or not public.in_club_life(d.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.club_dates x where x.id = p_id;
  if d.last >= public.la_today() - 14 then
    delete from public.club_visits v where v.what = 'date' and v.ref = p_id;
  end if;
  delete from public.club_reminders r where r.what = 'date' and r.ref = p_id;
  perform public.club_log(d.club_id, 'took ' || d.title || ' off the calendar');
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- XP and trophies ----------

-- As in 0022, with 40 XP for a day with a club event.

create or replace function public.xp_items(p_uid uuid)
returns setof public.xp_item
language sql
stable
security definer
set search_path = ''
as $$
  with prof as (
    select (p.created_at at time zone 'America/Los_Angeles')::date as start_day from public.profiles p where p.id = p_uid
  ),
  sess as (
    select s.id, s.date, s.minutes, s.checked_in, s.first_synced_at,
      (s.date >= (select start_day from prof)
        and s.first_synced_at is not null
        and s.first_synced_at < public.window_end(s.date)
        and s.date <= (s.first_synced_at at time zone 'America/Los_Angeles')::date + 1
        and not exists (select 1 from public.late_sessions l where l.user_id = p_uid and l.session_id = s.id)) as eligible
    from public.practice_sessions s where s.user_id = p_uid
  ),
  ent as (
    select e.session_id, e.skill_id, e.stars::integer as stars, coalesce(e.landed, 0)::integer as landed,
      (coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0))::integer as tries,
      e.target_landed::integer as target_landed, e.target_of::integer as target_of, e.target_stars::integer as target_stars
    from public.practice_entries e join sess s on s.id = e.session_id
    where e.user_id = p_uid
  ),
  per_skill as (
    select en.session_id, en.skill_id, max(en.stars) as stars, sum(en.landed) as landed, s.date, s.first_synced_at
    from ent en join sess s on s.id = en.session_id group by en.session_id, en.skill_id, s.date, s.first_synced_at
  ),
  hist as (
    select p.*, max(p.stars) over w as best_before
    from per_skill p
    window w as (partition by p.skill_id order by p.date, p.first_synced_at, p.session_id rows between unbounded preceding and 1 preceding)
  ),
  -- Every landing, from both places, keyed by the jump it is; the first per jump is the one that pays.
  landings as (
    select coalesce(public.jump_of(p.skill_id) || ':1', 'skill:' || p.skill_id) as key, p.first_synced_at as at, 0 as src, p.session_id as ref
    from per_skill p where p.landed > 0
    union all
    select r.jump || ':' || r.level, r.first_synced_at, 1, r.id
    from public.jump_results r where r.user_id = p_uid and r.outcome = 'landed' and r.jump <> 'other'
      and not exists (select 1 from public.late_jumps lj where lj.user_id = p_uid and lj.jump_id = r.id) -- (second look, 2026-12-05)
  ),
  first_landings as (
    select distinct on (l.key) l.key, l.src, l.ref from landings l order by l.key, l.at nulls last, l.src, l.ref
  ),
  bests as (
    select h.session_id,
      count(*) filter (where h.stars > 0 and coalesce(h.best_before, 0) > 0 and h.stars > h.best_before) as pbs,
      count(*) filter (where h.stars >= 4 and coalesce(h.best_before, 0) < 4) as solids
    from hist h group by h.session_id
  ),
  firsts as (
    select f.ref as session_id, count(*) as firsts from first_landings f where f.src = 0 group by f.ref
  ),
  lines as (
    select en.session_id,
      count(distinct en.skill_id) filter (where en.tries > 0 or en.stars > 0) as practiced,
      count(*) filter (where (en.target_of is not null and en.tries > 0 and en.landed >= en.target_landed and en.landed * en.target_of >= en.target_landed * en.tries)
                          or (en.target_stars is not null and en.stars > 0 and en.stars >= en.target_stars)) as targets,
      sum(en.landed) as landed, sum(en.tries) as tries
    from ent en group by en.session_id
  ),
  sx as (
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins, greatest(s.minutes, 0) as on_ice,
      exists (select 1 from public.reported_sessions rs where rs.user_id = p_uid and rs.session_id = s.id) as reported,
      coalesce(l.practiced, 0) as practiced, coalesce(l.targets, 0) as targets, coalesce(b.pbs, 0) as pbs,
      coalesce(b.solids, 0) as solids, coalesce(f.firsts, 0) as firsts, coalesce(l.landed, 0) as landed, coalesce(l.tries, 0) as tries
    from sess s left join lines l on l.session_id = s.id left join bests b on b.session_id = s.id left join firsts f on f.session_id = s.id
  ),
  jx as (
    -- (second look, 2026-12-05)
    select r.id, (coalesce(r.filmed_at, r.first_synced_at, r.saved_at) at time zone 'America/Los_Angeles')::date as day, r.first_synced_at,
      exists (select 1 from public.late_jumps lj where lj.user_id = p_uid and lj.jump_id = r.id) as late,
      exists (select 1 from first_landings f where f.src = 1 and f.ref = r.id) as first
    from public.jump_results r where r.user_id = p_uid
  )
  select (sx.date, 'session', sx.id,
    round((20 + sx.mins + 5 * sx.practiced + 10 * sx.targets + 10 * sx.pbs + 25 * sx.solids + 50 * sx.firsts) * (case when sx.checked_in then 1.5 else 1 end))::integer
      + (case when sx.reported then 5 else 0 end),
    jsonb_build_object('minutes', sx.mins, 'on_ice', sx.on_ice, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
      'firsts', sx.firsts, 'landed', sx.landed, 'tries', sx.tries, 'checked_in', sx.checked_in, 'reported', sx.reported),
    sx.eligible)::public.xp_item
  from sx
  union all
  select (jx.day, 'jump', jx.id, 5 + (case when jx.first then 50 else 0 end), jsonb_build_object('first_landed', jx.first),
    jx.day >= (select start_day from prof) and jx.first_synced_at is not null
      and jx.first_synced_at < public.window_end(jx.day)
      and jx.day <= (jx.first_synced_at at time zone 'America/Los_Angeles')::date + 1
      and not jx.late)::public.xp_item -- (second look, 2026-12-05)
  from jx
  union all
  select (t.first_visit, 'stamp', t.rink_id, 40, '{}'::jsonb, t.first_visit >= (select start_day from prof))::public.xp_item
  from public.rink_stamps t where t.user_id = p_uid
  union all
  select (e.day, 'event', e.what || ':' || e.ref, 40, jsonb_build_object('fund', e.fund, 'comp', e.comp), true)::public.xp_item
  from public.paid_visits(p_uid) e;
$$;

-- As in 0046. A Fresh Ice day doubles practice, not a club event.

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
           select i.day, 'session:' || i.ref as ref, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer as minutes, 1 as ice from unnest(p_items) i where i.kind = 'session' and i.eligible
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
    -- A Fresh Ice day doubles that day's practice, not a new rink's stamp (sweep 08-b) or a club event.
    select x.day, (case when x.day = any(fresh) then least(2 * cap, sum(x.xp)) else least(cap, sum(x.xp)) end)::integer as xp
    from (select i.day, i.xp * (case when i.day = any(fresh) and i.kind not in ('stamp', 'event') then 2 else 1 end) as xp from unnest(p_items) i where i.eligible
          union all select r, 30 * (case when r = any(fresh) then 2 else 1 end) from unnest(ring_days) r) x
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

-- As in 0046. A club event isn't doubled here either, so a receipt says the day's limit was reached only when it was.

create or replace function public.my_progress(p_session text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cap constant integer := 300;
  items public.xp_item[];
  without_items public.xp_item[];
  st jsonb;
  st0 jsonb;
  s public.xp_item;
  wk text;
  day_cap integer;
  raw integer;
  hw integer;
  sess jsonb := null;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  items := public.all_items(uid);
  st := public.progress_state(uid, items);
  if p_session is not null then
    select i.* into s from unnest(items) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      -- Everything as it would be without this session: its own item gone, and the homework worked out without it.
      without_items := array(select i from unnest(items) i where i.kind not in ('session', 'homework') or (i.kind = 'session' and i.ref <> s.ref))
        || array(select (d.done_day, 'homework', d.id::text, 15, jsonb_build_object('skill', h.skill_id), true)::public.xp_item
                 from public.homework_met(uid, s.ref) d join public.homework h on h.id = d.id);
      st0 := public.progress_state(uid, without_items);
      hw := (select count(*) from unnest(items) i where i.kind = 'homework') - (select count(*) from unnest(without_items) i where i.kind = 'homework');
      wk := date_trunc('week', s.day)::date::text;
      day_cap := case when exists (select 1 from public.fresh_ice_days f where f.user_id = uid and f.day = s.day) then 2 * cap else cap end;
      -- Doubled like progress_state: practice only, never a stamp (sweep 08-b) or a club event.
      select coalesce(sum(x.xp), 0)::integer into raw
      from (select i.xp * (case when day_cap > cap and i.kind not in ('stamp', 'event') then 2 else 1 end) as xp from unnest(items) i where i.eligible and i.day = s.day
            union all select 30 * (day_cap / cap) from jsonb_array_elements_text(st -> 'ring_days') r(v) where r.v::date = s.day) x;
      sess := jsonb_build_object('xp', s.xp, 'eligible', s.eligible, 'parts', s.parts, 'day', s.day,
        'added', case when s.eligible then greatest(0, (st ->> 'total')::integer - coalesce((st0 ->> 'total')::integer, 0)) else 0 end,
        'capped', s.eligible and raw > day_cap,
        'cap', day_cap, 'today', s.day = (now() at time zone 'America/Los_Angeles')::date, 'fresh', day_cap > cap,
        'homework', case when s.eligible then greatest(0, hw) else 0 end,
        'ring_closed', s.eligible
          and coalesce((st -> 'counts' -> wk ->> 0)::integer >= (st -> 'counts' -> wk ->> 1)::integer, false)
          and coalesce((st0 -> 'counts' -> wk ->> 0)::integer < (st0 -> 'counts' -> wk ->> 1)::integer, false));
    end if;
  end if;
  return (st - 'ring_days' - 'closers' - 'days' - 'marks' - 'best' - 'counts') || jsonb_build_object('session', sess);
end;
$$;

-- As in 0021, with the six for a club.

create or replace function public.badges_for(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with start as (select (p.created_at at time zone 'America/Los_Angeles')::date as d from public.profiles p where p.id = p_uid),
  ev(metric, day, amount) as (
    select 'sessions', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'minutes', i.day, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'long90', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer >= 90
    union all select 'landed', i.day, (i.parts ->> 'landed')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, (i.parts ->> 'firsts')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible and (i.parts ->> 'first_landed')::boolean
    union all select 'solids', i.day, (i.parts ->> 'solids')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'pbs', i.day, (i.parts ->> 'pbs')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'jumplab', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible
    union all select 'stamps', i.day, 1 from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'reports', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce((i.parts ->> 'reported')::boolean, false)
    union all select 'events', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible
    union all select 'funds', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible and (i.parts ->> 'fund')::boolean
    union all select 'comps', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible and (i.parts ->> 'comp')::boolean
    union all select 'challenges', i.day, 1 from unnest(p_items) i where i.kind = 'challenge'
    union all select 'office', o.day, 1 from public.office_logs o, start where o.user_id = p_uid and o.kind <> 'rest' and o.day >= start.d
    union all select 'keeper', (c.live_at at time zone 'America/Los_Angeles')::date, 1 from public.session_changes c
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong' and c.how in ('skaters', 'coach')
    union all select 'streak' || m.key, m.value::date, m.key::integer from jsonb_each_text(coalesce(p_state -> 'marks', '{}'::jsonb)) m
  ),
  daily as (select e.metric, e.day, sum(e.amount) as amount from ev e where e.amount > 0 group by e.metric, e.day),
  cum as (select d.metric, d.day, sum(d.amount) over (partition by d.metric order by d.day rows unbounded preceding) as total from daily d),
  defs(n, id, grp, name, text, metric, goal) as (values
    (-5, 'club-1', 'With your club', 'First club event', 'Come to a club event.', 'events', 1),
    (-4, 'club-5', 'With your club', 'Team regular', 'Come to club events on 5 days.', 'events', 5),
    (-3, 'club-10', 'With your club', 'Always there', 'Come to club events on 10 days.', 'events', 10),
    (-2, 'fund-1', 'With your club', 'First fundraiser', 'Help at a fundraiser.', 'funds', 1),
    (-1, 'fund-5', 'With your club', 'Helping hands', 'Help at fundraisers on 5 days.', 'funds', 5),
    (0, 'comp-1', 'With your club', 'Team colours', 'Be at a competition with your club.', 'comps', 1),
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
    (22, 'streak-2', 'Rinks and habits', 'Two weeks running', 'Close your goal ring 2 weeks in a row.', 'streak2', 2),
    (23, 'streak-4', 'Rinks and habits', 'A month of habit', 'Close your goal ring 4 weeks in a row.', 'streak4', 4),
    (24, 'challenge-5', 'Rinks and habits', 'Challenge accepted', 'Finish 5 weekly challenges.', 'challenges', 5),
    (25, 'keeper-1', 'Rinks and habits', 'Rink Keeper', 'A schedule change of yours went live.', 'keeper', 1),
    (26, 'keeper-10', 'Rinks and habits', 'Rink Keeper 10', '10 schedule changes of yours went live.', 'keeper', 10),
    (27, 'keeper-50', 'Rinks and habits', 'Rink Keeper 50', '50 schedule changes of yours went live.', 'keeper', 50))
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'group', f.grp, 'name', f.name, 'text', f.text, 'goal', f.goal,
      'progress', least(f.goal, case when f.metric in ('streak2', 'streak4') then coalesce((p_state ->> 'best')::integer, 0)
        else coalesce((select max(c.total) from cum c where c.metric = f.metric), 0) end),
      'earned', (select min(c.day) from cum c where c.metric = f.metric and c.total >= f.goal)) order by f.n), '[]'::jsonb)
  from defs f;
$$;

-- As in 0060, and a line for each event someone came to.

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
    union all select 'came:' || v.what || ':' || v.ref, 'came', 'You were there: ' || v.title,
      case when exists (select 1 from unnest(items) i where i.kind = 'event' and i.ref = v.what || ':' || v.ref) then '40 XP' else 'Thanks for coming' end, (v.at at time zone 'America/Los_Angeles')::date
      from public.club_visits v where v.user_id = p_uid and v.at > coalesce((select f.at from public.fresh_starts f where f.user_id = p_uid), '-infinity')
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

-- ---------- team orders: who paid, and clearing ----------

-- The day a closed order is cleared, early that morning.
create function public.order_clears(o public.club_orders)
returns date language sql stable set search_path = '' as $$ select (o.closes_at at time zone 'America/Los_Angeles')::date + 14 where o.opened_at is not null and o.closes_at <= now() and o.cleared_at is null; $$;
create function public.order_total(p_order bigint, p_uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(i.cents), 0)::integer from public.order_choices k join public.order_items i on i.id = k.item_id where k.order_id = p_order and k.user_id = p_uid;
$$;

-- As in 0060. A cleared order can't be changed.

create or replace function public.hold_order(p_order bigint)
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
  select * into o from public.club_orders x where x.id = p_order and x.cleared_at is null for no key update;
  if not found then
    return null;
  end if;
  return o;
end;
$$;

create or replace function public.club_orders_list(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  boss boolean := public.is_purchaser(p_club);
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_run', boss, 'list', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'closes', o.closes_at, 'open', public.order_open(o), 'draft', o.opened_at is null,
      'things', (select count(*) from public.order_items i where i.order_id = o.id), 'sent', exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = auth.uid()),
      'cleared', o.cleared_at is not null, 'people', o.people, 'count', o.things) order by public.order_open(o) desc, o.closes_at desc)
    from public.club_orders o where o.id in (select k.id from public.club_orders k where k.club_id = p_club and (k.opened_at is not null or boss) order by k.closes_at desc limit 150)), '[]'::jsonb));
end;
$$;

create or replace function public.club_order(p_id bigint)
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
    'pictures', public.club_checked(o.club_id), 'can_report', o.cleared_at is null and o.opened_at is not null and coalesce(o.pay_by, o.made_by) <> me, 'remind', public.my_reminders_on('order', o.id),
    'cleared', o.cleared_at, 'clears', public.order_clears(o), 'all', o.people, 'count', o.things, 'due', (select s.due from public.orders_sent s where s.order_id = o.id and s.user_id = me),
    'paid', (select jsonb_build_object('cents', y.cents, 'by', public.name_of(y.by_user), 'at', y.at) from public.order_payments y where y.order_id = o.id and y.user_id = me),
    'pay', o.pay, 'pay_by', public.name_of(o.pay_by), 'pay_job', (select case when m.role = 'admin' then 'president' when m.purchaser then 'team purchaser' end from public.club_members m where m.club_id = o.club_id and m.user_id = o.pay_by), 'pay_at', o.pay_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'side', i.side, 'name', i.name, 'cents', i.cents, 'sizes', to_jsonb(i.sizes), 'photo', i.photo_at) order by i.id) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'sent', (select s.at from public.orders_sent s where s.order_id = o.id and s.user_id = me),
    'mine', coalesce((select jsonb_object_agg(k.item_id, k.size) from public.order_choices k where k.order_id = o.id and k.user_id = me), '{}'::jsonb))
    || case when boss then jsonb_build_object('people', (select count(*) from public.orders_sent s where s.order_id = o.id), 'members', (select count(*) from public.club_members m where m.club_id = o.club_id),
      'counts', coalesce((select jsonb_object_agg(z.item_id, z.sizes) from (select y.item_id, jsonb_object_agg(y.size, y.n) as sizes from (select k.item_id, k.size, count(*) n from public.order_choices k where k.order_id = o.id group by 1, 2) y group by 1) z), '{}'::jsonb))
      else '{}'::jsonb end;
end;
$$;

-- As in 0060, with what each person owes and has paid. After clearing: only who still owes.

create or replace function public.order_list(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  select * into o from public.club_orders x where x.id = p_id;
  if not found or not public.is_purchaser(o.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'name', o.name, 'cleared', o.cleared_at is not null,
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'total', case when o.cleared_at is null then public.order_total(o.id, w.user_id) else w.due end, 'paid', y.cents, 'by', public.name_of(y.by_user), 'at', y.at) order by p.username)
      from (select s.user_id, s.due from public.orders_sent s where s.order_id = o.id and (o.cleared_at is null or s.due is not null)
        union select z.user_id, null from public.order_payments z where z.order_id = o.id and not exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = z.user_id)) w
      join public.profiles p on p.id = w.user_id left join public.order_payments y on y.order_id = o.id and y.user_id = w.user_id), '[]'::jsonb),
    'list', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'username', p.username, 'side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by p.username, i.id)
    from public.order_choices k join public.order_items i on i.id = k.item_id join public.profiles p on p.id = k.user_id where k.order_id = p_id), '[]'::jsonb));
end;
$$;

create or replace function public.save_order(p_club bigint, p_id bigint, p_name text, p_closes timestamptz, p_pay text, p_open boolean default false)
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
  if not public.safety_try('order', 150) or (p_id is null and (select count(*) from public.club_orders x where x.club_id = p_club and x.cleared_at is null) >= 40) then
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
  select * into o from public.club_orders x where x.id = p_id and x.club_id = p_club and x.cleared_at is null for no key update;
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

-- The purchaser or president notes that someone has paid, or takes it back. p_total: what the screen said they owe in all, so an
-- order changed in the meantime is never marked paid unseen. After clearing it can only be marked paid, and then the name goes.
create function public.set_paid(p_id bigint, p_username text, p_paid boolean, p_total integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
  who uuid;
  v_total integer;
begin
  perform public.ready_or_stop();
  select * into o from public.club_orders x where x.id = p_id;
  perform 1 from public.clubs c where c.id = o.club_id for no key update;
  if o.id is null or not public.is_purchaser(o.club_id) or p_paid is null or p_total is null then
    return jsonb_build_object('ok', false);
  end if;
  -- Held: nobody's order changes, and it isn't cleared, in the middle of this.
  select * into o from public.club_orders x where x.id = p_id for update;
  if not found or o.opened_at is null then
    return jsonb_build_object('ok', false);
  end if;
  select p.id into who from public.profiles p where p.username = p_username and (exists (select 1 from public.orders_sent s where s.order_id = p_id and s.user_id = p.id) or exists (select 1 from public.order_payments y where y.order_id = p_id and y.user_id = p.id));
  if who is null then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  if not public.safety_try('approve', 300) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if o.cleared_at is not null then
    update public.orders_sent s set due = null where s.order_id = p_id and s.user_id = who and p_paid and s.due = p_total;
    if not found then
      return jsonb_build_object('ok', false, 'why', 'gone');
    end if;
  elsif p_paid then
    v_total := public.order_total(p_id, who);
    if v_total <> p_total or v_total = 0 then
      return jsonb_build_object('ok', false, 'why', 'gone');
    end if;
    insert into public.order_payments (order_id, user_id, cents, by_user) values (p_id, who, v_total, auth.uid())
      on conflict (order_id, user_id) do update set cents = excluded.cents, by_user = excluded.by_user, at = now();
  else
    delete from public.order_payments y where y.order_id = p_id and y.user_id = who;
    if not found then
      return jsonb_build_object('ok', false, 'why', 'gone');
    end if;
  end if;
  perform public.club_log(o.club_id, case when p_paid then 'marked ' || public.name_of(who) || ' as paid for ' else 'took back that ' || public.name_of(who) || ' paid for ' end || o.name);
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0060, with payments and club events.

create or replace function public.my_club_life()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'times', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'fundraiser', f.name, 'day', f.day, 'from', f.starts + make_interval(mins => f.each * p.slot), 'name_shown', p.shown) order by f.day, p.slot)
      from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id join public.clubs c on c.id = f.club_id where p.user_id = auth.uid()), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', h.what, 'day', h.day, 'minutes_asked', h.asked, 'minutes_approved', h.minutes, 'state', h.state, 'decided_at', h.decided_at, 'note', h.note) order by h.day, h.id)
      from public.club_hours h join public.clubs c on c.id = h.club_id where h.user_id = auth.uid()), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'sent_at', s.at, 'still_to_pay_when_cleared', s.due, 'things', (select jsonb_agg(jsonb_build_object('side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by i.id)
        from public.order_choices k join public.order_items i on i.id = k.item_id where k.order_id = o.id and k.user_id = auth.uid())) order by s.at)
      from public.orders_sent s join public.club_orders o on o.id = s.order_id join public.clubs c on c.id = o.club_id where s.user_id = auth.uid()), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'cents', y.cents, 'marked_at', y.at) order by y.at)
      from public.order_payments y join public.club_orders o on o.id = y.order_id join public.clubs c on c.id = o.club_id where y.user_id = auth.uid()), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', v.title, 'kind', v.kind, 'day', v.day, 'ticked_at', v.at) order by v.day, v.at)
      from public.club_visits v left join public.clubs c on c.id = v.club_id where v.user_id = auth.uid()), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('about', t.title, 'rings_at', r.due_at) order by r.due_at) from public.club_reminders r cross join lateral public.club_thing(r.what, r.ref) t where r.user_id = auth.uid()), '[]'::jsonb),
    'calendar_links', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'made_at', f.made_at) order by f.made_at) from public.club_feeds f join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb));
end;
$$;

-- As in 0060, but an order is cleared 14 days after it closes (the owner, 2026-12-23), and a short record of it stays. Moving the
-- closing day starts the 14 days again.

create or replace function public.tidy_club_life()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
  v_id bigint;
  o public.club_orders;
begin
  for v_id in select x.id from public.club_orders x where public.order_clears(x) <= today order by x.id loop
    -- Looked at again once it's held: someone may have just given it more time.
    select * into o from public.club_orders x where x.id = v_id and public.order_clears(x) <= today for update;
    continue when not found;
    update public.club_orders x set cleared_at = now(), people = (select count(*) from public.orders_sent s where s.order_id = v_id), things = (select count(*) from public.order_choices k where k.order_id = v_id),
      pay = null, pay_by = null, pay_at = null where x.id = v_id;
    update public.orders_sent s set due = nullif(greatest(public.order_total(v_id, s.user_id) - coalesce((select y.cents from public.order_payments y where y.order_id = v_id and y.user_id = s.user_id), 0), 0), 0) where s.order_id = v_id;
    delete from public.order_payments y where y.order_id = v_id;
    delete from public.order_items i where i.order_id = v_id; -- the pictures and everyone's choices go with them
    delete from public.club_reminders r where r.what = 'order' and r.ref = v_id;
  end loop;
  -- Who ordered, and who still owes: 90 days after it closed. An order never opened goes altogether then.
  delete from public.orders_sent s using public.club_orders x where x.id = s.order_id and x.cleared_at is not null and x.closes_at < now() - interval '90 days';
  delete from public.club_orders x where x.opened_at is null and x.closes_at < now() - interval '90 days';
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

-- ---------- a club whose members wear every set ----------

-- The name of a club that opens every set to this skater, or null.
create function public.sets_from(p_uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select c.name from public.club_members m join public.clubs c on c.id = m.club_id and c.all_sets and c.status = 'approved' where m.user_id = p_uid order by c.id limit 1;
$$;
-- As in 0053, or for a member of such a club at any level.

create or replace function public.wear_set(p_set text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  need integer := public.set_level(p_set);
begin
  perform public.ready_or_stop();
  -- Not while start_fresh() is clearing: the old level could be read here and the set written after it.
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  if p_set is not null then
    if need is null then
      return jsonb_build_object('ok', false, 'why', 'That set isn''t in the wardrobe.');
    end if;
    -- Held, so a set isn't put on beside being taken out of the club.
    perform 1 from public.club_members m where m.user_id = me for share;
    if public.sets_from(me) is null and (public.progress_state(me, public.all_items(me)) ->> 'level')::integer < need then
      return jsonb_build_object('ok', false, 'why', 'That set unlocks at level ' || need || '.');
    end if;
  end if;
  update public.profiles set wearing = p_set where id = me;
  return jsonb_build_object('ok', true, 'wearing', p_set);
end;
$$;

create or replace function public.my_outfit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select jsonb_build_object('outfit', p.outfit, 'name', p.skater_name, 'wearing', p.wearing, 'sets_from', public.sets_from(p.id)) from public.profiles p where p.id = auth.uid());
end;
$$;

-- Takes off a set the skater's own level hasn't unlocked, once no club opens it to them.
create function public.sets_off(p_uid uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v text := (select p.wearing from public.profiles p where p.id = p_uid);
begin
  if v is not null and public.sets_from(p_uid) is null and (public.progress_state(p_uid, public.all_items(p_uid)) ->> 'level')::integer < public.set_level(v) then
    update public.profiles p set wearing = null where p.id = p_uid;
  end if;
end;
$$;
create function public.on_member_gone_sets()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  -- The club's row is already gone when the whole club is deleted.
  if not exists (select 1 from public.clubs c where c.id = old.club_id and not c.all_sets) then
    perform public.sets_off(old.user_id);
  end if;
  return null;
end;
$$;
create trigger on_member_gone_sets after delete on public.club_members for each row execute function public.on_member_gone_sets();

create function public.owner_club_sets(p_club bigint, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.owner_check();
  if p_on is null or not exists (select 1 from public.clubs c where c.id = p_club and (c.status = 'approved' or (c.status = 'paused' and not p_on))) then
    return jsonb_build_object('ok', false);
  end if;
  -- Held, as wear_set holds its own: a set put on at this moment is seen below, or refused.
  perform 1 from public.club_members m where m.club_id = p_club order by m.user_id for update;
  update public.clubs c set all_sets = p_on where c.id = p_club and c.all_sets <> p_on;
  if found then
    if not p_on then
      perform public.sets_off(m.user_id) from public.club_members m where m.club_id = p_club;
    end if;
    insert into public.club_history (club_id, actor, action) values (p_club, 'Skate Lodge', case when p_on then 'opened every set in the wardrobe to members' else 'set the wardrobe to unlock by level' end);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.owner_clubs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'open_small', c.open_small, 'all_sets', c.all_sets,
      'checked', c.checked_at is not null, 'paused', c.status = 'paused', 'page', c.page, 'at', c.asked_at, 'by', public.name_of(c.asked_by),
      'waiting', (select count(*) from public.club_waits w where w.club_id = c.id),
      'members', (select count(*) from public.club_members m where m.club_id = c.id),
      'president', (select public.name_of(m.user_id) from public.club_members m where m.club_id = c.id and m.role = 'admin')) order by lower(c.name), c.id)
    from public.clubs c where c.status in ('approved', 'paused')), '[]'::jsonb);
end;
$$;

-- ---------- who may call what ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('club_counts', 'paid_visits', 'on_hours_came', 'order_clears', 'order_total', 'sets_from', 'sets_off', 'on_member_gone_sets') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('event_came', 'save_came', 'set_paid', 'owner_club_sets') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
