-- Recovery codes (0100): a forgotten password, a lost authenticator, and what a found sheet or a president can't do. Made-up people only.
\set ON_ERROR_STOP 1
create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000100' || who)::uuid $$;
-- aal: 'pw' the password only, 'code' both steps just now, 'old' both steps some days ago. sess: which sign-in.
create function pg_temp.act_as(who text, aal text default 'code', sess uuid default null) returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', case aal when 'pw' then 'aal1' else 'aal2' end, 'session_id', sess,
    'amr', case aal when 'pw' then json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint))
      else json_build_array(json_build_object('method', 'password', 'timestamp', 1), json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - case aal when 'old' then 200000 when 'mid' then 1200 else 5 end)) end)::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
-- A new sign-in, as Supabase opens one.
create function pg_temp.sign_in(who text) returns uuid language sql security definer as $$ insert into auth.sessions (user_id) values (pg_temp.id(who)) returning id $$;
create function pg_temp.pw_is(who text, pw text) returns boolean language sql security definer as $$ select encrypted_password = extensions.crypt(pw, encrypted_password) from auth.users where id = pg_temp.id(who) $$;
create function pg_temp.factors(who text) returns bigint language sql security definer as $$ select count(*) from auth.mfa_factors where user_id = pg_temp.id(who) $$;
grant execute on all functions in schema pg_temp to public;
reset role;

update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email, encrypted_password) select pg_temp.id(x), 'rc.' || x || '@example.com', extensions.crypt('the first password', extensions.gen_salt('bf', 4)) from unnest(array['a1','b1','c1','d1']) x;
insert into public.profiles (id, username, age_band) values (pg_temp.id('a1'), 'pia_rc', '18+'), (pg_temp.id('b1'), 'mo_rc', '18+'), (pg_temp.id('c1'), 'kim_rc', '18+'), (pg_temp.id('d1'), 'olly_rc', '18+');
insert into auth.mfa_factors (user_id) select pg_temp.id(x) from unnest(array['a1','b1','c1','d1']) x;
insert into public.staff (user_id, role) values (pg_temp.id('d1'), 'owner') on conflict do nothing;
insert into public.clubs (name, asked_by, status, checked_at) values ('Recovery Test Club', pg_temp.id('a1'), 'approved', now());
create temp table t as select (select id from public.clubs where name = 'Recovery Test Club') as club, null::jsonb as made, null::jsonb as made2, null::text as help, null::uuid as s, null::uuid as s2;
grant all on t to public;
delete from public.club_members where club_id = (select club from t);
insert into public.club_members (club_id, user_id, role) select club, pg_temp.id('a1'), 'admin' from t union all select club, pg_temp.id('b1'), 'skater' from t;

