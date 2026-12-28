-- Recovery codes (the owner, 2026-12-28, "Build it"): eight one-time codes a skater keeps in their own password app, for a forgotten
-- password or a lost authenticator, with nobody else needed. A club's president helps only when those are lost too, with the one
-- code they could already make (0057). The plan and "What could a stranger do with this?" are in ACCOUNTS.md, "Recovery codes". Run
-- after 0099, before the new pages. Safe while the old pages are live, and safe to run twice.
--
-- The rule everything here keeps: codes from one place never change both the password and the authenticator. A found sheet of codes,
-- or a president alone, would otherwise have the whole account.

insert into public.kill_switches (name, enabled) values ('recovery_codes', true) on conflict (name) do nothing;

-- ---------- tables ----------

-- A set is new until its skater says it's saved; the set before it works until then, so leaving halfway loses nothing.
create table if not exists public.recovery_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  salt uuid not null default gen_random_uuid(),
  made_at timestamptz not null default now(),
  saved_at timestamptz,
  -- Asked once, about a month on, whether they can still be found.
  checked_at timestamptz,
  -- The authenticator was replaced: a new set is asked for.
  renew boolean not null default false
);
create index if not exists recovery_sets_user on public.recovery_sets (user_id);
create table if not exists public.recovery_codes (
  set_id uuid not null references public.recovery_sets on delete cascade,
  n smallint not null check (n between 1 and 8),
  code_hash bytea not null,
  used_at timestamptz,
  primary key (set_id, n)
);
-- A password set with a code, until its person signs in with their own authenticator. by_who: 'own', one of their recovery codes;
-- 'helper', one from a president or the owner.
create table if not exists public.code_passwords (
  user_id uuid primary key references auth.users on delete cascade,
  by_who text not null check (by_who in ('own', 'helper')),
  at timestamptz not null default now()
);
alter table public.recovery_sets enable row level security;
alter table public.recovery_codes enable row level security;
alter table public.code_passwords enable row level security;
revoke all on public.recovery_sets, public.recovery_codes, public.code_passwords from public, anon, authenticated;

-- What the inbox tells of: a password (as before), an authenticator, or a new set of codes.
alter table public.password_notices add column if not exists what text not null default 'password';
alter table public.password_notices drop constraint if exists password_notices_what_check;
alter table public.password_notices add constraint password_notices_what_check check (what in ('password', 'authenticator', 'codes'));

alter table public.safety_tries drop constraint if exists safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode', 'clipstart', 'life', 'fundraiser', 'date', 'order', 'orderpic', 'hours', 'approve', 'show', 'showstart', 'showwatch', 'showopen', 'dm', 'boardcard', 'newboard', 'clubphoto', 'recovery', 'recoverycheck'));

-- ---------- parts only these functions use ----------

create or replace function public.recovery_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'recovery_codes'), false);
$$;

-- The sign-in asking is still open. A phone keeps its pass for up to an hour after its sign-in was ended, and that isn't enough here.
-- With p_within, it also has to be that new and opened with the password.
create or replace function public.sign_in_open(p_within interval default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.sessions s where s.user_id = auth.uid() and s.id::text = auth.jwt() ->> 'session_id'
    and (p_within is null or s.created_at > now() - p_within))
    and (p_within is null or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a where a ->> 'method' = 'password'));
$$;

