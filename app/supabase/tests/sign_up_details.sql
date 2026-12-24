-- What the sign-up page sends isn't kept by Supabase's sign-in service either (0063). Made-up people only.
\set ON_ERROR_STOP 1
reset role;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000063' || who)::uuid $$;
-- What the page sends now, and what a page from before 0063, still open on a phone, sends.
create function pg_temp.sent(code text) returns jsonb language sql as $$ select '{"age_band":"18+"}'::jsonb || case when code is null then '{}' else jsonb_build_object('invite', code) end $$;
create function pg_temp.old_page(code text) returns jsonb language sql as $$ select '{"birth_year":"1990","birth_month":"7"}'::jsonb || case when code is null then '{}' else jsonb_build_object('invite', code) end $$;
-- Signs up the way Supabase does. Null when it works, the words when it's refused.
create function pg_temp.sign_up(who text, data jsonb) returns text language plpgsql as $$
begin
  perform auth.stub_sign_up(pg_temp.id(who), 'sd.' || who || '@example.com', data);
  return null;
exception when sqlstate 'P0001' then return sqlerrm;
end;
$$;
-- How many copies, in either table, still hold something the page sent.
create function pg_temp.kept() returns bigint language sql as $$
  select (select count(*) from auth.users u where u.raw_user_meta_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'] and u.id::text like '00000000-0000-0000-0000-0000000063%')
    + (select count(*) from auth.identities i where i.identity_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'])
$$;

-- ---------- a new account, with sign-ups open ----------
update public.kill_switches set enabled = true where name in ('signups', 'club_code_signups', 'club_starts');
select pg_temp.want(pg_temp.sign_up('a1', pg_temp.sent(null) || '{"colour":"blue"}') is null, 'an adult signs up');
select pg_temp.want((select not identity_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'] from auth.identities where user_id = pg_temp.id('a1')), 'the sign-in service''s copy holds nothing the page sent');
select pg_temp.want((select not raw_user_meta_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'] from auth.users where id = pg_temp.id('a1')), 'nor has the account, after the service writes its copy over it');
-- Everything else is exactly as Supabase wrote it, so signing in finds what it needs.
select pg_temp.want((select identity_data = jsonb_build_object('sub', user_id, 'email', 'sd.a1@example.com', 'email_verified', false, 'phone_verified', false, 'colour', 'blue')
  and email = 'sd.a1@example.com' and provider_id = user_id::text from auth.identities where user_id = pg_temp.id('a1')), 'nothing else in the copy changes');
select pg_temp.want((select raw_user_meta_data = jsonb_build_object('sub', id, 'email', 'sd.a1@example.com', 'email_verified', true, 'phone_verified', false, 'colour', 'blue') from auth.users where id = pg_temp.id('a1')), 'nor in the account');
select pg_temp.want((select age_band = '18+' from public.signup_ages where user_id = pg_temp.id('a1')), 'the age group waits for the username');
select pg_temp.want(pg_temp.sign_up('a2', '{"birth_year":"1990","birth_month":"7"}') is null, 'an old page still signs people up');
select pg_temp.want(pg_temp.sign_up('a3', jsonb_build_object('birth_year', (extract(year from now()) - 15)::int::text, 'birth_month', '1')) is null, 'a 15-year-old too');
select pg_temp.want((select string_agg(age_band, ',' order by user_id) = '18+,13-17' from public.signup_ages where user_id in (pg_temp.id('a2'), pg_temp.id('a3'))) and pg_temp.kept() = 0, 'as an age group, with no month or year left anywhere');

-- ---------- sign-ups closed: each kind of code still opens an account, and isn't kept ----------
insert into public.profiles (id, username, age_band) values (pg_temp.id('a1'), 'ada_sd', '18+');
insert into public.clubs (name, status, asked_by, checked_at) values ('Details Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role) select id, pg_temp.id('a1'), 'admin' from public.clubs where name = 'Details Club';
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a1'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
select public.make_club_link(id), public.make_club_invite(id, 'coach') from public.clubs where name = 'Details Club';
select set_config('request.jwt.claims', '', false);
create temp table t as select l.code club, i.code one from public.clubs c join public.club_links l on l.club_id = c.id join public.club_invites i on i.club_id = c.id where c.name = 'Details Club';
select pg_temp.want((select club ~ '^[A-Z2-9]{10}$' and one ~ '^[A-Z2-9]{10}$' from t), 'a club''s code and one person''s invite to try');
insert into public.invites (code, email) values ('ABCDEF630001', 'sd.b1@example.com');
insert into public.start_tickets (code) values (repeat('6D', 16));
update public.kill_switches set enabled = false where name = 'signups';
select pg_temp.want(pg_temp.sign_up('b1', pg_temp.sent('ABCDEF630001')) is null, 'the owner''s invite opens an account');
select pg_temp.want(pg_temp.sign_up('b2', pg_temp.old_page((select club from t))) is null, 'a club''s code opens an account');
select pg_temp.want(pg_temp.sign_up('b3', pg_temp.sent((select one from t))) is null, 'one person''s invite opens an account');
select pg_temp.want(pg_temp.sign_up('b4', pg_temp.sent(repeat('6D', 16))) is null, 'a ticket to start a club opens an account');
select pg_temp.want((select used_by = pg_temp.id('b1') from public.invites where code = 'ABCDEF630001') and (select used_at is not null from public.start_tickets where code = repeat('6D', 16))
  and (select l.used = 1 from public.club_links l, t where l.code = t.club) and (select i.signed_up_by = pg_temp.id('b3') from public.club_invites i, t where i.code = t.one), 'and each code is counted as used by its own account');
select pg_temp.want((select count(*) = 7 from auth.identities i where i.user_id::text like '00000000-0000-0000-0000-0000000063%') and pg_temp.kept() = 0, 'seven accounts, and nothing the page sent is kept');
-- Refused, and nothing left behind.
select pg_temp.want(pg_temp.sign_up('c1', pg_temp.sent('NOTACODE22')) is not null and pg_temp.sign_up('c2', pg_temp.sent(null)) is not null, 'a wrong code or none is refused');
update public.kill_switches set enabled = true where name = 'signups';
select pg_temp.want(pg_temp.sign_up('c3', jsonb_build_object('birth_year', (extract(year from now()) - 9)::int::text, 'birth_month', '1')) ~ 'aren''t available', 'a nine-year-old is refused');
select pg_temp.want(not exists (select 1 from auth.users where id in (pg_temp.id('c1'), pg_temp.id('c2'), pg_temp.id('c3'))) and not exists (select 1 from auth.identities where user_id in (pg_temp.id('c1'), pg_temp.id('c2'), pg_temp.id('c3'))), 'and a refused sign-up leaves nothing');

-- ---------- later writes by the sign-in service ----------
set role supabase_auth_admin;
update auth.identities set last_sign_in_at = now(), identity_data = identity_data || '{"email_verified":true}' where user_id = '00000000-0000-0000-0000-0000000063a1';
update auth.users set encrypted_password = 'made-up', raw_user_meta_data = raw_user_meta_data || '{"colour":"green"}' where id = '00000000-0000-0000-0000-0000000063a1';
reset role;
select pg_temp.want((select (identity_data ->> 'email_verified')::boolean and identity_data ->> 'colour' = 'blue' from auth.identities where user_id = pg_temp.id('a1'))
  and (select encrypted_password = 'made-up' and raw_user_meta_data ->> 'colour' = 'green' from auth.users where id = pg_temp.id('a1')), 'signing in, a new password and other details are written as before');
set role supabase_auth_admin;
update auth.identities set identity_data = identity_data || '{"birth_year":"1990"}' where user_id = '00000000-0000-0000-0000-0000000063a1';
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"birth_month":"7","invite":"X"}' where id = '00000000-0000-0000-0000-0000000063a1';
reset role;
select pg_temp.want(pg_temp.kept() = 0, 'and they can''t come back later');

-- ---------- the one-time clean-up ----------
-- Accounts from before: written with no triggers. Then the migration again, which is safe to run twice.
set session_replication_role = replica;
update auth.identities set identity_data = identity_data || pg_temp.old_page('OLDCODE222') || '{"age_band":"18+"}' where user_id in (pg_temp.id('a1'), pg_temp.id('b1'));
update auth.users set raw_user_meta_data = raw_user_meta_data || pg_temp.old_page('OLDCODE222'), updated_at = '2026-12-01' where id in (pg_temp.id('a1'), pg_temp.id('b1'));
reset session_replication_role;
select pg_temp.want(pg_temp.kept() = 4, 'four old copies to clean');
create temp table before as select i.user_id, i.identity_data - array['birth_year', 'birth_month', 'age_band', 'invite'] d, u.raw_user_meta_data - array['birth_year', 'birth_month', 'age_band', 'invite'] m from auth.identities i join auth.users u on u.id = i.user_id;
-- The old nightly job and its month, put back to be taken away again. cron here is a stand-in.
alter table public.profiles add column adult_from date default '2008-08-01';
create function public.grow_up() returns integer language sql as 'select 1';
create schema cron;
create table cron.job (jobid bigint, jobname text);
insert into cron.job values (1, 'grow-up'), (2, 'ring-reminders');
create function cron.unschedule(bigint) returns boolean language sql as 'delete from cron.job where jobid = $1 returning true';
\ir ../migrations/0063_sign_up_details.sql
select pg_temp.want((select string_agg(jobname, ',') = 'ring-reminders' from cron.job) and to_regprocedure('public.grow_up()') is null
  and not exists (select 1 from information_schema.columns where table_schema = 'public' and column_name = 'adult_from'), 'the nightly job and the month are gone, and no other job is');
drop schema cron cascade;
select pg_temp.want(pg_temp.kept() = 0, 'the old copies are cleaned');
select pg_temp.want((select bool_and(i.identity_data = b.d and u.raw_user_meta_data = b.m) from before b join auth.identities i on i.user_id = b.user_id join auth.users u on u.id = b.user_id)
  and (select updated_at = '2026-12-01' from auth.users where id = pg_temp.id('a1')), 'and only those four things went');

-- Closing an account takes the sign-in service's copy with it.
delete from auth.users where id = pg_temp.id('b1');
select pg_temp.want(not exists (select 1 from auth.identities where user_id = pg_temp.id('b1')), 'a deleted account leaves no copy');
update public.kill_switches set enabled = false where name = 'signups';

select 'all sign-up detail checks passed' as result;
