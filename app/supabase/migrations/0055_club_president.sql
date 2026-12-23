-- Club presidents (the owner, 2026-12-22: "They should not be application admin as that is for me. But the one person should be
-- club president", and "President only"). Run after 0054.
--
-- Each club has one president, and nobody else runs it. The database still calls the role 'admin', as it has since 0015, so
-- every check written before keeps working; skaters only ever see "President". A president never gets the
-- owner's tools: those ask am_i_owner(), which no club role touches. Like coaches, presidents are still trusted with rink times
-- and shops (is_trusted, the owner, 2026-12-02), which is why the owner approves each club.

-- A club that had several keeps the one who has been there longest and isn't paused; the others become coaches, who are
-- trusted the same way at rinks.
update public.club_members m set role = 'coach' where m.role = 'admin' and m.user_id <> (
  select o.user_id from public.club_members o left join public.profiles p on p.id = o.user_id where o.club_id = m.club_id and o.role = 'admin'
  order by p.closed_at is not null, o.since, o.user_id limit 1);
delete from public.club_invites i where i.role = 'admin' and i.used_at is null;
create unique index club_members_one_president on public.club_members (club_id) where role = 'admin';

-- For UW Figure Skating (the owner, 2026-12-22: "This rule needs to be different for UW Figure Skating"): a club the owner has
-- switched this on for can use its channels from its first member. Every other club needs four. Off for every new club.
alter table public.clubs add column open_small boolean not null default false;

create or replace function public.club_big_enough(p_club bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clubs c where c.id = p_club and c.open_small)
    or (select count(*) >= 4 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club);
$$;

-- As they were, but nobody is invited as president, and the words say president.
create or replace function public.decide_club(p_id bigint, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c record;
begin
  perform public.owner_check();
  select * into c from public.clubs where id = p_id and status = 'pending' for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) and c.asked_by is not null then
    update public.clubs set status = 'approved' where id = p_id;
    insert into public.club_members (club_id, user_id, role) values (p_id, c.asked_by, 'admin');
    insert into public.club_history (club_id, actor, action) values (p_id, 'Skate Lodge', 'approved the club, with ' || public.name_of(c.asked_by) || ' as its president');
  else
    update public.clubs set status = 'declined' where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.make_club_invite(p_club bigint, p_role text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me text := public.my_role(p_club);
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
  v_until timestamptz := now() + interval '7 days';
begin
  perform public.ready_or_stop();
  if me is null or coalesce(p_role, '') not in ('coach', 'skater') or (me = 'coach' and p_role <> 'skater') or me = 'skater' then
    return jsonb_build_object('ok', false, 'why', 'You can''t invite that way in this club.');
  end if;
  if not public.safety_try('invite', 30) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most invites for today.');
  end if;
  for i in 0..9 loop
    -- Byte 6 holds the UUID's fixed version bits: skipped (second look, 2026-12-05).
    v_code := v_code || substr(alphabet, (get_byte(bytes, case when i < 6 then i else i + 1 end) % 32) + 1, 1);
  end loop;
  insert into public.club_invites (code, club_id, role, made_by, expires_at) values (v_code, p_club, p_role, auth.uid(), v_until);
  perform public.club_log(p_club, 'made an invite as ' || p_role);
  return jsonb_build_object('ok', true, 'code', v_code, 'expires_at', v_until);
end;
$$;

create or replace function public.leave_club(p_club bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  -- The club first, before asking who runs it, so a hand-over at the same moment can't be missed.
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is null then
    return jsonb_build_object('ok', false);
  end if;
  -- (second look, 2026-12-05)
  if public.my_role(p_club) = 'admin'
     -- Someone paused, or hidden by a block, can't be handed the club or seen on its page, so they never keep the president in.
     and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
                 where m.club_id = p_club and m.user_id <> auth.uid() and not public.is_blocked_between(auth.uid(), m.user_id))
     and not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
                     where m.club_id = p_club and m.user_id <> auth.uid() and m.role = 'admin') then
    return jsonb_build_object('ok', false, 'why', 'You''re this club''s president. Make another member the president first (tap ⋯ beside their name), or remove the other members, then leave.');
  end if;
  perform public.club_log(p_club, 'left the club');
  perform public.unlink_in_club(p_club, auth.uid());
  -- Unused invites go with their maker (bug hunt SOC-1).
  delete from public.club_invites i where i.club_id = p_club and i.made_by = auth.uid() and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- As it was (0047), with the word president.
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
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club presidents can do that here.');
  end if;
  if (select count(*) from public.change_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  if c.status = 'waiting' then
    insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
    select count(*) into n from public.change_reports r where r.change_id = p_id;
    -- Two skaters (the owner, 2026-12-13), or one coach or club admin.
    if public.is_trusted(me) or n >= 2 then
      update public.session_changes set status = 'declined', ended_at = now(), ended_by = me where id = p_id;
      return jsonb_build_object('ok', true, 'done', 'declined');
    end if;
    return jsonb_build_object('ok', true, 'done', 'counted');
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

create or replace function public.remove_member(p_club bigint, p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
begin
  perform public.ready_or_stop();
  -- The club first, before asking who runs it, so a hand-over at the same moment can't be missed.
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or other is null or other = auth.uid()
     or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = other) then
    return jsonb_build_object('ok', false);
  end if;
  perform public.unlink_in_club(p_club, other);
  delete from public.club_invites i where i.club_id = p_club and i.made_by = other and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = other;
  perform public.club_log(p_club, 'removed ' || public.name_of(other));
  return jsonb_build_object('ok', true);
end;
$$;

-- As they were (0054), holding the club more lightly: writing its history while a message is deleted never waits on them.
create or replace function public.make_channel(p_club bigint, p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text := regexp_replace(regexp_replace(lower(trim(left(coalesce(p_name, ''), 60))), '^#+\s*', ''), '\s+', '-', 'g');
  made bigint;
begin
  perform public.ready_or_stop();
  if not public.messages_on() or public.my_role(p_club) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  if v !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v) not between 2 and 24 then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  perform 1 from public.clubs k where k.id = p_club for no key update;
  if (select count(*) from public.chats c where c.club_id = p_club and c.ended_at is null) >= 30 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  if not public.safety_try('channel', 30) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  insert into public.chats (club_id, name) values (p_club, v) on conflict (club_id, name) where ended_at is null do nothing returning id into made;
  if made is null then
    return jsonb_build_object('ok', false, 'why', 'taken');
  end if;
  perform public.club_log(p_club, 'made the channel #' || v);
  return jsonb_build_object('ok', true, 'chat', made, 'name', v);
end;
$$;

create or replace function public.delete_channel(p_chat bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c record;
begin
  perform public.ready_or_stop();
  select * into c from public.chats x where x.id = p_chat and x.club_id is not null and not x.admins_only;
  if not found or public.my_role(c.club_id) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  -- The club first, as when one is made; then this chat and any it was forwarded to, in order, as when a message is deleted.
  perform 1 from public.clubs k where k.id = c.club_id for no key update;
  perform 1 from public.chats x where x.id = p_chat or x.id in (select f.chat_id from public.messages f join public.messages o on o.id = f.fwd where o.chat_id = p_chat)
    order by x.id for no key update;
  update public.chats x set ended_at = now() where x.id = p_chat and x.ended_at is null;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  update public.chats x set stamp = x.stamp + 1 where x.id in (select f.chat_id from public.messages f join public.messages o on o.id = f.fwd where o.chat_id = p_chat);
  update public.messages m set gone_at = now() where m.chat_id = p_chat and m.gone_at is null;
  delete from public.message_alerts l where l.chat_id = p_chat;
  perform public.club_log(c.club_id, 'deleted the channel #' || c.name || ' and everything in it');
  return jsonb_build_object('ok', true);
end;
$$;

-- One president out, one in, together. Whoever had it stays as a coach if they coach someone here, else as a skater.
create function public.set_president(p_club bigint, p_uid uuid)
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
  update public.club_members m set role = case when exists (select 1 from public.coach_links l where l.club_id = p_club and l.coach = m.user_id) then 'coach' else 'skater' end
    where m.club_id = p_club and m.role = 'admin';
  update public.club_members m set role = 'admin' where m.club_id = p_club and m.user_id = p_uid;
  return true;
end;
$$;

-- The president gives the club to another member. Only the new one can give it back.
create function public.hand_over_club(p_club bigint, p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
begin
  perform public.ready_or_stop();
  -- Held before asking who the president is, so two hand-overs at once can't both count.
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or other is null or other = auth.uid() or public.is_blocked_between(auth.uid(), other)
     or not public.set_president(p_club, other) then
    return jsonb_build_object('ok', false);
  end if;
  perform public.club_log(p_club, 'made ' || public.name_of(other) || ' the president');
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- for the owner ----------

-- Every approved club: its president (none if they deleted their account), how many members, and the small-club switch.
create function public.owner_clubs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'open_small', c.open_small,
      'members', (select count(*) from public.club_members m where m.club_id = c.id),
      'president', (select public.name_of(m.user_id) from public.club_members m where m.club_id = c.id and m.role = 'admin')) order by lower(c.name), c.id)
    from public.clubs c where c.status = 'approved'), '[]'::jsonb);
