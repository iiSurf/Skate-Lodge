-- Collegiate ice as a kind of session (the owner, 2026-12-06: "collegiate ice, freestyle ice, public skate ice"), for My ice.
-- Widens every list of kinds: the rinks' calendar sessions, sessions skaters keep, suggested changes, the words alerts use,
-- and suggest_change (the 0021 version, with only its list of kinds changed).

alter table public.sessions drop constraint if exists sessions_kind_check;
alter table public.sessions add constraint sessions_kind_check check (kind in ('freestyle', 'public', 'collegiate', 'stick', 'learn', 'adult', 'other'));
alter table public.shared_sessions drop constraint if exists shared_sessions_kind_check;
alter table public.shared_sessions add constraint shared_sessions_kind_check check (kind in ('freestyle', 'public', 'collegiate', 'stick', 'learn', 'adult', 'other'));
alter table public.session_changes drop constraint if exists session_changes_kind_check;
alter table public.session_changes add constraint session_changes_kind_check check (kind in ('freestyle', 'public', 'collegiate', 'stick', 'learn', 'adult', 'other'));
alter table public.schedule_sources drop constraint if exists schedule_sources_kind_check;
alter table public.schedule_sources add constraint schedule_sources_kind_check check (kind in ('freestyle', 'public', 'collegiate', 'stick', 'learn', 'adult', 'other', 'mixed'));

create or replace function public.kind_words(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind when 'freestyle' then 'freestyle' when 'public' then 'public skating' when 'collegiate' then 'collegiate ice'
    when 'stick' then 'stick and puck' when 'learn' then 'learn to skate' when 'adult' then 'adult session' else 'session' end;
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
    if p_action = 'move' and s.day < today then
      return jsonb_build_object('ok', false, 'why', 'That session has already passed.');
    end if;
    if p_kind is null or p_kind not in ('freestyle', 'public', 'collegiate', 'stick', 'learn', 'adult', 'other') then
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
