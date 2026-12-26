-- Six errors in a club's calendar, hours and team (the overnight bug hunt, 2026-12-26). Run after 0088. Safe while the old pages are live,
-- and safe to run twice. Every function keeps its name, what it takes and who may call it.

-- 1. Approved fundraiser hours stay approved: the nightly tidy keeps a time's place no longer than its hours (from 0061).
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
  -- A place outlived its hours: with no hours beside it, an approved time counted as waiting again, every night.
  delete from public.fundraiser_places p using public.club_fundraisers f where f.id = p.fundraiser_id and public.school_year(f.day) < public.school_year(today - 60);
  delete from public.club_hours h where public.school_year(h.day) < public.school_year(today - 60);
  delete from public.club_quarters q where q.year < public.school_year(today - 60);
  delete from public.club_dates d where coalesce(d.last_day, d.day) < today - 400;
  delete from public.club_reminders r where r.sent_at < now() - interval '30 days' or not exists (select 1 from public.club_thing(r.what, r.ref));
end;
$$;

-- 2. A reminder that rings again after its date moved is new in the inbox again (from 0060).
create or replace function public.move_reminders(p_what text, p_ref bigint, p_was date, p_was_at time, p_shift boolean default true)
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
  -- The inbox knows it by the reminder's number, so one read before the move would come back already read.
  delete from public.inbox_read i using public.club_reminders r where r.what = p_what and r.ref = p_ref and r.sent_at is null and i.user_id = r.user_id and i.key = 'remind:' || r.id;
end;
$$;

-- 3. The president can take a board member who blocked them off the competition team (from 0060).
create or replace function public.set_team(p_club bigint, p_usernames text[])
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
  -- Someone the president can't see on the page (paused, or a block) stays as they were. Someone with a job is on it even across a
  -- block (club_roster), so they can be taken off, though not put on.
  update public.club_members m set on_team = p.username = any (coalesce(p_usernames[1:1000], '{}')) from public.profiles p
    where m.club_id = p_club and p.id = m.user_id and p.closed_at is null and (m.user_id = auth.uid() or not public.is_blocked_between(auth.uid(), m.user_id)
      or ((m.board or m.purchaser) and p.username <> all (coalesce(p_usernames[1:1000], '{}'))));
  perform public.club_log(p_club, 'chose the competition team');
  return jsonb_build_object('ok', true);
end;
$$;

-- 4. Volunteer hours from a school year that's already tidied away are refused, not lost (from 0060).
create or replace function public.add_hours(p_club bigint, p_what text, p_day date, p_minutes integer)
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
  -- Hours are kept for their school year, July to June, and two months more (tidy_club_life): a day from before that was taken in,
  -- then deleted the same night. Late June's can still be sent in during July and August, and count for the spring.
  if p_day is null or p_day not between greatest(public.la_today() - 200, make_date(public.school_year(public.la_today() - 60), 7, 1)) and public.la_today() then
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

-- 5. A time given back by someone leaving shows in the club's chats at once (from 0060).
create or replace function public.on_member_gone_life()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare
  v_ids bigint[];
begin
  with gone as (delete from public.fundraiser_places p using public.club_fundraisers f where f.id = p.fundraiser_id and f.club_id = old.club_id and p.user_id = old.user_id and public.slot_from(f, p.slot) > now() returning p.fundraiser_id)
    select array_agg(distinct g.fundraiser_id order by g.fundraiser_id) into v_ids from gone g;
  -- An open chat with that fundraiser in it reads it again, now there's room.
  perform public.stamp_cards(x) from unnest(v_ids) x;
  delete from public.club_reminders r where r.user_id = old.user_id and exists (select 1 from public.club_thing(r.what, r.ref) t where t.club_id = old.club_id);
  delete from public.club_feeds f where f.club_id = old.club_id and f.user_id = old.user_id;
  delete from public.orders_sent s using public.club_orders o where o.id = s.order_id and o.club_id = old.club_id and s.user_id = old.user_id and o.closes_at > now();
  return null;
end;
$$;

-- 6. In July and August, hours from the spring that still wait for the board show on your own list (from 0068).
create or replace function public.my_hours(p_club bigint)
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
    'quarters', coalesce((select jsonb_agg(jsonb_build_object('term', q.term, 'starts', q.starts, 'ends', q.ends, 'needed', q.needed, 'served', h.served, 'waiting', h.waiting,
        'finish', (select jsonb_build_object('day', f.day, 'xp', 150, 'needed', f.needed) from public.paid_finishes(me) f where f.year = yr and f.term = q.term and f.club_id = p_club)) order by q.starts)
      from public.club_quarters q cross join lateral public.minutes_of(p_club, me, q.starts, q.ends) h where q.club_id = p_club and q.year = yr), '[]'::jsonb),
    -- The whole school year; the page shows one quarter of it at a time.
    'list', coalesce((select jsonb_agg(to_jsonb(x) order by x.day desc, x."from" desc nulls last, x.what) from (
      select h.id, h.what, h.day, h.state, h.asked, h.minutes, public.name_of(h.decided_by) as by, h.note, h.fundraiser_id is null and h.slot is null as own,
          (select f.starts + make_interval(mins => f.each * h.slot) from public.club_fundraisers f where f.id = h.fundraiser_id) as "from",
          (select f.starts + make_interval(mins => f.each * (h.slot + 1)) from public.club_fundraisers f where f.id = h.fundraiser_id) as until
        from public.club_hours h where h.club_id = p_club and h.user_id = me
          and (public.school_year(h.day) = yr or (h.state = 'waiting' and public.school_year(h.day) >= public.school_year(public.la_today() - 60)))
      union all
      select null, f.name, f.day, 'waiting', f.each, 0, null, null, false, f.starts + make_interval(mins => f.each * p.slot), f.starts + make_interval(mins => f.each * (p.slot + 1))
        from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id
        where p.user_id = me and f.club_id = p_club and public.slot_from(f, p.slot + 1) <= now()
          and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = me)) x), '[]'::jsonb));
end;
$$;
