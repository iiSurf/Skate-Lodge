-- Tries to break the age rule in a real Postgres (CI runs it after the other checks). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.try_signup(uid uuid, mail text, meta jsonb) returns text language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data) values (uid, mail, meta);
  return null;
exception when others then
  return sqlerrm;
end;
$$;
-- A month and year of birth, as a page from before 0063 sends them, for someone born that many months before this month.
create function pg_temp.born(months_ago int) returns jsonb language sql as $$
  select json_build_object('birth_year', extract(year from d)::text, 'birth_month', extract(month from d)::text)::jsonb
  from (select (date_trunc('month', (now() at time zone 'America/Los_Angeles')::date) - make_interval(months => months_ago))::date d) x;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';

do $$
declare msg text;
begin
  -- Under 13, and in the month of the 13th birthday (the day isn't asked): refused, and nothing kept.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003a1', 'young.one@example.com', pg_temp.born(12 * 12 + 6));
  if msg is null or msg !~ 'aren''t available' then raise exception 'TEST FAILED: a 12-year-old''s sign-up went in (%)', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003a2', 'young.two@example.com', pg_temp.born(13 * 12));
  if msg is null or msg !~ 'aren''t available' then raise exception 'TEST FAILED: a sign-up in the 13th birthday month went in (%)', msg; end if;
  if exists (select 1 from auth.users where id in ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003a2'))
     or exists (select 1 from public.signup_ages where user_id in ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003a2')) then
    raise exception 'TEST FAILED: a refused sign-up left something behind';
  end if;
  -- No birth date, a month that isn't one, a future date, or something that isn't a number: refused.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003a3', 'no.age@example.com', '{"invite":"x"}');
  if msg is null or msg !~ 'how old' then raise exception 'TEST FAILED: a sign-up with no age went in (%)', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003a3', 'no.age@example.com', '{"birth_year":"1990","birth_month":"13"}');
  if msg is null then raise exception 'TEST FAILED: month 13 went in'; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003a3', 'no.age@example.com', pg_temp.born(-2));
  if msg is null then raise exception 'TEST FAILED: a birth date in the future went in'; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003a3', 'no.age@example.com', '{"birth_year":"19x0","birth_month":"1"}');
  if msg is null then raise exception 'TEST FAILED: a year with a letter in it went in'; end if;
  -- The page's own answer: one of the two groups, and nothing else.
  foreach msg in array array['under-13', 'young', '14-17', '', '18'] loop
    if pg_temp.try_signup('00000000-0000-0000-0000-0000000003a3', 'no.age@example.com', jsonb_build_object('age_band', msg)) is null then raise exception 'TEST FAILED: the age group "%" went in', msg; end if;
  end loop;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003c1', 'says.teen@example.com', '{"age_band":"13-17"}');
  if msg is not null then raise exception 'TEST FAILED: 13 to 17 was refused: %', msg; end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003c2', 'says.adult@example.com', '{"age_band":"18+"}');
  if msg is not null then raise exception 'TEST FAILED: 18 and over was refused: %', msg; end if;
  if (select string_agg(age_band, ',' order by user_id) from public.signup_ages where user_id in ('00000000-0000-0000-0000-0000000003c1', '00000000-0000-0000-0000-0000000003c2')) is distinct from '13-17,18+' then
    raise exception 'TEST FAILED: the group isn''t the one that was chosen';
  end if;
  -- Both at once: the month and year decide, so a changed page can't lift a 13-year-old, or a 12-year-old, with the other.
  if pg_temp.try_signup('00000000-0000-0000-0000-0000000003a3', 'no.age@example.com', pg_temp.born(12 * 12) || '{"age_band":"18+"}') is null then raise exception 'TEST FAILED: a 12-year-old went in by adding 18 and over'; end if;
  -- An old page. The month after the 13th birthday month: in, as 13 to 17, and the birth date isn't kept.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003b1', 'teen@example.com', pg_temp.born(13 * 12 + 1));
  if msg is not null then raise exception 'TEST FAILED: a 13-year-old was refused: %', msg; end if;
  if (select age_band from public.signup_ages where user_id = '00000000-0000-0000-0000-0000000003b1') is distinct from '13-17' then
    raise exception 'TEST FAILED: a 13-year-old wasn''t 13 to 17';
  end if;
  if (select raw_user_meta_data ?| array['birth_year', 'birth_month'] from auth.users where id = '00000000-0000-0000-0000-0000000003b1') then
    raise exception 'TEST FAILED: the birth date was kept with the account';
  end if;
  -- An adult: 18 and over. A month short of 18: still 13 to 17.
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003b2', 'adult@example.com', pg_temp.born(18 * 12 + 1));
  if msg is not null or (select age_band from public.signup_ages where user_id = '00000000-0000-0000-0000-0000000003b2') <> '18+' then
    raise exception 'TEST FAILED: an 18-year-old wasn''t 18 and over (%)', msg;
  end if;
  msg := pg_temp.try_signup('00000000-0000-0000-0000-0000000003b3', 'nearly@example.com', pg_temp.born(18 * 12));
  if msg is not null or (select age_band from public.signup_ages where user_id = '00000000-0000-0000-0000-0000000003b3') <> '13-17' then
    raise exception 'TEST FAILED: someone in their 18th birthday month was counted 18 and over (%)', msg;
  end if;
end;
$$;

-- ---------- the profile takes the band from the sign-up, whatever the page says ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000003b1');
do $$
declare msg text;
begin
  begin
    perform 1 from public.signup_ages;
    raise exception 'TEST FAILED: a skater could read sign-up ages';
  exception when insufficient_privilege then null;
  end;
  msg := public.create_my_profile('teen_skater', '18+');
  if msg is not null then raise exception 'TEST FAILED: the teen''s profile was refused: %', msg; end if;
end;
$$;
reset role;
do $$
begin
  if (select age_band from public.profiles where id = '00000000-0000-0000-0000-0000000003b1') <> '13-17' then
    raise exception 'TEST FAILED: saying 18 and over on the page made a 13-year-old an adult';
  end if;
  if exists (select 1 from public.signup_ages where user_id = '00000000-0000-0000-0000-0000000003b1') then
    raise exception 'TEST FAILED: the sign-up age stayed after the profile was made';
  end if;
  if exists (select 1 from public.profiles where age_band = '14-17') then raise exception 'TEST FAILED: a 14 to 17 band is left'; end if;
  begin
    update public.profiles set age_band = '14-17' where id = '00000000-0000-0000-0000-0000000003b1';
    raise exception 'TEST FAILED: the old band 14 to 17 was accepted';
  exception when check_violation then null;
  end;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

-- ---------- turning 18 (0063) ----------
-- A code from the last 5 minutes, as Supabase writes it into the sign-in.
create function pg_temp.act_with_code(uid uuid, seconds_ago int) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - seconds_ago)))::text, false);
end;
$$;
select pg_temp.act_with_code('00000000-0000-0000-0000-0000000003b1', 900);
do $$ begin perform public.i_am_18(); raise exception 'TEST FAILED: turned 18 with an old code'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.profiles set age_band = '18+' where username = 'teen_skater'; raise exception 'TEST FAILED: a skater changed the group directly'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin if (select age_band from public.profiles where username = 'teen_skater') <> '13-17' then raise exception 'TEST FAILED: the group changed without a code'; end if; end $$;
select pg_temp.act_with_code('00000000-0000-0000-0000-0000000003b1', 10);
do $$ begin
  if public.i_am_18() is not true then raise exception 'TEST FAILED: a skater of 13 to 17 can''t say they turned 18'; end if;
  if public.i_am_18() is not false then raise exception 'TEST FAILED: it works twice'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.profiles where age_band = '18+' and username = 'teen_skater') <> 1 then raise exception 'TEST FAILED: turning 18 didn''t move the skater'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and column_name in ('adult_from', 'birth_year', 'birth_month')) then raise exception 'TEST FAILED: a birth month has a place to be kept'; end if;
end $$;
set role anon;
do $$ begin perform public.i_am_18(); raise exception 'TEST FAILED: a visitor can call it'; exception when insufficient_privilege then null; end $$;
reset role;
update public.kill_switches set enabled = false where name = 'signups';

select 'all age checks passed' as result;