-- ---------- a set ----------
do $$ begin perform pg_temp.act_as(null); perform public.make_recovery_codes(); raise exception 'TEST FAILED: a stranger makes codes'; exception when insufficient_privilege then null; end $$;
do $$ begin perform pg_temp.act_as('b1', 'pw'); perform public.make_recovery_codes(); raise exception 'TEST FAILED: the password alone makes codes'; exception when insufficient_privilege then null; end $$;
do $$ begin perform pg_temp.act_as('b1'); perform 1 from public.recovery_codes; raise exception 'TEST FAILED: the codes can be read'; exception when insufficient_privilege then null; end $$;
do $$ begin perform pg_temp.act_as('b1'); perform public.take_recovery_code(pg_temp.id('c1'), 'x'); raise exception 'TEST FAILED: a part is callable'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('b1');
select pg_temp.want(public.make_recovery_codes() ->> 'why' = 'code', 'not from a sign-in that was ended');
update t set s = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'old', (select s from t));
select pg_temp.want(public.make_recovery_codes() ->> 'why' = 'code', 'a phone left open asks for the authenticator');
select pg_temp.want((public.recovery_status() ->> 'ask')::boolean and not (public.recovery_status() ->> 'must')::boolean, 'asked for a set');
select pg_temp.act_as('b1', 'mid', (select s from t));
update t set made = public.make_recovery_codes();
select pg_temp.want(pg_temp.ok(made) and jsonb_array_length(made -> 'codes') = 8 and (select bool_and(x ~ '^[A-HJ-NP-Z2-9]{12}$') and count(distinct x) = 8 from jsonb_array_elements_text(made -> 'codes') x), 'eight codes, the first within an hour of signing in') from t;
select pg_temp.want((public.recovery_status() ->> 'ask')::boolean, 'still asked until they say it is saved');
update t set made2 = public.make_recovery_codes();
select pg_temp.want(not public.recovery_saved((made ->> 'set')::uuid), 'an older tab''s set is refused') from t;
select pg_temp.act_as('c1');
select pg_temp.want(not public.recovery_saved((made2 ->> 'set')::uuid), 'nobody saves someone else''s') from t;
select pg_temp.act_as('b1', 'mid', (select s from t));
select pg_temp.want(public.recovery_saved((made2 ->> 'set')::uuid) and public.recovery_saved((made2 ->> 'set')::uuid), 'saved, and saying so twice is fine') from t;
reset role;
select pg_temp.want(not exists (select 1 from public.password_notices where user_id = pg_temp.id('b1')), 'nothing in the inbox while signing up');
-- An account from before this: its first set is said too.
update auth.users set created_at = now() - interval '9 days' where id = pg_temp.id('c1');
update t set s2 = pg_temp.sign_in('c1');
select pg_temp.act_as('c1', 'code', (select s2 from t));
select pg_temp.want(public.recovery_saved((public.make_recovery_codes() ->> 'set')::uuid), 'an older account''s first set');
reset role;
select pg_temp.want((select count(*) from public.password_notices where user_id = pg_temp.id('c1') and what = 'codes') = 1, 'is in its inbox');
select pg_temp.act_as('b1', 'mid', (select s from t));
select pg_temp.want(not (public.recovery_status() ->> 'ask')::boolean and (public.recovery_status() ->> 'left')::int = 8 and not (public.recovery_status() ->> 'find')::boolean, 'eight left');
select pg_temp.want(public.make_recovery_codes() ->> 'why' = 'code', 'another set takes a code of the last five minutes');
select pg_temp.want(pg_temp.ok(public.check_recovery_code(lower(made2 #>> '{codes,0}'))) and not pg_temp.ok(public.check_recovery_code(made #>> '{codes,0}')), 'checking one') from t;
select pg_temp.want((public.recovery_status() ->> 'left')::int = 8, 'uses none');
reset role;
select pg_temp.want(not exists (select 1 from public.recovery_codes c, t, jsonb_array_elements_text(t.made2 -> 'codes') x where position(convert_to(x, 'UTF8') in c.code_hash) > 0), 'kept scrambled');
update public.recovery_sets set saved_at = now() - interval '31 days', checked_at = null;
select pg_temp.act_as('b1', 'code', (select s from t));
select pg_temp.want((public.recovery_status() ->> 'find')::boolean, 'asked once, a month on');
select pg_temp.want(pg_temp.ok(public.check_recovery_code()) and not (public.recovery_status() ->> 'find')::boolean, 'and not again');
-- A new set doesn't end the old one until it's saved.
update t set made = public.make_recovery_codes();
select pg_temp.want(pg_temp.ok(public.check_recovery_code(made2 #>> '{codes,7}')), 'the old set still works') from t;

-- ---------- a forgotten password ----------
select pg_temp.act_as(null);
select pg_temp.want(not public.use_password_code('rc.b1@example.com', 'ABCDEFGHJK23', 'a long new password'), 'a wrong code');
select pg_temp.want(not public.use_password_code('rc.c1@example.com', made2 #>> '{codes,0}', 'a long new password'), 'someone else''s') from t;
select pg_temp.want(not public.use_password_code('rc.b1@example.com', made2 #>> '{codes,0}', 'short'), 'a short password') from t;
select pg_temp.want(public.use_password_code(' RC.B1@example.com', lower(left(made2 #>> '{codes,0}', 4)) || '-' || substr(made2 #>> '{codes,0}', 5), 'a long new password'), 'the right one') from t;
select pg_temp.want(pg_temp.pw_is('b1', 'a long new password') and pg_temp.factors('b1') = 1, 'the password changed and the authenticator did not');
select pg_temp.want(not public.use_password_code('rc.b1@example.com', made2 #>> '{codes,0}', 'another new password'), 'works once') from t;
select pg_temp.want(not public.use_password_code('rc.b1@example.com', made2 #>> '{codes,1}', 'another new password'), 'one a day, so a found sheet isn''t spent at once') from t;
reset role;
select pg_temp.want(not exists (select 1 from auth.sessions where user_id = pg_temp.id('b1')), 'signed out everywhere');
select pg_temp.want((select count(*) = 1 from public.recovery_codes c join public.recovery_sets r on r.id = c.set_id where r.user_id = pg_temp.id('b1') and c.used_at is not null), 'the refused one wasn''t used up');

-- ---------- a found sheet is never the whole account ----------
update t set s2 = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'pw', (select s2 from t));
select pg_temp.want(public.swap_authenticator(made2 #>> '{codes,1}', 'the thief''s password') ->> 'why' = 'both', 'the sheet that set the password can''t take the authenticator') from t;
-- The person's own phone, signed in before, keeps a pass for an hour. It can't vouch for the thief.
select pg_temp.act_as('b1', 'code', (select s from t));
select public.recovery_status();
select pg_temp.act_as('b1', 'pw', (select s2 from t));
select pg_temp.want(public.swap_authenticator(made2 #>> '{codes,1}', 'the thief''s password') ->> 'why' = 'both', 'nor after the old phone looks') from t;
select pg_temp.want(pg_temp.factors('b1') = 1, 'still there');
-- With the authenticator, the account is theirs again.
select pg_temp.act_as('b1', 'code', (select s2 from t));
select pg_temp.want((public.recovery_status() ->> 'left')::int = 7 and public.recovery_status() -> 'used' = '[1]', 'one punched');

-- ---------- a lost authenticator ----------
reset role;
update t set s = pg_temp.sign_in('b1');
do $$ begin perform pg_temp.act_as(null); perform public.swap_authenticator('x', 'y'); raise exception 'TEST FAILED: signed out'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('b1', 'pw', gen_random_uuid());
select pg_temp.want(public.swap_authenticator(made2 #>> '{codes,1}', 'a third long password') ->> 'why' = 'again', 'not from a sign-in that was ended') from t;
reset role;
update auth.sessions set created_at = now() - interval '2 hours' where id = (select s from t);
select pg_temp.act_as('b1', 'pw', (select s from t));
select pg_temp.want(public.swap_authenticator(made2 #>> '{codes,1}', 'a third long password') ->> 'why' = 'again', 'nor one from hours ago') from t;
reset role;
update t set s = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'pw', (select s from t));
select pg_temp.want(public.swap_authenticator('ABCDEFGHJK23', 'a third long password') ->> 'why' = 'code' and public.swap_authenticator(null, null) ->> 'why' = 'password', 'a wrong code');
select pg_temp.want(public.swap_authenticator(made2 #>> '{codes,1}', 'a long new password') ->> 'why' = 'same', 'the password has to be new') from t;
select pg_temp.want(pg_temp.ok(public.swap_authenticator(made2 #>> '{codes,1}', 'a third long password')), 'the right one') from t;
select pg_temp.want(pg_temp.pw_is('b1', 'a third long password') and pg_temp.factors('b1') = 0, 'a new password, and no authenticator');
reset role;
select pg_temp.want(not exists (select 1 from auth.sessions where user_id = pg_temp.id('b1')), 'signed out everywhere again');
select pg_temp.want(not exists (select 1 from public.recovery_codes c join public.recovery_sets r on r.id = c.set_id where r.user_id = pg_temp.id('b1') and c.used_at is null), 'the rest of the codes stop, as they may be on the lost phone');
-- Until a new authenticator is set up, no code does anything.
select pg_temp.act_as(null);
select pg_temp.want(not public.use_password_code('rc.b1@example.com', made2 #>> '{codes,2}', 'another new password'), 'no authenticator, no new password') from t;
reset role;
insert into auth.mfa_factors (user_id) values (pg_temp.id('b1'));
update t set s = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'code', (select s from t));
select pg_temp.want((public.recovery_status() ->> 'must')::boolean, 'a new set is asked for');
update t set made = public.make_recovery_codes();
select pg_temp.want(public.recovery_saved((made ->> 'set')::uuid) and not (public.recovery_status() ->> 'ask')::boolean and not pg_temp.ok(public.check_recovery_code(made2 #>> '{codes,3}')), 'and ends the old one') from t;
reset role;
select pg_temp.want((select count(*) from public.inbox_items(pg_temp.id('b1')) i where i.title in ('Your password was changed with a code', 'Your authenticator was replaced with a code', 'You have new recovery codes')) >= 3, 'the inbox says each');

-- ---------- the president ----------
update t set s = pg_temp.sign_in('a1');
select pg_temp.act_as('a1', 'code', (select s from t));
update t set help = public.make_password_code('mo_rc', (select club from t)) ->> 'code';
select pg_temp.act_as(null);
select pg_temp.want(public.use_password_code('rc.b1@example.com', (select help from t), 'the president''s own'), 'a president''s code sets a password');
select pg_temp.act_as('a1', 'code', (select s from t));
update t set help = public.make_password_code('mo_rc', (select club from t)) ->> 'code';
reset role;
update t set s2 = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'pw', (select s2 from t));
select pg_temp.want(public.swap_authenticator((select help from t), 'a fourth long password') ->> 'why' = 'both' and pg_temp.factors('b1') = 1, 'and a second one can''t take the authenticator');
-- Lost both, with their own codes: one from each place.
select pg_temp.want(pg_temp.ok(public.swap_authenticator(made #>> '{codes,0}', 'a fourth long password')), 'the person''s own code can') from t;
reset role;
insert into auth.mfa_factors (user_id) values (pg_temp.id('b1'));
update t set s2 = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'code', (select s2 from t));
select public.recovery_status();
-- Lost the codes and the authenticator: the president's code, after the password.
select pg_temp.act_as('a1', 'code', (select s from t));
update t set help = public.make_password_code('mo_rc', (select club from t)) ->> 'code';
reset role;
update t set s2 = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'pw', (select s2 from t));
select pg_temp.want(pg_temp.ok(public.swap_authenticator((select help from t), 'a fifth long password')), 'a president''s code for a lost authenticator');
reset role;
select pg_temp.want(not exists (select 1 from public.password_codes where user_id = pg_temp.id('b1')), 'once');
insert into auth.mfa_factors (user_id) values (pg_temp.id('b1'));
update public.clubs set checked_at = null where id = (select club from t);
select pg_temp.act_as('a1', 'code', (select s from t));
select pg_temp.want(public.make_password_code('mo_rc', (select club from t)) ->> 'why' = 'unchecked', 'a club not checked yet says why');
select pg_temp.act_as('c1');
select pg_temp.want(public.make_password_code('mo_rc', (select club from t)) ->> 'why' is null, 'only to its president');

-- ---------- the owner, the switch, and leaving ----------
select pg_temp.act_as('d1');
select pg_temp.want((public.recovery_status() ->> 'none')::boolean and public.make_recovery_codes() ->> 'why' = 'off', 'never for the owner');
reset role;
update t set s2 = pg_temp.sign_in('b1');
select pg_temp.act_as('b1', 'code', (select s2 from t));
update t set made = public.make_recovery_codes();
select pg_temp.want(public.recovery_saved((made ->> 'set')::uuid), 'a set for the switch') from t;
reset role;
update public.kill_switches set enabled = false where name = 'recovery_codes';
select pg_temp.act_as(null);
select pg_temp.want(not public.use_password_code('rc.b1@example.com', made #>> '{codes,2}', 'another new password'), 'off is off') from t;
reset role;
update public.kill_switches set enabled = true where name = 'recovery_codes';
select pg_temp.act_as(null);
select pg_temp.want(public.use_password_code('rc.b1@example.com', made #>> '{codes,2}', 'another new password'), 'and on is on') from t;
reset role;
delete from auth.users where id = pg_temp.id('b1');
select pg_temp.want(not exists (select 1 from public.recovery_sets where user_id = pg_temp.id('b1')), 'gone with the account');
\ir ../migrations/0100_recovery_codes.sql
select 'ok: recovery codes';
