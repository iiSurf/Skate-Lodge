-- 10 XP the first time each page is opened (0070). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000070' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000070' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
create function pg_temp.xp() returns integer language sql as $$ select (public.my_progress() ->> 'total')::integer $$;
create function pg_temp.pages() returns text[] language sql as $$ select array['home', 'ice', 'map', 'passport', 'practice', 'skill', 'sessions', 'warmup', 'jumplab', 'music', 'programs', 'journal',
  'coach', 'skates', 'shops', 'messages', 'friends', 'club', 'pond', 'wardrobe', 'trophies', 'account', 'privacy'] $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(x), 'po.' || x || '@example.com' from unnest(array['a1','a2','a3']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), n, '18+', now() - interval '3 days' from (values ('a1','ada_po'),('a2','ben_po'),('a3','cal_po')) v(x, n);

-- ---------- once each ----------
select pg_temp.act_as('a1');
select pg_temp.want(public.my_pages_opened() = '{"ok": true, "pages": {}}'::jsonb and pg_temp.xp() = 0, 'nothing opened yet');
select pg_temp.want(public.page_opened('home') = jsonb_build_object('ok', true, 'new', true, 'pages', jsonb_build_object('home', pg_temp.today())), 'the first time is new');
select pg_temp.want(pg_temp.xp() = 10, '10 XP');
select pg_temp.want(public.page_opened('home') = jsonb_build_object('ok', true, 'new', false, 'pages', jsonb_build_object('home', pg_temp.today())) and pg_temp.xp() = 10, 'the second time pays nothing');
select pg_temp.want(public.page_opened(x) = '{"ok": false}'::jsonb, 'not a page: ' || coalesce(left(x, 20), 'null')) from unnest(array['', 'HOME', 'home ', 'review', 'start', 'probe', repeat('home', 50000), null]) x;
select pg_temp.want(pg_temp.xp() = 10, 'and it pays nothing');
select count(*) from (select public.page_opened(x) from unnest(pg_temp.pages()) x) y;
select pg_temp.want(cardinality(pg_temp.pages()) = 23 and (select count(*) from jsonb_object_keys(public.my_pages_opened() -> 'pages')) = 23 and pg_temp.xp() = 230, '23 pages, 230 XP in all');

-- ---------- beside the day's limit ----------
select pg_temp.want((r ->> 'today')::integer = 0 and (r ->> 'cap')::integer = 300, 'none of the day''s limit is used') from (select public.my_progress() r) x;
reset role;
select pg_temp.want((r ->> 'total')::integer = 310 and (r ->> 'today')::integer = 300, 'a full day keeps its 300, and a page adds its 10')
  from (select public.progress_state(pg_temp.id('a1'), array[(pg_temp.today(), 'jump', 'x', 900, '{}'::jsonb, true)::public.xp_item, (pg_temp.today(), 'page', 'ice', 10, '{}'::jsonb, true)::public.xp_item]) r) x;
insert into public.fresh_ice_days (user_id, day) values (pg_temp.id('a1'), pg_temp.today());
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.xp() = 230, 'and a Fresh Ice day doesn''t double them');

-- ---------- only your own ----------
select pg_temp.act_as('a2');
select pg_temp.want(public.my_pages_opened() = '{"ok": true, "pages": {}}'::jsonb and pg_temp.xp() = 0, 'nobody sees, or gets, another''s');
do $$ begin perform count(*) from public.pages_opened; raise exception 'TEST FAILED: the table is readable'; exception when insufficient_privilege then null; end $$;
do $$ begin insert into public.pages_opened (user_id, page) values (auth.uid(), 'ice'); raise exception 'TEST FAILED: the table can be written to'; exception when insufficient_privilege then null; end $$;
-- Signed in without the code, paused, and signed out.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a2'), 'role', 'authenticated', 'aal', 'aal1')::text, false);
do $$ begin perform public.page_opened('ice'); raise exception 'TEST FAILED: without the code'; exception when insufficient_privilege then null; end $$;
reset role;
update public.profiles set closed_at = now() where id = pg_temp.id('a3');
select pg_temp.act_as('a3');
do $$ begin perform public.page_opened('ice'); raise exception 'TEST FAILED: a paused account'; exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.want(not has_function_privilege('anon', 'public.page_opened(text)', 'execute') and not has_function_privilege('anon', 'public.my_pages_opened()', 'execute'), 'signed out, neither can be asked');

-- ---------- starting fresh, and leaving ----------
select pg_temp.want((select prosrc from pg_catalog.pg_proc where oid = 'public.start_fresh()'::regprocedure) like '%delete from public.pages_opened where user_id = uid;%', 'a fresh start makes every page new again');
delete from auth.users where id = pg_temp.id('a1');
select pg_temp.want(not exists (select 1 from public.pages_opened where user_id = pg_temp.id('a1')), 'and it goes with the account');
delete from auth.users where id::text like '%0070__';
