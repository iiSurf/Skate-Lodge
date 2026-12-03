-- When the ice moves, fixes from the separate security review of phase 5 (2026-12-02, recorded in LOG.md). 0017 stays as
-- it was pasted; this file replaces the functions involved. What changes:
--   1. "It reached N skaters" counts only skaters who turned "count me" on, and shows a number only from 3.
--   2. Counts on the week: only today to 6 weeks ahead, never counting the one asking, and only from 3 others.
--   3. A suggestion goes live only if the session is still as it was when suggested (and not removed); undoing a change
--      turns down any suggestion waiting on that session. So an undo never brings back a state someone else undid.
--   4. "Back as it was" says the time the session went back to, not the time that was undone.
--   5. Turning down a waiting suggestion is recorded and counts toward the 10 a day.
--   6. Who ended a change (an undo, or the report that undid it) is kept, for the history (SECURITY.md section 11).
--   7. Limits: undo 20 a day; a coach's own cancels 10 a day; at one rink a day, at most 6 new sessions and 6 cancels from
--      skaters who aren't coaches; the same skater can't confirm the same skater's changes twice in a week.
--   8. The 300-pick limit holds, and picks of past sessions are forgotten (each pick, and daily by the scheduler).
--   9. Rink Keeper counts only changes someone else confirmed, as tokens do.
--  10. A suggestion waits at most 3 days, and never past its session's day.
--  11. Reports follow the off switch; the rows that matter are locked before they're checked (two taps at once).

alter table public.session_changes add column ended_by uuid references auth.users on delete set null;
create index session_changes_rink_day on public.session_changes (rink_id, created_at desc);

-- Suggestions left waiting too long are turned down, so they don't block a session or say "may have changed" for ever.
create function public.expire_waiting()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.session_changes set status = 'declined', ended_at = now()
  where status = 'waiting' and (created_at < now() - interval '3 days' or day < public.la_today());
$$;

-- Picks of sessions that have passed are forgotten: nobody's past visits are ever kept as a list.
create function public.forget_old_picks()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.shared_picks k using public.shared_sessions s where s.id = k.session_id and s.day < public.la_today();
  select public.expire_waiting();
$$;

drop function public.apply_change(bigint, uuid, text);
create function public.apply_change(p_id bigint, p_confirmer uuid, p_how text)
returns boolean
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
    if exists (select 1 from public.shared_sessions o where o.rink_id = c.rink_id and o.day = c.day and o.start_time = c.start_time
               and o.kind = c.kind and not o.removed and not o.cancelled) then
      update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
      return false;
    end if;
    insert into public.shared_sessions (rink_id, kind, day, start_time, end_time, price_cents, note)
    values (c.rink_id, c.kind, c.day, c.start_time, c.end_time, c.price_cents, c.note) returning id into sid;
  else
    sid := c.session_id;
    select * into s from public.shared_sessions where id = sid for update;
    -- Still as it was when suggested? If it was removed or changed since (an undo, another change), turn it down.
    if s.id is null or s.removed or public.session_json(s) is distinct from c.before then
      update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
      return false;
    end if;
    if c.action = 'move' then
      update public.shared_sessions set kind = c.kind, day = c.day, start_time = c.start_time, end_time = c.end_time,
        price_cents = c.price_cents, note = c.note, cancelled = false where id = sid;
    else
      update public.shared_sessions set cancelled = true, note = coalesce(c.note, 'cancelled') where id = sid;
    end if;
  end if;
  update public.session_changes set session_id = sid, status = 'live', confirmed_by = p_confirmer, how = p_how, live_at = now(),
    reach = (select count(*) from public.shared_picks k join public.profiles p on p.id = k.user_id
             where k.session_id = sid and k.user_id is distinct from c.by_user and p.count_me and p.closed_at is null)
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
    perform 1 from public.profiles where id = c.by_user for update;
    select count(*) filter (where (e.at at time zone 'America/Los_Angeles')::date >= wk) into this_week from public.fresh_ice_earned e where e.user_id = c.by_user;
    held := (select count(*) from public.fresh_ice_earned e where e.user_id = c.by_user) - (select count(*) from public.fresh_ice_days d where d.user_id = c.by_user);
    if c.by_user is not null and not flip and this_week < 2 and held < 3 then
      insert into public.fresh_ice_earned (user_id, change_id) values (c.by_user, p_id) on conflict do nothing;
    end if;
  end if;
  return true;
end;
$$;
revoke execute on function public.apply_change(bigint, uuid, text) from public, anon, authenticated;

drop function public.revert_change(bigint, text);
create function public.revert_change(p_id bigint, p_status text, p_by uuid)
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
  on conflict do nothing;
end;
$$;
revoke execute on function public.revert_change(bigint, text, uuid) from public, anon, authenticated;

create or replace function public.shared_week(p_from date, p_to date)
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
      'waiting', exists (select 1 from public.session_changes w where w.session_id = s.id and w.status = 'waiting' and w.created_at > now() - interval '3 days' and w.day >= public.la_today()))
    order by s.day, s.start_time, s.rink_id), '[]'::jsonb)
  from public.shared_sessions s
  left join lateral (select c.how, c.action, c.before from public.session_changes c
                     where c.session_id = s.id and c.status = 'live' order by c.live_at desc limit 1) l on true
  where not s.removed and s.day between greatest(p_from, public.la_today()) and least(p_to, public.la_today() + 42);
$$;

