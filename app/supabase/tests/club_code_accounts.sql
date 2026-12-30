-- A club's code opens sign-up, and a forgotten password without email (0057). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(who text, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', '00000000-0000-0000-0000-0000000057' || who, 'role', 'authenticated', 'aal', aal)::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
-- Signs up as Supabase does; false when the database refuses.
create function pg_temp.sign_up(who text, code text) returns boolean language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data) values (('00000000-0000-0000-0000-0000000057' || who)::uuid, 'cc.' || who || '@example.com', jsonb_build_object('birth_year', '1990', 'birth_month', '1', 'invite', code));
  return true;
exception when sqlstate 'P0001' then return false;
end;
$$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia the president, Mo a member, Kim a coach, Olly the owner, Nia with no authenticator yet.
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000057' || x)::uuid, 'cc.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1']) x;
insert into public.profiles (id, username, age_band) select ('00000000-0000-0000-0000-0000000057' || x)::uuid, n, '18+' from (values ('a1','pia_cc'),('b1','mo_cc'),('c1','kim_cc'),('d1','olly_cc'),('e1','nia_cc')) v(x, n);
insert into auth.mfa_factors (user_id) select ('00000000-0000-0000-0000-0000000057' || x)::uuid from unnest(array['a1','b1','c1','d1']) x;
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-0000000057e1', 'unverified');
insert into auth.sessions (user_id) values ('00000000-0000-0000-0000-0000000057b1'), ('00000000-0000-0000-0000-0000000057a1');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000057d1', 'owner');
insert into public.clubs (name, asked_by, status) values ('Code Test Club', '00000000-0000-0000-0000-0000000057a1', 'approved');
create temp table t as select (select id from public.clubs where name = 'Code Test Club') as club, null::text as code, null::text as pw;
grant all on t to public;
delete from public.club_members where club_id = (select club from t);
insert into public.club_members (club_id, user_id, role) select club, ('00000000-0000-0000-0000-0000000057' || x)::uuid, r from t, (values ('a1','admin'),('b1','skater'),('c1','coach'),('d1','skater'),('e1','skater')) v(x, r);
update public.kill_switches set enabled = false where name = 'signups';

