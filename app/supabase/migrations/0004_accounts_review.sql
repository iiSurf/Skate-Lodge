-- Accounts, after their security review (LOG.md, 2026-11-29). Runs after 0003, which is already in the testing project.
--
-- 1. The username and age answer are chosen after two-step sign-in, not sent with the sign-up. A stranger who signs up
--    first with someone else's email can no longer give that account their own username or a false age answer.
-- 2. Nothing in an account opens until it has a profile too (two-step sign-in, then the username and age answer).
-- 3. Only email accounts: no anonymous or phone-only accounts get in, even with sign-ups open.
-- 4. Deleting the account needs the code given in the last 5 minutes, not only at some sign-in.
-- 5. Limits on how much one account can keep, so one account can't fill the database.
-- 6. More look-alike letters, and no unbounded work on a long username.
-- 7. The server's own time on every synced row; no anonymous username lookups.

-- ---------- 6. look-alikes ----------

-- A name's plain key: lower case, look-alike digits read as letters (0 o, 1 l, 2 z, 3 e, 4 a, 5 s, 7 t, 8 b, 9 g),
-- "i" read as "l", and _ dropped. Blocked words are matched on this.
create function public.plain_key(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(lower(name), '012345789i_', 'olzeastbgl');
$$;

-- The look-alike key adds letter pairs that read as one letter ("rn" as m, "vv" as w). Reserved names and names already
-- taken are matched on this. (Not used for blocked words: "porn" would become "pom" and refuse innocent names.)
create or replace function public.name_key(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select public.plain_key(replace(replace(lower(name), 'rn', 'm'), 'vv', 'w'));
$$;
reindex index public.profiles_name_key;

create or replace function public.username_problem(name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text;
begin
  -- The shape first, so a long string never reaches the key or the lookups.
  if name is null or char_length(name) > 20 or name !~ '^[a-z0-9_]{3,20}$' then
    return 'A username is 3 to 20 lower-case letters, numbers or _.';
  end if;
  k := public.name_key(name);
  if exists (select 1 from public.reserved_names r where position(public.name_key(r.word) in k) > 0) then
    return 'That name is kept for Skate Lodge itself. Choose another.';
  end if;
  if exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in public.plain_key(name)) > 0) then
    return 'That name isn''t allowed. Choose another.';
  end if;
  if exists (select 1 from public.profiles p where public.name_key(p.username) = k) then
    return 'That name, or one that looks just like it, is taken.';
  end if;
  return null;
end;
$$;

-- ---------- 1 and 3. signing up: an email and, while sign-ups are off, an invite. Nothing else. ----------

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
    if not found then
      raise exception 'Sign-ups aren''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
    end if;
    update public.invites set used_at = now(), used_by = new.id
      where invites.code = v_code and invites.email = lower(new.email) and invites.used_at is null;
  end if;
  -- The profile (username and age answer) is made later, by the skater, after two-step sign-in: create_my_profile.
  return new;
end;
$$;

-- The old check took a username from anyone, which let strangers test names as often as they liked. Now only the
-- invite is checked before signing up, and only while sign-ups are switched off.
drop function public.check_signup(text, text, text);
create function public.check_invite(p_code text, p_email text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.signups_open() then
    return null;
  end if;
  if char_length(coalesce(p_code, '')) > 20 or char_length(coalesce(p_email, '')) > 254 or not exists (
    select 1 from public.invites i
    where i.code = upper(p_code) and i.email = lower(p_email) and i.used_at is null and i.expires_at > now()
  ) then
    return 'This invite doesn''t match that email, has been used, or has run out.';
  end if;
  return null;
end;
$$;

-- The skater chooses their username and answers the age question, once, after two-step sign-in. Returns why it can't be
-- used, or null when the profile is made.
create function public.create_my_profile(p_username text, p_age_band text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := lower(trim(coalesce(p_username, '')));
  problem text;
begin
  if auth.uid() is null or not public.passed_two_step() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid()) then
    return 'Your username is already chosen.';
  end if;
  if coalesce(p_age_band, '') not in ('14-17', '18+') then
    return 'Choose 14 to 17, or 18 and over.';
  end if;
  problem := public.username_problem(v_name);
  if problem is not null then
    return problem;
  end if;
  insert into public.profiles (id, username, age_band) values (auth.uid(), v_name, p_age_band);
  return null;
exception when unique_violation then
  return 'That name, or one that looks just like it, is taken.';
end;
$$;

-- ---------- 2. an account opens only with two-step sign-in and a profile ----------

create function public.account_ready()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.passed_two_step() and exists (select 1 from public.profiles p where p.id = auth.uid());
$$;

drop policy "two-step: plans" on public.practice_plans;
drop policy "two-step: sessions" on public.practice_sessions;
drop policy "two-step: entries" on public.practice_entries;
drop policy "two-step: jumps" on public.jump_results;
create policy "ready: plans" on public.practice_plans as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: sessions" on public.practice_sessions as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: entries" on public.practice_entries as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: jumps" on public.jump_results as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));

-- ---------- 4. deleting the account: the code again, just before ----------

-- True when this sign-in's token shows the authenticator code was given in the last p_seconds (30 to 3,600). Supabase
-- lists how a sign-in was proved in the token's "amr" claim: [{ "method": "totp", "timestamp": <seconds> }, ...]
-- (docs, guides/auth/jwt-fields, read 2026-11-29).
create function public.code_given_recently(p_seconds integer default 300)
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.passed_two_step() and exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' = 'totp'
      and (a ->> 'timestamp') ~ '^[0-9]{1,12}$'
      and (a ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - greatest(30, least(coalesce(p_seconds, 300), 3600))
  );
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.code_given_recently(300) then
    raise exception 'Type your code again first.' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------- 5. how much one account can keep ----------

-- Dates and times inside a sensible range, and the plan's items no bigger than a plan needs.
alter table public.practice_plans add constraint plans_items_size check (octet_length(items::text) <= 16384);
alter table public.practice_sessions add constraint sessions_date_range check (date < '2100-01-01'),
  add constraint sessions_saved_range check (saved_at between '2000-01-01' and '2100-01-01');
alter table public.jump_results add constraint jumps_saved_range check (saved_at between '2000-01-01' and '2100-01-01'),
  add constraint jumps_filmed_range check (filmed_at is null or filmed_at between '2000-01-01' and '2100-01-01');

-- Rows per account: 5,000 sessions, 20,000 practice entries, 2,000 Jump Lab results. Changing a row that's already
-- there is never refused.
create function public.under_the_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
  cap integer;
begin
  if tg_table_name = 'practice_sessions' then
    cap := 5000;
    if exists (select 1 from public.practice_sessions s where s.user_id = new.user_id and s.id = new.id) then return new; end if;
    select count(*) into n from public.practice_sessions s where s.user_id = new.user_id;
  elsif tg_table_name = 'practice_entries' then
    cap := 20000;
    if exists (select 1 from public.practice_entries e where e.user_id = new.user_id and e.session_id = new.session_id and e.position = new.position) then return new; end if;
    select count(*) into n from public.practice_entries e where e.user_id = new.user_id;
  elsif tg_table_name = 'jump_results' then
    cap := 2000;
    if exists (select 1 from public.jump_results j where j.user_id = new.user_id and j.id = new.id) then return new; end if;
    select count(*) into n from public.jump_results j where j.user_id = new.user_id;
  else
    return new;
  end if;
  if n >= cap then
    raise exception 'This account has reached its limit of % here.', cap using errcode = '54000';
  end if;
  return new;
end;
$$;
create trigger sessions_limit before insert on public.practice_sessions for each row execute function public.under_the_limit();
create trigger entries_limit before insert on public.practice_entries for each row execute function public.under_the_limit();
create trigger jumps_limit before insert on public.jump_results for each row execute function public.under_the_limit();

-- Skeleton points: at most 25 MB (as stored) per account. Past that, a result is still kept with its numbers, without
-- its points; the phone keeps its own copy.
create function public.points_within_budget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.points is not null and (
    select coalesce(sum(pg_column_size(j.points)), 0) from public.jump_results j where j.user_id = new.user_id and j.id <> new.id
  ) + pg_column_size(new.points) > 25 * 1024 * 1024 then
    new.points := null;
  end if;
  return new;
end;
$$;
create trigger jumps_points_budget before insert or update on public.jump_results for each row execute function public.points_within_budget();

-- ---------- 7. the server's own time on synced rows ----------

-- synced_at is the server's clock, whatever the phone sends. (saved_at and before_account come from the phone: anything
-- that ever awards points must not trust them. BUILD.md phase 3.)
create function public.stamp_synced_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.synced_at := now();
  return new;
end;
$$;
create trigger sessions_synced_at before insert or update on public.practice_sessions for each row execute function public.stamp_synced_at();
create trigger jumps_synced_at before insert or update on public.jump_results for each row execute function public.stamp_synced_at();

-- ---------- who may call what ----------

revoke execute on function public.check_invite(text, text) from public;
grant execute on function public.check_invite(text, text) to anon, authenticated;
revoke execute on function public.create_my_profile(text, text) from public, anon;
grant execute on function public.create_my_profile(text, text) to authenticated;
revoke execute on function public.account_ready() from public, anon;
grant execute on function public.account_ready() to authenticated;
revoke execute on function public.code_given_recently(integer) from public, anon;
grant execute on function public.code_given_recently(integer) to authenticated;
revoke execute on function public.under_the_limit() from public, anon, authenticated;
revoke execute on function public.points_within_budget() from public, anon, authenticated;
revoke execute on function public.stamp_synced_at() from public, anon, authenticated;
