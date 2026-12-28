-- An account without a club's code (0099). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000099' || who)::uuid $$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.sign_up(who text, code text, band text default '18+') returns boolean language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.id(who), 'oa.' || who || '@example.com', jsonb_build_object('age_band', band, 'invite', code));
  return true;
exception when sqlstate 'P0001' then return false;
end;
$$;

reset role;
update public.kill_switches set enabled = false where name = 'signups';
delete from public.start_tickets;
create temp table t as select null::text as club, null::text as account;

-- Only the site's server can make one, of either kind.
select pg_temp.want(not has_function_privilege('anon', 'public.make_start_ticket(text)', 'execute') and not has_function_privilege('authenticated', 'public.make_start_ticket(text)', 'execute')
  and has_function_privilege('service_role', 'public.make_start_ticket(text)', 'execute'), 'only the server makes tickets');
select pg_temp.want((select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'make_start_ticket') = 1, 'the old one is gone');

select pg_temp.want(not pg_temp.sign_up('a1', '') and not pg_temp.sign_up('a1', repeat('A', 32)), 'nothing opens without a real ticket');
update t set account = public.make_start_ticket('account'), club = public.make_start_ticket();
select pg_temp.want((select kind from public.start_tickets where code = (select club from t)) = 'club', 'left out, it is for a club');
select pg_temp.want(public.make_start_ticket('else') is null and public.make_start_ticket(null) is null, 'no other kind');
select pg_temp.want(not pg_temp.sign_up('a1', (select account from t), 'under-13') and not pg_temp.sign_up('a1', (select account from t), ''), 'the age still counts, and a refusal uses nothing up');
select pg_temp.want(pg_temp.sign_up('a1', (select account from t), '13-17'), 'a ticket opens an account');
select pg_temp.want(not pg_temp.sign_up('a2', (select account from t)), 'one account');
select pg_temp.want(not exists (select 1 from public.club_members m where m.user_id = pg_temp.id('a1')) and not exists (select 1 from public.club_asks a where a.user_id = pg_temp.id('a1')), 'and no club');

-- Each kind has its own off switch.
update t set account = public.make_start_ticket('account');
update public.kill_switches set enabled = false where name = 'open_accounts';
select pg_temp.want(public.make_start_ticket('account') is null and not pg_temp.sign_up('a2', (select account from t)), 'off: no tickets, and none work');
select pg_temp.want(pg_temp.sign_up('a3', (select club from t)), 'starting a club still works');
update public.kill_switches set enabled = (name = 'open_accounts') where name in ('open_accounts', 'club_starts');
select pg_temp.want(public.make_start_ticket() is null and pg_temp.sign_up('a2', (select account from t)), 'and the other way around');
update public.kill_switches set enabled = true where name = 'club_starts';

-- An hour, and its own most for a day.
update t set account = public.make_start_ticket('account');
update public.start_tickets set made_at = now() - interval '61 minutes' where used_at is null;
select pg_temp.want(not pg_temp.sign_up('a4', (select account from t)), 'for an hour');
insert into public.start_tickets (code, kind) select 'y' || g, 'account' from generate_series(1, 300) g;
select pg_temp.want(public.make_start_ticket('account') is null and public.make_start_ticket() is not null, 'the most for a day, and clubs still start');
