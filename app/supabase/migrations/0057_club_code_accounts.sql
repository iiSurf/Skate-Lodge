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

-- Accounts made with a code, counted apart from joining, so one code can never make more accounts than the people it is for.
alter table public.club_links add column signed_up integer not null default 0;
alter table public.club_invites add column signed_up_at timestamptz;

-- Takes one place on a club's code. True when the code works right now.
create function public.club_code_opens(p_code text, p_take boolean)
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
  if v_code !~ '^[A-HJ-NP-Z2-9]{10}$' then
    return false;
  end if;
  select l.club_id into v_club from public.club_links l join public.clubs c on c.id = l.club_id and c.status = 'approved'
    where l.code = v_code and l.expires_at > now() and l.used < l.most and l.signed_up < l.most
      and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = l.club_id and m.role = 'admin');
  if found then
    if p_take then
      update public.club_links l set signed_up = l.signed_up + 1 where l.code = v_code and l.expires_at > now() and l.signed_up < l.most;
      return found;
    end if;
    return true;
  end if;
  -- An invite for one person opens one account.
  select i.club_id into v_club from public.club_invites i join public.clubs c on c.id = i.club_id and c.status = 'approved'
    where i.code = v_code and i.used_at is null and i.signed_up_at is null and i.expires_at > now()
      and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
        where m.club_id = i.club_id and m.user_id = i.made_by and (m.role = 'admin' or (m.role = 'coach' and i.role = 'skater')));
  if not found then
    return false;
  end if;
  if p_take then
    update public.club_invites i set signed_up_at = now() where i.code = v_code and i.signed_up_at is null and i.used_at is null;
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
    elsif not public.club_code_opens(v_code, true) then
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
  if char_length(coalesce(p_code, '')) <= 20 and char_length(coalesce(p_email, '')) <= 254 and (public.club_code_opens(p_code, false) or exists (
    select 1 from public.invites i
    where i.code = upper(p_code) and i.email = lower(p_email) and i.used_at is null and i.expires_at > now())) then
    return null;
  end if;
  return 'This code doesn''t match an invite, has been used up, or has run out. Ask your club for a new one.';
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
  made_by uuid references auth.users on delete set null,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 day',
  tries integer not null default 0
);
create index password_codes_made_by on public.password_codes (made_by);
alter table public.password_codes enable row level security;
revoke all on public.password_codes from public, anon, authenticated;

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
    if public.my_role(p_club) is distinct from 'admin' or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = other) then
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
  insert into public.password_codes as t (user_id, code_hash, made_by) values (other, sha256(convert_to(v_code, 'UTF8')), me)
    on conflict (user_id) do update set code_hash = excluded.code_hash, made_by = excluded.made_by, made_at = now(), expires_at = now() + interval '1 day', tries = 0;
  if p_club is null then
    insert into public.owner_actions (action, username) values ('made a new-password code for', public.name_of(other));
  else
    perform public.club_log(p_club, 'made a new-password code for ' || public.name_of(other));
  end if;
  return jsonb_build_object('ok', true, 'code', v_code);
end;
$$;

-- Used signed out. Every refusal is the same answer, so it never says whether an email has an account or a code. Ten wrong tries
-- end the code. The new password signs every phone out, and the authenticator's code is still needed to get in.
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
    where lower(u.email) = lower(trim(p_email)) and t.expires_at > now() and t.tries < 10 limit 1 for update of t;
  if not found then
    return false;
  end if;
  if k.code_hash <> sha256(convert_to(v_code, 'UTF8')) then
    update public.password_codes t set tries = t.tries + 1 where t.user_id = k.user_id;
    return false;
  end if;
  if not public.has_two_step(k.user_id) or exists (select 1 from public.staff s where s.user_id = k.user_id) then
    return false;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = k.user_id;
  delete from auth.sessions s where s.user_id = k.user_id;
  delete from public.password_codes t where t.user_id = k.user_id;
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

revoke execute on function public.club_code_opens(text, boolean), public.has_two_step(uuid), public.tidy_password_codes() from public, anon, authenticated;
revoke execute on function public.make_password_code(text, bigint) from public, anon;
revoke execute on function public.use_password_code(text, text, text) from public;
grant execute on function public.make_password_code(text, bigint) to authenticated;
grant execute on function public.use_password_code(text, text, text) to anon, authenticated;
