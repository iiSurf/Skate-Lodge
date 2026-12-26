-- 0087: starred shops. Run after plan_coach_name.sql, on the same database.
\set ON_ERROR_STOP 1
create function pg_temp.pid(n text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000087' || n)::uuid $$;
create function pg_temp.as_user(who text, level text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(who), 'role', 'authenticated', 'aal', level)::text, false);
end; $$;
create function pg_temp.must(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.refused(q text, what text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'TEST FAILED: %', what;
end; $$;
grant execute on all functions in schema pg_temp to public;
set session_replication_role = replica;
insert into auth.users (id, email) select pg_temp.pid(x), 'star.' || x || '@example.com' from unnest(array['01', '02']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.pid(x), 'star_' || x, '18+', now() - interval '60 days' from unnest(array['01', '02']) x;
set session_replication_role = default;

select pg_temp.as_user('01');
insert into public.shop_stars (shops, updated_at) values ('["l-kent", "s-12"]', now());
select pg_temp.must((select shops = '["l-kent", "s-12"]'::jsonb from public.shop_stars), 'my stars are kept');
update public.shop_stars set shops = '[]', updated_at = now();
select pg_temp.must((select shops = '[]'::jsonb from public.shop_stars), 'and can all be taken off');
update public.shop_stars set shops = '["l-kent"]', updated_at = now() + interval '3 days';
select pg_temp.must((select updated_at < now() + interval '10 minutes' from public.shop_stars), 'a fast clock is held back');
select pg_temp.refused($q$update public.shop_stars set shops = '["my own words"]'$q$, 'typed words');
select pg_temp.refused($q$update public.shop_stars set shops = '["l-kent", "l-kent"]'$q$, 'the same shop twice');
select pg_temp.refused($q$update public.shop_stars set shops = '[7]'$q$, 'a number');
select pg_temp.refused($q$update public.shop_stars set shops = '{}'$q$, 'not a list');
select pg_temp.refused($q$update public.shop_stars set shops = 'null'$q$, 'nothing');
select pg_temp.refused($q$update public.shop_stars set shops = (select jsonb_agg('s-' || g) from generate_series(1, 101) g)$q$, 'more than 100');

select pg_temp.as_user('02');
select pg_temp.must((select count(*) from public.shop_stars) = 0, 'another skater reads them');
select pg_temp.refused(format('insert into public.shop_stars (user_id, shops, updated_at) values (%L, ''[]'', now())', pg_temp.pid('01')), 'another skater writes them');
select pg_temp.as_user('01', 'aal1');
select pg_temp.must((select count(*) from public.shop_stars) = 0, 'read without two-step sign-in');
set role anon;
select pg_temp.refused('select 1 from public.shop_stars', 'a visitor reads them');
reset role;
select pg_temp.must((select prosrc like '%public.shop_stars%' and prosrc like '%public.toys_won%' from pg_catalog.pg_proc where oid = 'public.start_fresh()'::regprocedure), 'a fresh start clears them, and the rest');
delete from auth.users where id = pg_temp.pid('01');
select pg_temp.must(not exists (select 1 from public.shop_stars where user_id = pg_temp.pid('01')), 'they go with the account');
delete from auth.users where id = pg_temp.pid('02');
select 'shop_stars: all passed' as result;