create or replace function public.my_ice(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  trusted boolean;
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  -- Only today to 6 weeks ahead, as on the week: never the past.
  p_from := greatest(coalesce(p_from, today), today);
  p_to := least(coalesce(p_to, today), today + 42);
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
                 where s.day between p_from and p_to and not s.removed and p.count_me and p.closed_at is null and k.user_id <> me
                 group by k.session_id having count(*) >= 3) x),
    -- Waiting suggestions: shown to those who may confirm at that rink, and to those who picked that session.
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'session', c.session_id, 'rink', c.rink_id, 'action', c.action,
                  'kind', c.kind, 'date', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
                  'price', c.price_cents, 'note', c.note, 'before', c.before, 'mine', c.by_user = me,
                  'may', public.may_change(me, c.rink_id) and c.by_user is distinct from me) order by c.created_at), '[]'::jsonb)
                from public.session_changes c
                where c.status = 'waiting' and c.created_at > now() - interval '3 days' and c.day >= public.la_today() and c.day between p_from - 42 and p_to + 42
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

create or replace function public.suggest_change(p_action text, p_rink text default null, p_session uuid default null, p_kind text default null,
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
  perform public.expire_waiting();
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
    if trusted and (select count(*) from public.session_changes c where c.by_user = me and c.action = 'cancel'
                    and c.created_at > now() - interval '1 day') >= 10 then
      return jsonb_build_object('ok', false, 'why', 'Ten cancellations in a day is the most, even for a coach or club admin.');
    end if;
    if not trusted and (select count(*) from public.session_changes c where c.rink_id = rink and c.action = 'cancel'
                        and c.status in ('waiting', 'live') and c.how is distinct from 'coach-own' and c.created_at > now() - interval '1 day') >= 6 then
      return jsonb_build_object('ok', false, 'why', 'This rink has had a lot of cancellations today. A coach or club admin can make more.');
    end if;
    if s.day < today then
      return jsonb_build_object('ok', false, 'why', 'That session has already passed.');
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
  if p_action = 'add' and not trusted and (select count(*) from public.session_changes c where c.rink_id = rink and c.action = 'add'
      and c.status in ('waiting', 'live') and c.how is distinct from 'coach-own' and c.created_at > now() - interval '1 day') >= 6 then
    return jsonb_build_object('ok', false, 'why', 'This rink has had a lot of new sessions today. A coach or club admin can add more.');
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
    if not public.apply_change(new_id, me, 'coach-own') then
      return jsonb_build_object('ok', false, 'why', 'That session changed a moment ago. Look again and try once more.');
    end if;
    return jsonb_build_object('ok', true, 'live', true);
  end if;
  return jsonb_build_object('ok', true, 'live', false);
end;
$$;

create or replace function public.confirm_change(p_id bigint)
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
  perform public.expire_waiting();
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
  -- Two skaters can't keep confirming each other: once a week for the same pair, unless a coach or club admin confirms.
  if not public.is_trusted(me) and exists (select 1 from public.session_changes o where o.by_user = c.by_user and o.confirmed_by = me
                                           and o.live_at > now() - interval '7 days') then
    return jsonb_build_object('ok', false, 'why', 'Someone else needs to confirm this one.');
  end if;
  if not public.apply_change(p_id, me, case when public.is_trusted(me) then 'coach' else 'skaters' end) then
    return jsonb_build_object('ok', false, 'why', 'The session changed since this was suggested, or it''s already on the list, so the suggestion was turned down.');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.report_change(p_id bigint)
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
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  perform public.expire_waiting();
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
  if (select count(*) from public.change_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  if c.status = 'waiting' then
    insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
    update public.session_changes set status = 'declined', ended_at = now(), ended_by = me where id = p_id;
    return jsonb_build_object('ok', true, 'done', 'declined');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
  select count(*) into n from public.change_reports r where r.change_id = p_id;
  if public.is_trusted(me) or n >= 3 then
    perform public.revert_change(p_id, 'wrong', me);
    return jsonb_build_object('ok', true, 'done', 'undone');
  end if;
  return jsonb_build_object('ok', true, 'done', 'counted');
end;
$$;

create or replace function public.undo_change(p_id bigint)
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
  if (select count(*) from public.session_changes e where e.ended_by = auth.uid() and e.ended_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'Twenty in a day is the most. Try again tomorrow.');
  end if;
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'live' then
    return jsonb_build_object('ok', false, 'why', 'That change isn''t live.');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  perform public.revert_change(p_id, 'undone', auth.uid());
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.pick_shared(p_session uuid, p_on boolean)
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
  delete from public.shared_picks k where k.user_id = me
    and k.session_id in (select s.id from public.shared_sessions s where s.day < public.la_today());
  if (select count(*) from public.shared_picks k where k.user_id = me) >= 300 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most picks. Unpick some first.');
  end if;
  insert into public.shared_picks (user_id, session_id) values (me, p_session) on conflict do nothing;
  return jsonb_build_object('ok', true);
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
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong' and c.how in ('skaters', 'coach')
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
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

revoke execute on function public.expire_waiting(), public.forget_old_picks() from public, anon, authenticated;

-- Every day at 3:15 am Pacific (11:15 UTC), by Supabase's scheduler, as in 0005. CI's plain Postgres has no pg_cron.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-picks', '15 11 * * *', 'select public.forget_old_picks()')$cron$;
    exception when others then
      raise warning 'The daily clean-up of old picks could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
