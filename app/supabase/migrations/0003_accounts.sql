-- Phase 3, first part: accounts, profiles, and what syncs from the practice log and Jump Lab.
-- SECURITY.md sections 1, 2, 3 and 12. Every table starts closed (rules on, nothing granted) and each row can be read and
-- changed only by the account it belongs to, and only after two-step sign-in (the owner, 2026-11-29: required for
-- everyone). Anyone 14 and over can sign up while the "signups" switch is on; while it is off (the live site until the
-- safety list holds), an invite from the owner is needed. Both are checked here in the database, so calling Supabase
-- directly with the public key (or signing in with Google) can't get round them.

-- Sign-ups: off until switched on. On the testing project it is switched on by hand (BUILD.md).
insert into public.kill_switches (name, enabled, note) values ('signups', false, 'On: anyone 14+ may make an account. Off: an invite from the owner is needed.');

create function public.signups_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'signups'), false);
$$;

-- True when this request comes from a session that passed two-step sign-in.
create function public.passed_two_step()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

-- ---------- who may make invites ----------

-- The owner, added by hand after signing up (see BUILD.md). Nobody can read or change this table through the API.
create table public.staff (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('owner'))
);

-- ---------- invites ----------

create table public.invites (
  code text primary key check (code ~ '^[A-Z0-9]{12}$'),
  email text not null check (char_length(email) <= 254 and email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  made_by uuid references auth.users on delete set null,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz,
  used_by uuid references auth.users on delete set null
);

-- ---------- usernames ----------

-- A name's "key": lower case, the usual look-alike digits read as letters ("1", "i" and "l" all count as one), and _
-- dropped, so "c0ach" matches "coach", and "1ce_fan" can't be taken when "ice_fan" exists.
create function public.name_key(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(lower(name), '013457i_', 'oleastl');
$$;

-- Names nobody may use or imitate, and words that may not appear in a name. Both are matched on the name's key.
create table public.reserved_names (word text primary key check (word ~ '^[a-z]+$'));
insert into public.reserved_names (word) values
  ('admin'), ('administrator'), ('coach'), ('staff'), ('skatelodge'), ('support'), ('helpdesk'), ('moderator'),
  ('official'), ('owner'), ('system'), ('usfs'), ('learntoskate'), ('usfigureskating'), ('undefined');
create table public.blocked_words (word text primary key check (word ~ '^[a-z]+$'));
-- Kept short on purpose: a word that hides inside ordinary words (as "kill" does in "skill") would refuse innocent names.
insert into public.blocked_words (word) values
  ('fuck'), ('shit'), ('bitch'), ('cunt'), ('whore'), ('slut'), ('nazi'), ('hitler'), ('nigg'), ('retard'), ('porn');

-- Why a username can't be used, or null if it can. Plain words, shown to the skater.
create function public.username_problem(name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text := public.name_key(coalesce(name, ''));
begin
  if name is null or name !~ '^[a-z0-9_]{3,20}$' then
    return 'A username is 3 to 20 lower-case letters, numbers or _.';
  end if;
  if exists (select 1 from public.reserved_names r where position(public.name_key(r.word) in k) > 0) then
    return 'That name is kept for Skate Lodge itself. Choose another.';
  end if;
  if exists (select 1 from public.blocked_words b where position(public.name_key(b.word) in k) > 0) then
    return 'That name isn''t allowed. Choose another.';
  end if;
  if exists (select 1 from public.profiles p where public.name_key(p.username) = k) then
    return 'That name, or one that looks just like it, is taken.';
  end if;
  return null;
end;
$$;

-- ---------- profiles ----------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  age_band text not null check (age_band in ('14-17', '18+')),
  created_at timestamptz not null default now()
);
create unique index profiles_name_key on public.profiles (public.name_key(username));

-- ---------- the sign-up check ----------

-- Runs inside the sign-up itself: a new account is refused (the whole sign-up undone) unless its username and age answer
-- are allowed and, while sign-ups are switched off, its email has an unused, unexpired invite with the code given. Then the
-- profile is made and any invite used up. A Google sign-in carries no username, so it is refused too.
create function public.on_new_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code text := upper(coalesce(meta ->> 'invite', ''));
  v_name text := lower(coalesce(meta ->> 'username', ''));
  v_band text := coalesce(meta ->> 'age_band', '');
  problem text;
begin
  if not public.signups_open() then
    perform 1 from public.invites i
      where i.code = v_code and i.email = lower(new.email) and i.used_at is null and i.expires_at > now()
      for update;
    if not found then
      raise exception 'Sign-ups aren''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
    end if;
  end if;
  problem := public.username_problem(v_name);
  if problem is not null then
    raise exception '%', problem using errcode = 'P0001';
  end if;
  if v_band not in ('14-17', '18+') then
    raise exception 'Choose 14 to 17, or 18 and over.' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, username, age_band) values (new.id, v_name, v_band);
  update public.invites set used_at = now(), used_by = new.id
    where invites.code = v_code and invites.email = lower(new.email) and invites.used_at is null;
  return new;
end;
$$;

create trigger on_new_account after insert on auth.users for each row execute function public.on_new_account();

-- For the sign-up page, before it asks Supabase: why a username can't be used, and (while sign-ups are switched off)
-- whether an invite fits an email. It says no more than the person holding the invite already knows.
create function public.check_signup(p_code text, p_email text, p_username text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(p_code, '')) > 20 or char_length(coalesce(p_email, '')) > 254 then
    return 'This invite doesn''t match that email.';
  end if;
  if not public.signups_open() and not exists (
    select 1 from public.invites i
    where i.code = upper(p_code) and i.email = lower(p_email) and i.used_at is null and i.expires_at > now()
  ) then
    return 'This invite doesn''t match that email, has been used, or has run out.';
  end if;
  return public.username_problem(lower(coalesce(p_username, '')));
end;
$$;

-- The owner makes an invite for one email. Anyone else is refused.
create function public.make_invite(p_email text, p_days integer default 14)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c text;
begin
  if not public.passed_two_step() or not exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role = 'owner') then
    raise exception 'Only the owner can make invites.' using errcode = '42501';
  end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.invites (code, email, made_by, expires_at)
    values (c, lower(trim(p_email)), auth.uid(), now() + make_interval(days => greatest(1, least(coalesce(p_days, 14), 60))));
  return c;
