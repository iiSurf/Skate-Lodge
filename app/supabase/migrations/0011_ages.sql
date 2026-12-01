-- Ages (the owner, 2026-11-30): accounts from 13, in place of 14. Under 13 there is no account, because COPPA needs a
-- parent's provable consent before anything personal is collected from a child under 13 (the FTC's COPPA FAQ, read
-- 2026-11-30). The age is asked neutrally, before anything else: month and year of birth, typed freely (the same FAQ).
-- The database decides, when the account is made: under 13 is refused and nothing is kept. Only the band and the month
-- the skater turns 18 are kept, never the birth date.

-- ---------- the bands: 13 to 17, or 18 and over ----------

alter table public.profiles drop constraint profiles_age_band_check;
update public.profiles set age_band = '13-17' where age_band = '14-17';
alter table public.profiles add constraint profiles_age_band_check check (age_band in ('13-17', '18+'));
-- The first day of the month after the skater's 18th birthday month; null for accounts made before this change.
alter table public.profiles add column adult_from date;

-- ---------- at sign-up ----------

-- What the sign-up gave, kept only until the profile is made (create_my_profile moves it into the profile). The link
-- to the account is checked when the sign-up finishes, so this row can be written before the account row exists.
create table public.signup_ages (
  user_id uuid primary key references auth.users on delete cascade deferrable initially deferred,
  age_band text not null check (age_band in ('13-17', '18+')),
  adult_from date not null
);
alter table public.signup_ages enable row level security;
revoke all on public.signup_ages from public, anon, authenticated;

-- Runs before the account row is written. Month and year of birth must be there and make sense; a skater is 13 from the
-- month after their 13th birthday month (the day isn't asked, so the birthday month itself is treated as not yet), and
-- 18 the same way. The birth date is taken out of the account's details before they are saved.
create function public.on_new_account_age()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  y int;
  m int;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  born date;
begin
  if coalesce(meta ->> 'birth_year', '') !~ '^[0-9]{4}$' or coalesce(meta ->> 'birth_month', '') !~ '^[0-9]{1,2}$' then
    raise exception 'Type the month and year you were born.' using errcode = 'P0001';
  end if;
  y := (meta ->> 'birth_year')::int;
  m := (meta ->> 'birth_month')::int;
  if m not between 1 and 12 or y < 1900 then
    raise exception 'Type the month and year you were born.' using errcode = 'P0001';
  end if;
  born := make_date(y, m, 1);
  if born > today then
    raise exception 'Type the month and year you were born.' using errcode = 'P0001';
  end if;
  if (born + interval '13 years 1 month')::date > today then
    raise exception 'Skate Lodge accounts aren''t available yet.' using errcode = 'P0001';
  end if;
  insert into public.signup_ages (user_id, age_band, adult_from)
  values (new.id,
          case when (born + interval '18 years 1 month')::date <= today then '18+' else '13-17' end,
          (born + interval '18 years 1 month')::date);
  new.raw_user_meta_data := meta - 'birth_year' - 'birth_month' - 'age_band';
  return new;
end;
$$;
revoke execute on function public.on_new_account_age() from public, anon, authenticated;
create trigger on_new_account_age before insert on auth.users for each row execute function public.on_new_account_age();

-- ---------- the profile takes the band from the sign-up ----------

-- p_age_band stays in the signature so a page from before this change still reaches it; it is no longer used.
create or replace function public.create_my_profile(p_username text, p_age_band text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := lower(trim(coalesce(p_username, '')));
  a record;
  problem text;
begin
  if auth.uid() is null or not public.passed_two_step() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid()) then
    return 'Your username is already chosen.';
  end if;
  select * into a from public.signup_ages s where s.user_id = auth.uid();
  if not found then
    return 'Your age wasn''t recorded when you signed up. Delete this account and make it again.';
  end if;
  problem := public.username_problem(v_name);
  if problem is not null then
    return problem;
  end if;
  insert into public.profiles (id, username, age_band, adult_from)
  values (auth.uid(), v_name,
          case when a.adult_from <= (now() at time zone 'America/Los_Angeles')::date then '18+' else a.age_band end,
          a.adult_from);
  delete from public.signup_ages s where s.user_id = auth.uid();
  return null;
exception when unique_violation then
  return 'That name, or one that looks just like it, is taken.';
end;
$$;

-- ---------- turning 18 ----------

-- Once a day: a skater whose month has come moves to 18 and over.
create function public.grow_up()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with moved as (
    update public.profiles set age_band = '18+'
    where age_band = '13-17' and adult_from is not null and adult_from <= (now() at time zone 'America/Los_Angeles')::date
    returning 1)
  select count(*)::int from moved;
$$;
revoke execute on function public.grow_up() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('grow-up', '17 8 * * *', 'select public.grow_up()')$cron$;
    exception when others then
      raise warning 'Turning 18 could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