end;
$$;

-- For a club whose president has gone, or must. Only someone already in the club, unless nobody is left in it.
create function public.owner_name_president(p_club bigint, p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
begin
  perform public.owner_check();
  perform 1 from public.clubs c where c.id = p_club and c.status = 'approved' for no key update;
  if found and exists (select 1 from public.profiles p where p.id = other and p.closed_at is null)
     and not exists (select 1 from public.club_members m where m.club_id = p_club) then
    insert into public.club_members (club_id, user_id, role) values (p_club, other, 'skater');
  end if;
  if other is null or not public.set_president(p_club, other) then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.club_history (club_id, actor, action) values (p_club, 'Skate Lodge', 'made ' || public.name_of(other) || ' the president');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.owner_small_club(p_club bigint, p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  if p_on is null or not exists (select 1 from public.clubs c where c.id = p_club and c.status = 'approved') then
    return jsonb_build_object('ok', false);
  end if;
  update public.clubs c set open_small = p_on where c.id = p_club and c.open_small <> p_on;
  if found then
    insert into public.club_history (club_id, actor, action) values (p_club, 'Skate Lodge', case when p_on then 'opened the channels from the first member' else 'set the channels to need four members' end);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.set_president(bigint, uuid) from public, anon, authenticated;
revoke execute on function public.hand_over_club(bigint, text), public.owner_clubs(), public.owner_name_president(bigint, text),
  public.owner_small_club(bigint, boolean) from public, anon;
grant execute on function public.hand_over_club(bigint, text) to authenticated;
grant execute on function public.owner_clubs() to authenticated;
grant execute on function public.owner_name_president(bigint, text) to authenticated;
grant execute on function public.owner_small_club(bigint, boolean) to authenticated;