-- ---------- the club's code opens sign-up ----------
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.make_club_link((select club from t), 7, 10, true)), 'a link');
update t set code = public.club_roster((select club from t)) #>> '{link,code}';
select pg_temp.act_as(null);
select pg_temp.want(public.check_invite(lower((select code from t)), 'x@example.com') is null and public.check_invite('ABCDEFGH22', 'x@example.com') is not null and public.check_invite(null, null) is not null, 'the page can ask');
do $$ begin perform public.club_code_opens('ABCDEFGH22', null); raise exception 'TEST FAILED: a stranger takes places on a code'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.password_codes; raise exception 'TEST FAILED: a stranger reads the codes'; exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.want(not pg_temp.sign_up('f0', '') and not pg_temp.sign_up('f0', 'ABCDEFGH22') and not pg_temp.sign_up('f0', null), 'closed without a code');
select pg_temp.want(pg_temp.sign_up('f1', lower((select code from t))), 'open with one');
select pg_temp.want((select used = 1 from public.club_links where club_id = (select club from t)), 'counted once');
select pg_temp.want(not exists (select 1 from public.club_members where user_id = '00000000-0000-0000-0000-0000000057f1') and not exists (select 1 from public.club_asks where user_id = '00000000-0000-0000-0000-0000000057f1'), 'an account is not a membership');
update public.club_links set used = most;
-- The account it opened kept its place, and isn't counted twice.
insert into public.profiles (id, username, age_band) values ('00000000-0000-0000-0000-0000000057f1', 'fay_cc', '18+');
select pg_temp.act_as('f1');
select pg_temp.want(pg_temp.ok(public.use_club_link((select code from t))), 'their place was kept');
reset role;
select pg_temp.want((select used = most from public.club_links where club_id = (select club from t)) and exists (select 1 from public.club_asks where user_id = '00000000-0000-0000-0000-0000000057f1') and not exists (select 1 from public.club_code_accounts), 'counted once, and asked');
select pg_temp.want(not pg_temp.sign_up('f2', (select code from t)), 'no more accounts than people');
update public.club_links set used = 0, expires_at = now() - interval '1 minute';
select pg_temp.want(not pg_temp.sign_up('f2', (select code from t)), 'not after its last day');
update public.club_links set expires_at = now() + interval '1 day';
update public.profiles set closed_at = now() where username = 'pia_cc';
select pg_temp.want(not pg_temp.sign_up('f2', (select code from t)), 'not with its president paused');
update public.profiles set closed_at = null where username = 'pia_cc';
update public.kill_switches set enabled = false where name = 'club_code_signups';
select pg_temp.want(not pg_temp.sign_up('f2', (select code from t)), 'not with its switch off');
update public.kill_switches set enabled = true where name = 'club_code_signups';
select pg_temp.act_as('a1');
select public.end_club_link((select club from t));
reset role;
select pg_temp.want(not pg_temp.sign_up('f2', (select code from t)), 'not once turned off');
-- One person's invite opens one account, and still joins afterwards.
select pg_temp.act_as('a1');
update t set code = public.make_club_invite((select club from t), 'coach') ->> 'code';
reset role;
select pg_temp.want(pg_temp.sign_up('f3', (select code from t)), 'one person''s invite opens sign-up');
select pg_temp.want(not pg_temp.sign_up('f4', (select code from t)), 'once');
select pg_temp.want((select used_at is null from public.club_invites where code = (select code from t)), 'and can still be used to join');

delete from auth.users where id = '00000000-0000-0000-0000-0000000057f3';
select pg_temp.want(pg_temp.sign_up('f5', (select code from t)), 'a deleted account gives the invite back');

