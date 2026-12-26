-- Nine errors in a club's calendar, hours and team, and a coach's clips (the overnight bug hunt, 2026-12-26). Run after 0088. Safe while the old pages are live,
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

-- 7. The signal drops after a save and before its answer: trying again made a second one. The first one is the answer now
-- (give_homework from 0059 with 0075's words; the others from 0060 and 0061).
create or replace function public.give_homework(p_student text, p_skill text, p_target_landed integer, p_target_of integer, p_target_stars integer, p_week date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  st uuid := public.account_of(p_student);
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  v_club bigint;
begin
  perform public.ready_or_stop();
  if st is null or not public.linked_coach(me, st) then
    return jsonb_build_object('ok', false, 'why', 'Not your student.');
  end if;
  if p_week is null or p_week not in (this_week, this_week + 7) or not public.is_skill(p_skill) -- a skill from the lists (second look, 2026-12-05)
     or (p_target_landed is null) <> (p_target_of is null) or (p_target_landed is not null and p_target_stars is not null)
     or p_target_landed not between 1 and 99 or p_target_of not between 1 and 99 or p_target_landed > p_target_of
     or p_target_stars not between 1 and 5 then
    return jsonb_build_object('ok', false, 'why', 'Check the skill, the target and the week.');
  end if;
  -- A jump's log line has tries and no stars, any other skill's has stars and no tries (bug hunt PR-5).
  if (p_target_landed is not null and not public.is_jump_skill(p_skill)) or (p_target_stars is not null and public.is_jump_skill(p_skill)) then
    return jsonb_build_object('ok', false, 'why', 'That target doesn''t fit this skill. Jumps use a number landed out of tries, other skills use stars.');
  end if;
  -- One at a time per skater, so sending several at once can't pass a daily limit.
  perform pg_advisory_xact_lock(hashtextextended('limits:' || me::text, 0));
  -- The same one again: a double tap, or the answer to the first got lost on the way.
  if exists (select 1 from public.homework h where h.coach = me and h.student = st and h.skill_id = p_skill and h.week = p_week and (h.target_landed, h.target_of, h.target_stars) is not distinct from (p_target_landed::smallint, p_target_of::smallint, p_target_stars::smallint)
      and h.made_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', true);
  end if;
  if (select count(*) from public.homework h where h.student = st and h.coach = me and h.week >= this_week) >= 10 then
    return jsonb_build_object('ok', false, 'why', 'You''ve given this student 10 homework items for these two weeks, which is the most.');
  end if;
  if not public.safety_try('homework', 60) then
    return jsonb_build_object('ok', false, 'why', 'You''ve reached today''s limit. Try again tomorrow.');
  end if;
  insert into public.homework (coach, student, skill_id, target_landed, target_of, target_stars, week)
    values (me, st, p_skill, p_target_landed, p_target_of, p_target_stars, p_week);
  select l.club_id into v_club from public.coach_links l where l.coach = me and l.student = st;
  perform public.club_log(v_club, 'gave homework to ' || public.name_of(st));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.save_fundraiser(p_club bigint, p_id bigint, p_name text, p_place text, p_details text, p_day date, p_from time, p_until time, p_each integer, p_people integer)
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
  -- The same one again: a double tap, or the answer to the first got lost on the way.
  if p_id is null then
    select x.id into v_id from public.club_fundraisers x where x.club_id = p_club and x.made_by = auth.uid() and x.made_at > now() - interval '2 minutes' and (x.name, x.place, x.day, x.starts, x.ends, x.each, x.people) = (v_name, v_place, p_day, p_from, p_until, p_each, p_people)
      and x.details is not distinct from public.clean_words(v_details, 300) order by x.id limit 1;
    if v_id is not null then
      return jsonb_build_object('ok', true, 'id', v_id);
    end if;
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
  -- The same one again: a double tap, or the answer to the first got lost on the way.
  if p_id is null then
    select d.id into v_id from public.club_dates d where d.club_id = p_club and (d.kind, d.title, d.day) = (p_kind, v_title, p_day) and (d.last_day, d.at, d.place, d.details) is not distinct from (nullif(p_last, p_day), p_at, public.clean_line(v_place, 80), public.clean_words(v_details, 500)) order by d.id limit 1;
    if v_id is not null then
      return jsonb_build_object('ok', true, 'id', v_id);
    end if;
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
  -- The same one again: a double tap, or the answer to the first got lost on the way.
  if p_id is null then
    select x.id into v_id from public.club_orders x where x.club_id = p_club and x.made_by = auth.uid() and x.made_at > now() - interval '2 minutes' and x.opened_at is null and x.cleared_at is null and x.name = v_name and x.closes_at = p_closes and x.pay is not distinct from v_pay order by x.id limit 1;
    if v_id is not null then
      return jsonb_build_object('ok', true, 'id', v_id);
    end if;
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

create or replace function public.save_order_item(p_order bigint, p_item bigint, p_side text, p_name text, p_cents integer, p_sizes text[])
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
  -- The same one again: a double tap, or the answer to the first got lost on the way.
  if p_item is null then
    select i.id into v_id from public.order_items i where i.order_id = p_order and (i.side, i.name, i.cents, i.sizes) = (p_side, v_name, p_cents, v_sizes) order by i.id limit 1;
    if v_id is not null then
      return jsonb_build_object('ok', true, 'id', v_id);
    end if;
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

-- 8. What waits for a board member leaves out their own time, which only someone else may approve (from 0060).
create or replace function public.hours_waiting(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true,
    'fundraisers', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'day', f.day, 'n', x.n) order by f.day desc) from public.club_fundraisers f cross join lateral (
        select count(*) n from public.fundraiser_places p join public.profiles u on u.id = p.user_id and u.closed_at is null where p.fundraiser_id = f.id and p.user_id <> auth.uid() and public.slot_from(f, p.slot + 1) <= now()
          and not exists (select 1 from public.club_hours z where z.fundraiser_id = f.id and z.slot = p.slot and z.user_id = p.user_id)) x
      where f.club_id = p_club and f.day >= public.la_today() - 200 and x.n > 0), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'what', h.what, 'day', h.day, 'asked', h.asked, 'username', u.username, 'colour', u.avatar_colour, 'outfit', u.outfit, 'wearing', u.wearing, 'me', h.user_id = auth.uid()) order by h.day, h.id)
      from (select x.* from public.club_hours x join public.club_members m on m.club_id = p_club and m.user_id = x.user_id join public.profiles v on v.id = x.user_id and v.closed_at is null
        where x.club_id = p_club and x.state = 'waiting' order by x.day, x.id limit 200) h
      join public.profiles u on u.id = h.user_id), '[]'::jsonb));
