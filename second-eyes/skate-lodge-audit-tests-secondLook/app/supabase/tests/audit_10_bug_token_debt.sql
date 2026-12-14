-- Audit 10, BUG: a spent token taken back (change undone as wrong) silently eats the next token, while the bell says
-- "You earned a Fresh Ice token."
-- revert_change(.., 'wrong') deletes the fresh_ice_earned row even when the token was already spent ("a token already spent
-- stays spent"), so earned - spent goes to -1. The next confirmed change inserts a fresh_ice_earned row (inbox_items then
-- says "You earned a Fresh Ice token."), but my_fresh_ice().held = greatest(0, 1 - 1) = 0 and use_fresh_ice refuses
-- ("You have no Fresh Ice tokens yet.").
-- EXPECTED TO FAIL until the two agree (keep the spent token's row, or don't announce a token that isn't held).
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;
create function pg_temp.u(n integer) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001c000' || n)::uuid $$;
create function pg_temp.waiting_id() returns bigint language sql as $$
  select (x ->> 'id')::bigint from jsonb_array_elements(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') x
  where x ->> 'rink' = 'snoking-renton' order by (x ->> 'id')::bigint desc limit 1 $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.u(i), 'audit10.td' || i || '@example.com' from generate_series(1, 6) i;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) select pg_temp.u(i), 'aud10_td' || i, '18+', now() - interval '3 days' from generate_series(1, 6) i;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select pg_temp.u(i), 'snoking-renton', current_date - 10, 2 from generate_series(1, 6) i;
insert into public.stamp_second_days (user_id, rink_id) select pg_temp.u(i), 'snoking-renton' from generate_series(1, 6) i;

-- 1 adds a session, 2 confirms: 1 earns a token and spends it today.
select pg_temp.act_as(pg_temp.u(1));
select public.suggest_change('add', 'snoking-renton', null, 'freestyle', pg_temp.d(3), '18:00', '19:00');
select pg_temp.act_as(pg_temp.u(2));
do $$ begin perform set_config('t.first', pg_temp.waiting_id()::text, false); perform public.confirm_change(pg_temp.waiting_id()); end; $$;
select pg_temp.act_as(pg_temp.u(1));
do $$
begin
  if (public.my_fresh_ice() ->> 'held')::int <> 1 then raise exception 'setup: no first token: %', public.my_fresh_ice(); end if;
  if not (public.use_fresh_ice(pg_temp.d(0)) ->> 'ok')::boolean then raise exception 'setup: spending the token'; end if;
end;
$$;
-- 3, 4 and 5 say it's wrong: it's undone and the (spent) token is taken back.
do $$
declare i integer;
begin
  for i in 3..5 loop
    perform pg_temp.act_as(pg_temp.u(i));
    perform public.report_change(current_setting('t.first')::bigint);
  end loop;
end;
$$;
-- 1 adds another session, 6 confirms: a token is given for it.
select pg_temp.act_as(pg_temp.u(1));
select public.suggest_change('add', 'snoking-renton', null, 'public', pg_temp.d(4), '12:00', '13:00');
select pg_temp.act_as(pg_temp.u(6));
do $$ begin perform set_config('t.second', pg_temp.waiting_id()::text, false); perform public.confirm_change(pg_temp.waiting_id()); end; $$;
select pg_temp.act_as(pg_temp.u(1));
do $$
declare said text; held integer := (public.my_fresh_ice() ->> 'held')::int;
begin
  select x ->> 'detail' into said from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'key' = 'kept:' || current_setting('t.second');
  if said is null then raise exception 'setup: the helper wasn''t told about the second change'; end if;
  if said ~ 'You earned a Fresh Ice token' and held < 1 then
    raise exception 'BUG: the bell says "%" but Trophies shows % tokens held (use_fresh_ice: %)', said, held, public.use_fresh_ice(pg_temp.d(1)) ->> 'why';
  end if;
end;
$$;

select 'audit 10 token debt: passed' as result;