end;
$$;

-- Whether the signed-in account may make invites (the account page shows the form only then).
create function public.am_i_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.passed_two_step() and exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role = 'owner');
$$;

-- Deleting your own account: the account goes, and every row below goes with it (each references the account with
-- "on delete cascade").
create function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.passed_two_step() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------- what syncs: the practice log ----------

-- An allowlist: these columns and nothing else. Clips, skeleton points, pictures and music never come here.
create table public.practice_plans (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  booked_min integer not null check (booked_min between 5 and 300),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 30),
  updated_at timestamptz not null default now()
);

create table public.practice_sessions (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  date date not null check (date > '2000-01-01'),
  minutes integer not null check (minutes between 0 and 600),
  rink_id text check (char_length(rink_id) <= 40),
  rink_name text check (char_length(rink_name) <= 80),
  note text not null default '' check (char_length(note) <= 1000),
  saved_at timestamptz not null,
  before_account boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.practice_entries (
  user_id uuid not null default auth.uid(),
  session_id text not null,
  position smallint not null check (position between 0 and 59),
  skill_id text not null check (char_length(skill_id) between 1 and 120),
  landed smallint check (landed between 0 and 999),
  two_footed smallint check (two_footed between 0 and 999),
  stepped_out smallint check (stepped_out between 0 and 999),
  under_rotated smallint check (under_rotated between 0 and 999),
  popped smallint check (popped between 0 and 999),
  fell smallint check (fell between 0 and 999),
  stars smallint not null default 0 check (stars between 0 and 5),
  target_landed smallint check (target_landed between 1 and 99),
  target_of smallint check (target_of between 1 and 99),
  target_stars smallint check (target_stars between 1 and 5),
  note text not null default '' check (char_length(note) <= 500),
  primary key (user_id, session_id, position),
  foreign key (user_id, session_id) references public.practice_sessions (user_id, id) on delete cascade,
  check ((target_landed is null) = (target_of is null) and (target_landed is null or target_landed <= target_of))
);

-- ---------- what syncs: Jump Lab's results (never the clip) ----------

create table public.jump_results (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  jump text not null check (jump in ('waltz', 'toe-loop', 'salchow', 'loop', 'flip', 'lutz', 'axel', 'other')),
  level smallint not null check (level between 1 and 4),
  tried numeric(3, 1) not null check (tried between 0.5 and 4.5),
  outcome text not null check (outcome in ('landed', 'two-footed', 'stepped-out', 'under-rotated', 'popped', 'fell')),
  note text not null default '' check (char_length(note) <= 200),
  filmed_at timestamptz,
  rink_id text check (char_length(rink_id) <= 40),
  rink_name text check (char_length(rink_name) <= 80),
  fps numeric(5, 2) check (fps between 1 and 240),
  rough boolean,
  turns numeric(4, 2) check (turns between 0 and 8),
  turns_low numeric(3, 1) check (turns_low between 0 and 9),
  turns_high numeric(3, 1) check (turns_high between 0 and 9),
  clear boolean,
  share numeric(4, 3) check (share between 0 and 1),
  ms_per_frame integer check (ms_per_frame between 0 and 100000),
  -- The skeleton points, so the milestone card and the ghost work on any device (the owner, 2026-11-29). Numbers only:
  -- { w, h, fps, from, frames: [ [[x, y, seen] x 33] or null, ... ] }, at most 8 seconds (480 frames) and 1 MB.
  points jsonb check (points is null or (jsonb_typeof(points) = 'object' and jsonb_typeof(points -> 'frames') = 'array'
    and jsonb_array_length(points -> 'frames') <= 480 and octet_length(points::text) <= 1048576)),
  saved_at timestamptz not null,
  before_account boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- the rules ----------

alter table public.staff enable row level security;
alter table public.invites enable row level security;
alter table public.reserved_names enable row level security;
alter table public.blocked_words enable row level security;
alter table public.profiles enable row level security;
alter table public.practice_plans enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.practice_entries enable row level security;
alter table public.jump_results enable row level security;

revoke all on public.staff, public.invites, public.reserved_names, public.blocked_words, public.profiles,
  public.practice_plans, public.practice_sessions, public.practice_entries, public.jump_results from anon, authenticated;

-- A skater reads their own profile. Changing it, or seeing anyone else's, comes later with its own rules.
grant select on public.profiles to authenticated;
create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- The synced log and results: each skater reads and writes only their own rows.
grant select, insert, update, delete on public.practice_plans, public.practice_sessions, public.practice_entries, public.jump_results to authenticated;
create policy "own plan" on public.practice_plans for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own sessions" on public.practice_sessions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own entries" on public.practice_entries for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own jumps" on public.jump_results for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- And nothing in an account without two-step sign-in. "as restrictive" makes this a must on top of the rules above
-- (Supabase's guide warns that leaving it out would make it an either-or).
create policy "two-step: profiles" on public.profiles as restrictive for all to authenticated using (public.passed_two_step());
create policy "two-step: plans" on public.practice_plans as restrictive for all to authenticated using (public.passed_two_step()) with check (public.passed_two_step());
create policy "two-step: sessions" on public.practice_sessions as restrictive for all to authenticated using (public.passed_two_step()) with check (public.passed_two_step());
create policy "two-step: entries" on public.practice_entries as restrictive for all to authenticated using (public.passed_two_step()) with check (public.passed_two_step());
create policy "two-step: jumps" on public.jump_results as restrictive for all to authenticated using (public.passed_two_step()) with check (public.passed_two_step());
-- staff, invites, reserved_names, blocked_words: no rules for anon or authenticated, so nobody reaches them through the
-- API. The functions above read them on the skater's behalf.

revoke execute on function public.on_new_account() from public, anon, authenticated;
revoke execute on function public.username_problem(text) from public, anon, authenticated;
revoke execute on function public.check_signup(text, text, text) from public;
grant execute on function public.check_signup(text, text, text) to anon, authenticated;
revoke execute on function public.signups_open() from public;
grant execute on function public.signups_open() to anon, authenticated;
revoke execute on function public.passed_two_step() from public;
grant execute on function public.passed_two_step() to anon, authenticated;
revoke execute on function public.make_invite(text, integer) from public, anon;
grant execute on function public.make_invite(text, integer) to authenticated;
revoke execute on function public.am_i_owner() from public, anon;
grant execute on function public.am_i_owner() to authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