-- ---------- a forgotten password ----------
select pg_temp.act_as('b1');
select pg_temp.want(not pg_temp.ok(public.make_password_code('kim_cc', (select club from t))), 'a member makes no codes');
do $$ begin perform public.make_password_code('kim_cc'); raise exception 'TEST FAILED: anyone makes a code without a club'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('c1');
select pg_temp.want(not pg_temp.ok(public.make_password_code('mo_cc', (select club from t))), 'nor a coach');
select pg_temp.act_as('a1', 'aal1');
do $$ begin perform public.make_password_code('mo_cc', 1); raise exception 'TEST FAILED: without two-step sign-in'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.ok(public.make_password_code('olly_cc', (select club from t))), 'never for the owner');
select pg_temp.want(not pg_temp.ok(public.make_password_code('pia_cc', (select club from t))), 'nor for themself');
select pg_temp.want(public.make_password_code('nia_cc', (select club from t)) ->> 'why' = 'twostep', 'nor for someone with no authenticator, or the code would be enough');
select pg_temp.want(not pg_temp.ok(public.make_password_code('mo_cc', -1)), 'nor for another club');
update t set pw = public.make_password_code('mo_cc', (select club from t)) ->> 'code';
select pg_temp.want((select pw ~ '^[A-HJ-NP-Z2-9]{10}$' from t), 'the president makes one');
reset role;
select pg_temp.want(not exists (select 1 from public.password_codes k, t where position(convert_to(t.pw, 'UTF8') in k.code_hash) > 0), 'kept scrambled');
select pg_temp.want(exists (select 1 from public.owner_actions where action = 'made a new-password code for' and username = 'mo_cc' and by_name = 'pia_cc') and not exists (select 1 from public.club_history where action like '%password code%'), 'and written down in Skate Lodge''s own record, never the club''s history (0102)');
select pg_temp.act_as(null);
select pg_temp.want(not public.use_password_code('cc.b1@example.com', 'ABCDEFGH22', 'a long new password'), 'a wrong code');
select pg_temp.want(not public.use_password_code('cc.c1@example.com', (select pw from t), 'a long new password'), 'someone else''s email');
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'short'), 'a short password');
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), repeat('é', 40)), 'one longer than the scrambling reads');
reset role;
select pg_temp.want((select encrypted_password is null from auth.users where email = 'cc.b1@example.com') and (select count(*) = 2 from auth.sessions), 'nothing changed yet');
select pg_temp.act_as(null);
select pg_temp.want(public.use_password_code(' CC.B1@example.com', lower(left((select pw from t), 5)) || '-' || right((select pw from t), 5), 'a long new password'), 'the right one, typed loosely');
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'works once');
reset role;
select pg_temp.want((select encrypted_password = extensions.crypt('a long new password', encrypted_password) and encrypted_password like '$2a$10$%' from auth.users where email = 'cc.b1@example.com'), 'the new password is set');
select pg_temp.want((select count(*) = 1 from auth.sessions) and (select count(*) = 4 from auth.mfa_factors where status = 'verified'), 'every phone of theirs is signed out, and the authenticator stays');
-- Ten wrong tries end it; so does a day; and the authenticator going away.
select pg_temp.act_as('d1');
update t set pw = public.make_password_code('mo_cc') ->> 'code';
select pg_temp.want((select pw is not null from t), 'the owner makes one for anyone');
select pg_temp.act_as(null);
do $$ begin for i in 1..50 loop perform public.use_password_code('cc.b1@example.com', 'ABCDEFGH22', 'a long new password'); end loop; end $$;
reset role;
select pg_temp.want((select count(*) = 1 from public.password_codes), 'a stranger can''t end someone''s code');
update public.password_codes set expires_at = now() - interval '1 second';
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'a day ends it');
-- Only while the president who made it could still make it.
select pg_temp.act_as('a1');
update t set pw = public.make_password_code('mo_cc', (select club from t)) ->> 'code';
reset role;
update public.profiles set closed_at = now() where username = 'pia_cc';
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'not from a paused president');
update public.profiles set closed_at = null where username = 'pia_cc';
delete from public.club_members where user_id = '00000000-0000-0000-0000-0000000057b1';
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'not once they left the club');
insert into public.club_members (club_id, user_id, role) select club, '00000000-0000-0000-0000-0000000057b1', 'skater' from t;
update public.club_members set role = 'skater' where user_id = '00000000-0000-0000-0000-0000000057a1';
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'not from an ex-president');
update public.club_members set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000057a1';
insert into public.blocks (user_id, blocked) values ('00000000-0000-0000-0000-0000000057b1', '00000000-0000-0000-0000-0000000057a1');
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'not across a block');
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.ok(public.make_password_code('mo_cc', (select club from t))), 'nor made across one');
reset role;
delete from public.blocks where user_id = '00000000-0000-0000-0000-0000000057b1';
-- The person is told, and nobody else is.
select pg_temp.act_as('b1');
select pg_temp.want((select count(*) = 4 and count(*) filter (where used) = 1 from public.password_notices), 'told each time');
select pg_temp.want(public.my_inbox()::text like '%Your password was changed with a code%' and public.my_inbox()::text like '%Made by your club''s president%', 'in the inbox');
select pg_temp.act_as('c1');
select pg_temp.want(not exists (select 1 from public.password_notices), 'nobody else is');
reset role;
update public.password_codes set expires_at = now() + interval '1 hour';
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-0000000057b1';
select pg_temp.want(not public.use_password_code('cc.b1@example.com', (select pw from t), 'another new password'), 'no authenticator, no new password');
update public.password_codes set expires_at = now() - interval '1 second';
select public.tidy_password_codes();
select pg_temp.want(not exists (select 1 from public.password_codes), 'tidied');
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000057%';

select 'all club code and password code checks passed' as result;
