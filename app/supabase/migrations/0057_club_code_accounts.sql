-- A club's code opens sign-up, and a forgotten password without email (the owner, 2026-12-22: "generate a code and users enter in
-- a field to join a club ... and then the club president approves or rejects", and "cant we reset passwords and all that with the
-- database"). The plan and "What could a stranger do with this?" are in ACCOUNTS.md. Run after 0056. Safe while the old pages are
-- live. Supabase's "Confirm email" is switched off by hand afterwards (ACCOUNTS.md).

create extension if not exists pgcrypto with schema extensions;

-- Stops here, changing nothing, if this project doesn't let our functions do what a new password needs.
do $$
begin
  if not has_table_privilege('auth.users', 'update') or not has_table_privilege('auth.sessions', 'delete') or not has_table_privilege('auth.mfa_factors', 'select') then
    raise exception 'This project does not allow setting a password from the database. Nothing was changed: tell the agent.';
  end if;
end;
$$;

-- ---------- a club's code opens sign-up ----------

-- Its own off switch, beside 'signups' (BAD-DAY.md).
insert into public.kill_switches (name, enabled) values ('club_code_signups', true) on conflict (name) do nothing;

-- Which code opened an account, until its person joins: counted once, and their place is kept, so nobody signs up with a code and is
-- then told it's full.
create table public.club_code_accounts (
  user_id uuid primary key references auth.users on delete cascade,
  code text not null
);
alter table public.club_code_accounts enable row level security;
revoke all on public.club_code_accounts from public, anon, authenticated;
-- An invite for one person opens one account. Deleting that account gives the invite back.
alter table public.club_invites add column signed_up_by uuid references auth.users on delete set null;
create index club_invites_signed_up_by on public.club_invites (signed_up_by);

-- True when the code works right now. With an account, takes a place for it.
create function public.club_code_opens(p_code text, p_user uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := upper(coalesce(p_code, ''));
  v_club bigint;
begin
  if v_code !~ '^[A-HJ-NP-Z2-9]{10}$' or not coalesce((select k.enabled from public.kill_switches k where k.name = 'club_code_signups'), false) then
    return false;
  end if;
  select l.club_id into v_club from public.club_links l join public.clubs c on c.id = l.club_id and c.status = 'approved'
    where l.code = v_code and l.expires_at > now() and l.used < l.most
      and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = l.club_id and m.role = 'admin');
  if found then
    if p_user is not null then
      update public.club_links l set used = l.used + 1 where l.code = v_code and l.expires_at > now() and l.used < l.most;
      if not found then
        return false;
      end if;
      insert into public.club_code_accounts (user_id, code) values (p_user, v_code);
    end if;
    return true;
  end if;
  -- An invite for one person opens one account.
  select i.club_id into v_club from public.club_invites i join public.clubs c on c.id = i.club_id and c.status = 'approved'
    where i.code = v_code and i.used_at is null and i.signed_up_by is null and i.expires_at > now()
      and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
        where m.club_id = i.club_id and m.user_id = i.made_by and (m.role = 'admin' or (m.role = 'coach' and i.role = 'skater')));
  if not found then
    return false;
  end if;
  if p_user is not null then
    update public.club_invites i set signed_up_by = p_user where i.code = v_code and i.signed_up_by is null and i.used_at is null;
    return found;
  end if;
  return true;
end;
$$;