end;
$$;

-- 9. A reply to a coach whose answer got lost, sent again, is still one reply (from 0044).
create or replace function public.clip_reply(p_id uuid, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.coach_clips;
  t text := public.clean_line(p_body, 280);
  v_club bigint;
begin
  perform public.ready_or_stop();
  c := public.clip_for_me(p_id);
  if c.id is null or c.student <> auth.uid() then
    return jsonb_build_object('ok', false, 'why', 'clip');
  end if;
  -- A reply answers the coach's note: there is nothing to reply to before one (security review, 2026-12-13).
  if not exists (select 1 from public.coach_clip_notes n where n.clip_id = c.id) then
    return jsonb_build_object('ok', false, 'why', 'clip');
  end if;
  if t is null then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  -- The same words again: the answer to the first got lost on the way.
  if (select r.body = t and r.at > now() - interval '10 minutes' from public.coach_clip_replies r where r.clip_id = c.id order by r.id desc limit 1) then
    return jsonb_build_object('ok', true);
  end if;
  if (select count(*) from public.coach_clip_replies r where r.clip_id = c.id) >= 5 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  if not public.safety_try('clipreply', 20) then
    return jsonb_build_object('ok', false, 'why', 'today');
  end if;
  insert into public.coach_clip_replies (clip_id, student, coach, body) values (c.id, c.student, c.coach, t);
  -- The club's history shows that a reply was sent, never what it says.
  select l.club_id into v_club from public.coach_links l where l.coach = c.coach and l.student = c.student;
  perform public.club_log(v_club, 'replied to ' || public.name_of(c.coach) || '''s note on a jump clip');
  return jsonb_build_object('ok', true);
end;
$$;