-- One of the skater's own codes, used up if it's right.
create or replace function public.take_recovery_code(p_uid uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.recovery_on() then
    return false;
  end if;
  update public.recovery_codes c set used_at = now() from public.recovery_sets s
    where s.id = c.set_id and s.user_id = p_uid and c.used_at is null and c.code_hash = sha256(convert_to(s.salt::text || p_code, 'UTF8'));
  return found;
end;
$$;

-- A president's or the owner's code for this person, with every check 0058 made: whoever made it still may.
create or replace function public.helper_code_good(p_uid uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  k record;
begin
  select t.* into k from public.password_codes t where t.user_id = p_uid and t.expires_at > now() and t.code_hash = sha256(convert_to(p_code, 'UTF8')) for update of t;
  if not found then
    return false;
  end if;
  if k.club_id is null then
    return exists (select 1 from public.staff s where s.user_id = k.made_by and s.role = 'owner');
  end if;
  return exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = k.club_id and m.user_id = k.made_by and m.role = 'admin')
    and exists (select 1 from public.club_members m where m.club_id = k.club_id and m.user_id = k.user_id)
    and not public.is_blocked_between(k.made_by, k.user_id)
    and exists (select 1 from public.clubs c where c.id = k.club_id and c.status = 'approved' and c.checked_at is not null);
end;
$$;

-- ---------- a forgotten password ----------

-- As in 0058, and a skater's own recovery code (12 letters and numbers; a president's is 10) works too: one password a day that way, so
-- a found sheet can't be spent at once. Every refusal is the same.
create or replace function public.use_password_code(p_email text, p_code text, p_password text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 40), '[^A-Za-z0-9]', '', 'g'));
  v_own boolean := char_length(v_code) = 12;
  who uuid;
  v_club boolean := false;
begin
  if char_length(coalesce(p_email, '')) not between 3 and 254 or char_length(coalesce(p_password, '')) < 10 or octet_length(p_password) > 72 then
    return false;
  end if;
  select u.id into who from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if who is null or not public.has_two_step(who) or exists (select 1 from public.staff s where s.user_id = who) then
    return false;
  end if;
  if v_own then
    -- Looked at before anything is held or used up, so a wrong code costs its person nothing.
    if not exists (select 1 from public.recovery_codes c join public.recovery_sets s on s.id = c.set_id
        where s.user_id = who and c.used_at is null and c.code_hash = sha256(convert_to(s.salt::text || v_code, 'UTF8'))) then
      return false;
    end if;
    perform 1 from auth.users u where u.id = who for update;
    if exists (select 1 from public.code_passwords p where p.user_id = who and p.by_who = 'own' and p.at > now() - interval '1 day') then
      return false;
    end if;
    if not public.take_recovery_code(who, v_code) then
      return false;
    end if;
  else
    if not public.helper_code_good(who, v_code) then
      return false;
    end if;
    v_club := exists (select 1 from public.password_codes t where t.user_id = who and t.club_id is not null);
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = who;
  delete from auth.sessions s where s.user_id = who;
  delete from public.password_codes t where t.user_id = who;
  insert into public.code_passwords as p (user_id, by_who) values (who, case when v_own then 'own' else 'helper' end)
    on conflict (user_id) do update set by_who = excluded.by_who, at = now();
  insert into public.password_notices (user_id, by_club, used) values (who, v_club, true);
  return true;
end;
$$;

-- ---------- a lost authenticator ----------

-- For someone who has just signed in with their password and can't give the 6 digits. The new password, every sign-in ended and the old
-- authenticator gone are one step: for a moment only the password guards the account, so it has to be one nobody else has.
create or replace function public.swap_authenticator(p_code text, p_password text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 40), '[^A-Za-z0-9]', '', 'g'));
  v_own boolean := char_length(v_code) = 12;
  v_club boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  -- Within the hour, with the password. A sign-in ended since, or left open for days, asks again.
  if not public.sign_in_open('1 hour') then
    return jsonb_build_object('ok', false, 'why', 'again');
  end if;
  if char_length(coalesce(p_password, '')) < 10 or octet_length(p_password) > 72 then
    return jsonb_build_object('ok', false, 'why', 'password');
  end if;
  perform 1 from auth.users u where u.id = me for update;
  if not public.has_two_step(me) or exists (select 1 from public.staff s where s.user_id = me) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  if exists (select 1 from auth.users u where u.id = me and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)) then
    return jsonb_build_object('ok', false, 'why', 'same');
  end if;
  if exists (select 1 from public.code_passwords p where p.user_id = me and p.by_who = case when v_own then 'own' else 'helper' end) then
    return jsonb_build_object('ok', false, 'why', 'both');
  end if;
  if v_own then
    if not public.take_recovery_code(me, v_code) then
      return jsonb_build_object('ok', false, 'why', 'code');
    end if;
  else
    if not public.helper_code_good(me, v_code) then
      return jsonb_build_object('ok', false, 'why', 'code');
    end if;
    v_club := exists (select 1 from public.password_codes t where t.user_id = me and t.club_id is not null);
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = me;
  delete from auth.sessions s where s.user_id = me;
  delete from auth.mfa_factors f where f.user_id = me;
  delete from public.password_codes t where t.user_id = me;
  -- The lost phone may have had the codes on it too, so the rest of them stop, and a new set is asked for.
  update public.recovery_codes c set used_at = now() from public.recovery_sets s where s.id = c.set_id and s.user_id = me and c.used_at is null;
  update public.recovery_sets s set renew = true where s.user_id = me;
  insert into public.password_notices (user_id, by_club, used, what) values (me, v_club, true, 'authenticator');
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- a skater's own set ----------

