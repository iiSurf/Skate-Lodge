-- Skate Lodge doesn't hold anyone's month and year of birth (the owner, 2026-12-23: "we do not need to have this information at all").
-- Sign-up sends one of two age groups, 13 to 17 or 18 and over, and that is all that's kept. Before this, the birth date was left in two
-- places: adult_from, the month each skater turns 18, and Supabase's own sign-in tables, which keep what the page sent (found by the
-- safety check of the same day). Run after 0062, and before the pages that ask the new question. Safe while the old pages are live, and
-- safe to run twice.

-- Stops here, changing nothing, if this project doesn't let us clean Supabase's two tables, or would hide their rows from us.
do $$
begin
  if not has_table_privilege('auth.identities', 'trigger') or not has_table_privilege('auth.identities', 'update')
    or not has_table_privilege('auth.users', 'trigger') or not has_table_privilege('auth.users', 'update')
    or row_security_active('auth.identities') or row_security_active('auth.users') then
    raise exception 'This project does not allow cleaning the sign-in tables. Nothing was changed: tell the agent.';
  end if;
end;
$$;

-- ---------- at sign-up ----------

-- Runs before the account row is written (0011). Under 13 there is no account, and nothing is kept.
create or replace function public.on_new_account_age()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  band text := meta ->> 'age_band';
  y int;
  m int;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  born date;
begin
  -- A page opened before this change still sends a month and year. They are made into an age group here, by 0011's rule, and go no further.
  if meta ?| array['birth_year', 'birth_month'] then
    if coalesce(meta ->> 'birth_year', '') !~ '^[0-9]{4}$' or coalesce(meta ->> 'birth_month', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Say how old you are.' using errcode = 'P0001';
    end if;
    y := (meta ->> 'birth_year')::int;
    m := (meta ->> 'birth_month')::int;
    if m not between 1 and 12 or y < 1900 then
      raise exception 'Say how old you are.' using errcode = 'P0001';
    end if;
    born := make_date(y, m, 1);
    if born > today then
      raise exception 'Say how old you are.' using errcode = 'P0001';
    end if;
    if (born + interval '13 years 1 month')::date > today then
      raise exception 'Skate Lodge accounts aren''t available yet.' using errcode = 'P0001';
    end if;
    band := case when (born + interval '18 years 1 month')::date <= today then '18+' else '13-17' end;
  end if;
  if band is null or band not in ('13-17', '18+') then
    raise exception 'Say how old you are.' using errcode = 'P0001';
  end if;
  insert into public.signup_ages (user_id, age_band) values (new.id, band);
  new.raw_user_meta_data := meta - array['birth_year', 'birth_month', 'age_band'];
  return new;
end;
$$;

-- As in 0046, without the month the skater turns 18. p_age_band is still not used: the group comes from the sign-up.
create or replace function public.create_my_profile(p_username text, p_age_band text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := lower(trim(coalesce(p_username, '')));
  v_band text;
  problem text;
begin
  if auth.uid() is null or not public.passed_two_step() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid()) then
    return 'Your username is already chosen.';
  end if;
  select s.age_band into v_band from public.signup_ages s where s.user_id = auth.uid();
  if not found then
    return 'Your age wasn''t recorded when you signed up. Delete this account and make it again.';
  end if;
  -- Twenty tries a day, so a new account can't test which names are in use one after another (sweep 17).
  if not public.safety_try('name', 20) then
    return 'That''s a lot of names for one day. Try again tomorrow.';
  end if;
  problem := public.username_problem(v_name);
  if problem is not null then
    return problem;
  end if;
  insert into public.profiles (id, username, age_band) values (auth.uid(), v_name, v_band);
  delete from public.signup_ages s where s.user_id = auth.uid();
  return null;
exception when unique_violation then
  return 'That name, or one that looks just like it, is taken.';
end;
$$;

-- ---------- turning 18 ----------

-- The site can't work it out any more, so the skater says so: once, with a code from the last 5 minutes, and never back.
create or replace function public.i_am_18()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.account_ready() or not public.code_given_recently(300) then
    raise exception 'Type your code again first.' using errcode = '42501';
  end if;
  update public.profiles p set age_band = '18+' where p.id = auth.uid() and p.age_band = '13-17';
  return found;
end;
$$;
revoke execute on function public.i_am_18() from public, anon;
grant execute on function public.i_am_18() to authenticated;

-- The nightly job that did it from the birth month.
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'grow-up';
  end if;
end;
$$;
drop function if exists public.grow_up();

-- The month itself, for everyone. This can't be undone.
alter table public.profiles drop column if exists adult_from;
alter table public.signup_ages drop column if exists adult_from;

-- ---------- Supabase's own sign-in tables ----------

-- To undo this part only: drop function public.forget_sign_up_details() cascade;

-- Its sign-in service copies what the page sent into auth.identities, then writes that copy back over auth.users, after our clean-up
-- above has run. So the same things are taken out each time it writes either table. Everything else stays as Supabase wrote it.
create or replace function public.forget_sign_up_details()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'identities' then
    new.identity_data := new.identity_data - array['birth_year', 'birth_month', 'age_band', 'invite'];
  else
    new.raw_user_meta_data := new.raw_user_meta_data - array['birth_year', 'birth_month', 'age_band', 'invite'];
  end if;
  return new;
end;
$$;
revoke execute on function public.forget_sign_up_details() from public, anon, authenticated, service_role;

create or replace trigger forget_sign_up_details before insert or update on auth.identities for each row
  when (new.identity_data ?| array['birth_year', 'birth_month', 'age_band', 'invite']) execute function public.forget_sign_up_details();
-- Only on update: as the account is made, on_new_account_age needs the age and on_new_account the invite. Supabase always writes the
-- account again in the same sign-up, and nothing reads either of them after that.
create or replace trigger forget_sign_up_details before update on auth.users for each row
  when (new.raw_user_meta_data ?| array['birth_year', 'birth_month', 'age_band', 'invite']) execute function public.forget_sign_up_details();

-- Once, for the accounts already here.
update auth.identities set identity_data = identity_data - array['birth_year', 'birth_month', 'age_band', 'invite']
  where identity_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'];
update auth.users set raw_user_meta_data = raw_user_meta_data - array['birth_year', 'birth_month', 'age_band', 'invite']
  where raw_user_meta_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'];