create or replace function public.on_new_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(coalesce(new.raw_user_meta_data ->> 'invite', ''));
begin
  -- Only email accounts. (to_jsonb reads is_anonymous where Supabase has it, and finds nothing in CI's stand-in.)
  if coalesce(new.email, '') = '' or coalesce((to_jsonb(new) ->> 'is_anonymous')::boolean, false) then
    raise exception 'Skate Lodge accounts need an email.' using errcode = 'P0001';
  end if;
  if not public.signups_open() then
    perform 1 from public.invites i
      where i.code = v_code and i.email = lower(new.email) and i.used_at is null and i.expires_at > now()
      for update;
    if found then
      update public.invites set used_at = now(), used_by = new.id
        where invites.code = v_code and invites.email = lower(new.email) and invites.used_at is null;
    elsif not public.club_code_opens(v_code, new.id) then
      raise exception 'Sign-ups aren''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
    end if;
  end if;
  -- The profile (username and age answer) is made later, by the skater, after two-step sign-in: create_my_profile.
  return new;
end;
$$;

create or replace function public.check_invite(p_code text, p_email text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if public.signups_open() then
    return null;
  end if;
  if char_length(coalesce(p_code, '')) <= 20 and char_length(coalesce(p_email, '')) <= 254 and (public.club_code_opens(p_code, null) or exists (
    select 1 from public.invites i
    where i.code = upper(p_code) and i.email = lower(p_email) and i.used_at is null and i.expires_at > now())) then
    return null;
  end if;
  return 'This code doesn''t match an invite, has been used up, or has run out. If you already made your account, sign in. If not, ask your club for a new one.';
end;
$$;

create or replace function public.use_club_link(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  l record;
  boss uuid;
  held boolean := exists (select 1 from public.club_code_accounts h where h.user_id = auth.uid() and h.code = upper(trim(coalesce(p_code, ''))));
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select k.club_id into l from public.club_links k where k.code = upper(trim(coalesce(p_code, '')));
  if found then
    perform 1 from public.clubs c where c.id = l.club_id for no key update;
  end if;
  select k.*, c.name into l from public.club_links k join public.clubs c on c.id = k.club_id and c.status = 'approved'
    where k.code = upper(trim(coalesce(p_code, ''))) and k.expires_at > now() and (k.used < k.most or held);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  select m.user_id into boss from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = l.club_id and m.role = 'admin';
  if boss is null or public.is_blocked_between(me, boss) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  if public.my_role(l.club_id) is not null then
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
  end if;
  -- Asked already, or told no: the same answer, and nothing changes.
  if exists (select 1 from public.club_asks a where a.club_id = l.club_id and a.user_id = me) then
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  -- An account this code opened was counted then, and its place was kept.
  if held then
    delete from public.club_code_accounts h where h.user_id = me;
  else
    update public.club_links k set used = k.used + 1 where k.club_id = l.club_id;
  end if;
  if l.ask then
    insert into public.club_asks (club_id, user_id) values (l.club_id, me);
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  insert into public.club_members (club_id, user_id, role) values (l.club_id, me, 'skater');
  perform public.club_log(l.club_id, 'joined with the link');
  return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
end;
$$;

-- ---------- a forgotten password ----------

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode'));
alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of', 'opened the reported messages of', 'opened a reported photo of', 'kept a reported photo of', 'made a new-password code for'));

-- One code at a time for each account, kept only scrambled. Who made it is in the club's history, or the owner's list.
create table public.password_codes (
  user_id uuid primary key references auth.users on delete cascade,
  code_hash bytea not null,
  -- The club whose president made it; null when the owner did.
  club_id bigint references public.clubs on delete cascade,
  made_by uuid references auth.users on delete set null,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 day'
);
create index password_codes_made_by on public.password_codes (made_by);
create index password_codes_club on public.password_codes (club_id);
alter table public.password_codes enable row level security;
revoke all on public.password_codes from public, anon, authenticated;

-- The person is told in their own inbox when a code is made, and when it's used, so it can't be done behind their back.
create table public.password_notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  by_club boolean not null default false,
  used boolean not null default false
);
create index password_notices_user on public.password_notices (user_id);
alter table public.password_notices enable row level security;
revoke all on public.password_notices from public, anon, authenticated;
grant select on public.password_notices to authenticated;
create policy "own notices" on public.password_notices for select to authenticated using (user_id = (select auth.uid()));
create policy "two-step" on public.password_notices as restrictive for all to authenticated using ((select public.passed_two_step()));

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
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

-- Has an authenticator that was proved to work. Without one, whoever sets a password could set up their own.
create function public.has_two_step(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.mfa_factors f where f.user_id = p_uid and f.status::text = 'verified');
$$;

-- A code for a member who forgot their password: from their club's president, or from the owner (p_club left out). It isn't
-- enough to get in: that takes their email, and their own authenticator afterwards. Never for the owner's account.
create function public.make_password_code(p_username text, p_club bigint default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid := public.account_of(p_username);
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
begin
  perform public.ready_or_stop();
  if p_club is null then
    perform public.owner_check();
  else
    perform 1 from public.clubs c where c.id = p_club for no key update;
    if public.my_role(p_club) is distinct from 'admin' or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = other)
       or public.is_blocked_between(me, other) then
      return jsonb_build_object('ok', false);
    end if;
  end if;
  if other is null or other = me or exists (select 1 from public.staff s where s.user_id = other)
     or not exists (select 1 from public.profiles p where p.id = other and p.closed_at is null) then
    return jsonb_build_object('ok', false);
  end if;
  if not public.has_two_step(other) then
    return jsonb_build_object('ok', false, 'why', 'twostep');
  end if;
  if not public.safety_try('pwcode', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  for i in 0..9 loop
    -- Byte 6 holds the UUID's fixed version bits: skipped, as in the club's codes.
    v_code := v_code || substr(alphabet, (get_byte(bytes, case when i < 6 then i else i + 1 end) % 32) + 1, 1);
  end loop;
  insert into public.password_codes as t (user_id, code_hash, made_by, club_id) values (other, sha256(convert_to(v_code, 'UTF8')), me, p_club)
    on conflict (user_id) do update set code_hash = excluded.code_hash, made_by = excluded.made_by, club_id = excluded.club_id, made_at = now(), expires_at = now() + interval '1 day';
  insert into public.password_notices (user_id, by_club) values (other, p_club is not null);
  if p_club is null then
    insert into public.owner_actions (action, username) values ('made a new-password code for', public.name_of(other));
  else
    perform public.club_log(p_club, 'made a new-password code for ' || public.name_of(other));
  end if;
  return jsonb_build_object('ok', true, 'code', v_code);
end;
$$;

-- Used signed out. Every refusal is the same answer, so it never says whether an email has an account or a code. Wrong tries aren't
-- counted: ending a code after a few would let a stranger end everyone's, and there are 32^10 codes to guess in a day. It works only
-- while whoever made it could still make it. The new password signs every phone out, and the authenticator is still needed to get in.
create function public.use_password_code(p_email text, p_code text, p_password text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 40), '[^A-Za-z0-9]', '', 'g'));
  k record;
begin
  if char_length(coalesce(p_email, '')) not between 3 and 254 or char_length(coalesce(p_password, '')) < 10 or octet_length(p_password) > 72 then
    return false;
  end if;
  select t.* into k from public.password_codes t join auth.users u on u.id = t.user_id
    where lower(u.email) = lower(trim(p_email)) and t.expires_at > now() and t.code_hash = sha256(convert_to(v_code, 'UTF8')) limit 1 for update of t;
  if not found then
    return false;
  end if;
  if k.club_id is null then
    if not exists (select 1 from public.staff s where s.user_id = k.made_by and s.role = 'owner') then
      return false;
    end if;
  elsif not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = k.club_id and m.user_id = k.made_by and m.role = 'admin')
     or not exists (select 1 from public.club_members m where m.club_id = k.club_id and m.user_id = k.user_id)
     or public.is_blocked_between(k.made_by, k.user_id) then
    return false;
  end if;
  if not public.has_two_step(k.user_id) or exists (select 1 from public.staff s where s.user_id = k.user_id) then
    return false;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = k.user_id;
  if not found then
    return false;
  end if;
  delete from auth.sessions s where s.user_id = k.user_id;
  delete from public.password_codes t where t.user_id = k.user_id;
  insert into public.password_notices (user_id, by_club, used) values (k.user_id, k.club_id is not null, true);
  return true;
end;
$$;

-- As in 0056, and old codes go.
create function public.tidy_password_codes()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.password_codes t where t.expires_at < now();
$$;
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('tidy-password-codes', '37 10 * * *', 'select public.tidy_password_codes()')$cron$;
    exception when others then
      raise warning 'Clearing old password codes could not be scheduled (%). They stop working after a day all the same.', sqlerrm;
    end;
  end if;
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.club_code_opens(text, uuid), public.has_two_step(uuid), public.tidy_password_codes() from public, anon, authenticated;
revoke execute on function public.make_password_code(text, bigint) from public, anon;
revoke execute on function public.use_password_code(text, text, text) from public;
grant execute on function public.make_password_code(text, bigint) to authenticated;
grant execute on function public.use_password_code(text, text, text) to anon, authenticated;