-- What Profile shows: how many are left, whether to ask for a set to be saved (ask; must, when the old authenticator went), and
-- whether to ask once if they can still be found (find). none: the owner, or the switch is off.
create or replace function public.recovery_status()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s record;
begin
  perform public.ready_or_stop();
  -- Here with their own authenticator, on a sign-in that is still open: a password set with a code before it is theirs.
  if public.sign_in_open() then
    delete from public.code_passwords p where p.user_id = me;
  end if;
  if not public.recovery_on() or exists (select 1 from public.staff x where x.user_id = me) then
    return jsonb_build_object('none', true);
  end if;
  select t.* into s from public.recovery_sets t where t.user_id = me and t.saved_at is not null order by t.saved_at desc limit 1;
  if not found then
    return jsonb_build_object('ask', true, 'left', 0, 'must', exists (select 1 from public.recovery_sets t where t.user_id = me and t.renew));
  end if;
  return jsonb_build_object('ask', s.renew, 'must', s.renew, 'left', (select count(*) from public.recovery_codes c where c.set_id = s.id and c.used_at is null),
    'used', (select coalesce(jsonb_agg(c.n order by c.n), '[]'::jsonb) from public.recovery_codes c where c.set_id = s.id and c.used_at is not null),
    'find', s.checked_at is null and s.saved_at < now() - interval '30 days');
end;
$$;

-- Eight new codes, seen this once: only scrambled ones are kept. The authenticator's code must be recent: within the hour for a first
-- set (it's part of signing up), within five minutes for another, so a phone left open isn't enough.
create or replace function public.make_recovery_codes()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  v_code text;
  v_codes text[] := '{}';
  v_set public.recovery_sets;
begin
  perform public.ready_or_stop();
  if not public.recovery_on() or exists (select 1 from public.staff s where s.user_id = me) then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if not public.sign_in_open() or not public.code_given_recently(case when exists (select 1 from public.recovery_sets s where s.user_id = me and s.saved_at is not null) then 300 else 3600 end) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  -- This also holds the skater's own row, so two tabs at once make their sets one after the other.
  if not public.safety_try('recovery', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  delete from public.recovery_sets s where s.user_id = me and s.saved_at is null;
  insert into public.recovery_sets (user_id) values (me) returning * into v_set;
  for i in 1..8 loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := '';
    for j in 0..11 loop
      -- Byte 6 holds the UUID's fixed version bits: skipped, as in the club's codes.
      v_code := v_code || substr(alphabet, (get_byte(bytes, case when j < 6 then j else j + 1 end) % 32) + 1, 1);
    end loop;
    v_codes := v_codes || v_code;
    insert into public.recovery_codes (set_id, n, code_hash) values (v_set.id, i, sha256(convert_to(v_set.salt::text || v_code, 'UTF8')));
  end loop;
  return jsonb_build_object('ok', true, 'set', v_set.id, 'codes', to_jsonb(v_codes));
end;
$$;

-- "They're in": this set is the one, and the ones before it stop. False when another tab has made a newer set since.
create or replace function public.recovery_saved(p_set uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  update public.recovery_sets s set saved_at = now() where s.id = p_set and s.user_id = me and s.saved_at is null;
  if not found then
    return exists (select 1 from public.recovery_sets s where s.id = p_set and s.user_id = me);
  end if;
  delete from public.recovery_sets s where s.user_id = me and s.id <> p_set;
  -- Said in the inbox, unless it's the first set of an account being made right now: someone else may be holding this phone.
  if found or exists (select 1 from auth.users u where u.id = me and u.created_at < now() - interval '1 day') then
    insert into public.password_notices (user_id, used, what) values (me, true, 'codes');
  end if;
  return true;
end;
$$;

-- "Check one": whether a code would still work, without using it. p_code left out: "I know where they are".
create or replace function public.check_recovery_code(p_code text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 40), '[^A-Za-z0-9]', '', 'g'));
begin
  perform public.ready_or_stop();
  if p_code is not null then
    if not public.safety_try('recoverycheck', 30) then
      return jsonb_build_object('ok', false, 'why', 'limit');
    end if;
    if not exists (select 1 from public.recovery_codes c join public.recovery_sets s on s.id = c.set_id
        where s.user_id = me and s.saved_at is not null and c.used_at is null and c.code_hash = sha256(convert_to(s.salt::text || v_code, 'UTF8'))) then
      return jsonb_build_object('ok', false, 'why', 'code');
    end if;
  end if;
  update public.recovery_sets s set checked_at = now() where s.user_id = me;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- words inside functions made before ----------

-- As 0075 does: only these words change, and who may call each stays as it was.
do $do$
declare
  pair record;
  def text;
begin
  for pair in select * from (values
      -- A president of a club that isn't checked yet was told only that it can't be done.
      ('public.make_password_code(text,bigint)',
       $w$    perform 1 from public.clubs c where c.id = p_club for no key update;$w$,
       $w$    perform 1 from public.clubs c where c.id = p_club for no key update;
    if public.my_role(p_club) = 'admin' and not public.club_checked(p_club) then
      return jsonb_build_object('ok', false, 'why', 'unchecked');
    end if;$w$),
      ('public.inbox_items(uuid)',
       $w$      case when w.used then 'Your password was changed with a code' else 'A code for a new password was made for you' end,
      case when w.used then 'If that wasn''t you, tell Skate Lodge.' when$w$,
       $w$      case when w.what = 'codes' then 'You have new recovery codes' when w.what = 'authenticator' then 'Your authenticator was replaced with a code' when w.used then 'Your password was changed with a code' else 'A code for a new password was made for you' end,
      case when w.used then 'If that wasn''t you, change your password and make new recovery codes.' when$w$)
    ) as v(fn, old, new) loop
    def := pg_catalog.pg_get_functiondef(pair.fn::regprocedure);
    if position(pair.new in def) = 0 then
      if position(pair.old in def) = 0 then
        raise exception 'These words are not in %: %', pair.fn, pair.old;
      end if;
      execute replace(def, pair.old, pair.new);
    end if;
  end loop;
end;
$do$;

-- ---------- who may call what ----------

revoke execute on function public.recovery_on(), public.sign_in_open(interval), public.take_recovery_code(uuid, text), public.helper_code_good(uuid, text) from public, anon, authenticated;
revoke execute on function public.use_password_code(text, text, text) from public;
grant execute on function public.use_password_code(text, text, text) to anon, authenticated;
revoke execute on function public.swap_authenticator(text, text), public.recovery_status(), public.make_recovery_codes(), public.recovery_saved(uuid), public.check_recovery_code(text) from public, anon;
grant execute on function public.swap_authenticator(text, text), public.recovery_status(), public.make_recovery_codes(), public.recovery_saved(uuid), public.check_recovery_code(text) to authenticated;
