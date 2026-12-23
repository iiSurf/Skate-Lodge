-- Anyone starts a club; a new one is for adults until the owner checks it (0058). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000058' || who)::uuid $$;
create function pg_temp.act_as(who text, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', '00000000-0000-0000-0000-0000000058' || who, 'role', 'authenticated', 'aal', aal)::text end, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.sign_up(who text, code text) returns boolean language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.id(who), 'sc.' || who || '@example.com', jsonb_build_object('birth_year', '1990', 'birth_month', '1', 'invite', code));
  return true;
exception when sqlstate 'P0001' then return false;
end;
$$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pat starts clubs. Al, Bo and Cy are adults, Tia and Tom are under 18, Olly is the owner.
update public.kill_switches set enabled = true where name in ('signups', 'push', 'messages');
insert into auth.users (id, email) select pg_temp.id(x), 'sc.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','b1','b2','d1']) x;
insert into public.profiles (id, username, age_band, adult_from) select pg_temp.id(x), n, b, '2008-01-01' from (values ('a1','pat_sc','18+'),('a2','al_sc','18+'),('a3','bo_sc','18+'),('a4','cy_sc','18+'),('b1','tia_sc','13-17'),('b2','tom_sc','13-17'),('d1','olly_sc','18+')) v(x, n, b);
insert into public.staff (user_id, role) values (pg_temp.id('d1'), 'owner');
insert into auth.mfa_factors (user_id) select pg_temp.id(x) from unnest(array['a1','a2']) x;
create temp table t as select null::bigint as club, null::text as code, null::text as ticket;
grant all on t to public;
update public.kill_switches set enabled = false where name = 'signups';

-- ---------- the ticket ----------
select pg_temp.act_as(null);
do $$ begin perform public.make_start_ticket(); raise exception 'TEST FAILED: a stranger makes tickets'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.start_club('Night Blades'); raise exception 'TEST FAILED: a stranger starts a club'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a1');
do $$ begin perform public.make_start_ticket(); raise exception 'TEST FAILED: a skater makes tickets'; exception when insufficient_privilege then null; end $$;
reset role;
update t set ticket = public.make_start_ticket();
select pg_temp.want(not pg_temp.sign_up('f1', repeat('A', 32)), 'a made-up ticket');
select pg_temp.want(pg_temp.sign_up('f1', (select ticket from t)), 'a ticket opens an account');
select pg_temp.want(not pg_temp.sign_up('f2', (select ticket from t)), 'one account');
update t set ticket = public.make_start_ticket();
update public.start_tickets set made_at = now() - interval '61 minutes' where used_at is null;
select pg_temp.want(not pg_temp.sign_up('f2', (select ticket from t)), 'for an hour');
insert into public.start_tickets (code) select 'x' || g from generate_series(1, 300) g;
select pg_temp.want(public.make_start_ticket() is null, 'the most for a day');
delete from public.start_tickets;
update public.kill_switches set enabled = false where name = 'club_starts';
select pg_temp.want(public.make_start_ticket() is null, 'none when switched off');
select pg_temp.act_as('a1');
select pg_temp.want(public.start_club('Night Blades') ->> 'why' = 'off', 'and no clubs');
reset role;
update public.kill_switches set enabled = true where name = 'club_starts';

-- ---------- starting ----------
select pg_temp.act_as('a1', 'aal1');
do $$ begin perform public.start_club('Night Blades'); raise exception 'TEST FAILED: without two-step sign-in'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a1');
select pg_temp.want(public.start_club('<b>x') ->> 'why' = 'name' and public.start_club('') ->> 'why' = 'name', 'names are checked');
update t set club = (public.start_club('  Night   Blades ') ->> 'id')::bigint;
select pg_temp.want((select club is not null from t), 'the club runs at once');
select pg_temp.want(r ->> 'role' = 'admin' and r ->> 'name' = 'Night Blades' and r ->> 'checked' = 'false' and r ->> 'grown' = 'false' and r #>> '{link,code}' is not null, 'with its president and its link') from (select public.club_roster((select club from t)) r) q;
update t set code = public.club_roster((select club from t)) #>> '{link,code}';
reset role;
select pg_temp.want(public.can_write_chat(pg_temp.id('a1'), (select id from public.chats where club_id = (select club from t) and main)), 'its channels work from the first member');
select pg_temp.want(not public.is_trusted(pg_temp.id('a1')), 'starting a club gives no say over a rink''s schedule');
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.ok(public.make_channel((select club from t), 'plans', true)) and pg_temp.ok(public.make_channel((select club from t), 'carpools')), 'locked channels wait');
select pg_temp.want((select (k ->> 'can_lock')::boolean is false from jsonb_array_elements(public.my_chats() -> 'clubs') k where (k ->> 'id')::bigint = (select club from t)), 'and aren''t offered');
select pg_temp.want(public.set_club_page((select club from t), 'javascript:alert(1)') ->> 'why' = 'page' and public.set_club_page((select club from t), 'https://a@b.example/') ->> 'why' = 'page', 'odd addresses refused');
select pg_temp.want(public.set_club_page((select club from t), 'nightblades.example/about') ->> 'page' = 'https://nightblades.example/about', 'a web page kept');
do $$ begin perform public.owner_check_club((select club from t), true); raise exception 'TEST FAILED: a president checks their own club'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.owner_pause_club((select club from t), true); raise exception 'TEST FAILED: anyone pauses a club'; exception when insufficient_privilege then null; end $$;

-- ---------- joining before it's checked ----------
select pg_temp.act_as('a2');
select pg_temp.want(r ->> 'wait' = 'false' and r ->> 'checked' = 'false', 'an adult can ask') from (select public.see_club_link((select code from t)) r) q;
select pg_temp.want(pg_temp.ok(public.use_club_link((select code from t))) and not pg_temp.ok(public.wait_for_club((select code from t))), 'and does');
select pg_temp.act_as('b1');
select pg_temp.want((public.see_club_link((select code from t)) ->> 'wait')::boolean, 'someone under 18 is told to wait');
select pg_temp.want(public.use_club_link((select code from t)) ->> 'why' = 'young', 'and can''t ask');
select pg_temp.want(pg_temp.ok(public.wait_for_club((select code from t))) and pg_temp.ok(public.wait_for_club((select code from t))), 'they can be told');
select pg_temp.want((select count(*) = 1 from public.club_waits) and public.my_inbox()::text not like '%is ready%', 'not ready yet');
select pg_temp.act_as('a1');
select pg_temp.want((select count(*) = 0 from public.club_waits) and public.club_roster((select club from t))::text not like '%wait%' and public.club_roster((select club from t))::text not like '%tia_sc%', 'the president isn''t told anyone waits');
select pg_temp.want(jsonb_array_length(public.club_roster((select club from t)) -> 'asks') = 1, 'only the adult asked');
select pg_temp.want((public.decide_asks((select club from t), array['al_sc', 'tia_sc'], '{}') ->> 'n')::int = 1, 'let in');
update t set ticket = public.make_club_invite((select club from t), 'skater') ->> 'code';
select pg_temp.want(not pg_temp.ok(public.make_password_code('al_sc', (select club from t))), 'no password codes from a club nobody has checked');
select pg_temp.act_as('b1');
select pg_temp.want(public.use_club_invite((select ticket from t)) ->> 'why' = 'young', 'nor with an invite of their own');
reset role;
select pg_temp.want((select used_at is null from public.club_invites where code = (select ticket from t)), 'which isn''t used up');
do $$ begin insert into public.club_members (club_id, user_id, role) values ((select club from t), pg_temp.id('b1'), 'skater'); raise exception 'TEST FAILED: the last word'; exception when insufficient_privilege then null; end $$;

-- ---------- the owner ----------
insert into public.push_phones (user_id, endpoint, p256dh, auth) select pg_temp.id('d1'), 'https://fcm.googleapis.com/fcm/send/sc-owner', rpad('B', 87, 'A'), rpad('A', 22, 'A');
select pg_temp.want((select count(*) = 2 and bool_and(n = 1 and club = 'Night Blades') from public.push_due_clubs()), 'one alert for the new club and one for who waits');
select pg_temp.want((select count(*) = 0 from public.push_due_clubs()), 'once');
select pg_temp.act_as('d1');
select pg_temp.want((select c ->> 'checked' = 'false' and c ->> 'waiting' = '1' and c ->> 'by' = 'pat_sc' and c ->> 'page' = 'https://nightblades.example/about' from jsonb_array_elements(public.owner_clubs()) c where (c ->> 'id')::bigint = (select club from t)), 'the owner sees it');
select pg_temp.want(pg_temp.ok(public.owner_check_club((select club from t), true)) and not pg_temp.ok(public.owner_check_club((select club from t), true)), 'checks it');
reset role;
select pg_temp.want(public.is_trusted(pg_temp.id('a1')) and not public.club_open_young((select club from t)), 'checked, but too few people yet');
select pg_temp.want(public.can_write_chat(pg_temp.id('a1'), (select id from public.chats where club_id = (select club from t) and main)), 'and being checked doesn''t close its channels');
insert into public.club_members (club_id, user_id, role) select club, pg_temp.id(x), 'skater' from t, unnest(array['a3', 'a4']) x;
select pg_temp.want(public.club_open_young((select club from t)) and (select open_at is not null from public.clubs where id = (select club from t)), 'four people, and it opens to everyone');
select pg_temp.act_as('b1');
select pg_temp.want(public.my_inbox()::text like '%Night Blades is ready%', 'whoever waited is told');
select pg_temp.want(pg_temp.ok(public.use_club_link((select code from t))), 'and can ask');
select pg_temp.act_as('a1');
select pg_temp.want((public.decide_asks((select club from t), array['tia_sc'], '{}') ->> 'n')::int = 1 and pg_temp.ok(public.make_channel((select club from t), 'plans', true)), 'and joins; locked channels open');
reset role;
select pg_temp.want(not exists (select 1 from public.club_waits), 'the wait is over');
delete from public.club_members where user_id in (pg_temp.id('a3'), pg_temp.id('a4'));
select pg_temp.want(not public.can_write_chat(pg_temp.id('a1'), (select id from public.chats where club_id = (select club from t) and main)), 'from now on four are needed, as before');

-- Paused: gone for everyone in it, and back again.
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.owner_pause_club((select club from t), true)), 'paused');
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.ok(public.club_roster((select club from t))) and public.my_clubs() -> 'clubs' = '[]'::jsonb and public.my_clubs() #>> '{paused,0,name}' = 'Night Blades', 'hidden, and its people are told');
select pg_temp.act_as('a3');
select pg_temp.want(public.see_club_link((select code from t)) ->> 'why' = 'code', 'its link stops');
reset role;
select pg_temp.want(not public.is_trusted(pg_temp.id('a1')) and not public.can_read_chat(pg_temp.id('a1'), (select id from public.chats where club_id = (select club from t) and main)), 'so does all else');
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.owner_pause_club((select club from t), false)), 'and opened again');

-- ---------- the separate review ----------
-- A code made before a pause stops with it.
reset role;
insert into auth.mfa_factors (user_id) select pg_temp.id('b1') where not exists (select 1 from auth.mfa_factors where user_id = pg_temp.id('b1'));
select pg_temp.act_as('a1');
update t set ticket = public.make_password_code('al_sc', (select club from t)) ->> 'code';
select pg_temp.want((select ticket is not null from t), 'a checked club''s president makes a code');
select pg_temp.act_as('d1');
select public.owner_pause_club((select club from t), true);
reset role;
select pg_temp.want(not exists (select 1 from public.password_codes where club_id = (select club from t)) and not public.use_password_code('sc.a2@example.com', (select ticket from t), 'purple rink kettle nine'), 'which a pause ends');
-- With someone under 18 in it, taking the mark away keeps it shut.
select pg_temp.act_as('d1');
select public.owner_pause_club((select club from t), false);
select pg_temp.want(pg_temp.ok(public.owner_check_club((select club from t), false)), 'the mark taken away');
select pg_temp.want((select (c ->> 'paused')::boolean from jsonb_array_elements(public.owner_clubs()) c where (c ->> 'id')::bigint = (select club from t)) and public.owner_pause_club((select club from t), false) ->> 'why' = 'young', 'and it stays shut until it''s checked');
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.ok(public.leave_club((select club from t))), 'they can leave while it''s paused');
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.owner_pause_club((select club from t), false)), 'with adults only it opens');
-- Someone under 18 who asked is never shown while it's shut to them, and the first-member switch tells whoever waits.
reset role;
insert into public.club_asks (club_id, user_id) select club, pg_temp.id('b2') from t;
insert into public.club_waits (club_id, user_id) select club, pg_temp.id('b1') from t;
update public.clubs set grown = false, open_at = null where id = (select club from t);
select pg_temp.act_as('a1');
select pg_temp.want(public.club_roster((select club from t))::text not like '%tom_sc%' and public.club_roster((select club from t)) #> '{link,used}' = 'null'::jsonb, 'the president sees no one under 18, and no count that hints');
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.owner_check_club((select club from t), true)) and pg_temp.ok(public.owner_small_club((select club from t), true)), 'checked, with the switch');
select pg_temp.act_as('b1');
select pg_temp.want(public.my_inbox()::text like '%Night Blades is ready%', 'the switch tells whoever waits');
select pg_temp.act_as('a1');
select pg_temp.want(public.club_roster((select club from t))::text like '%tom_sc%', 'and now the ask shows');
-- Two of one name: only one is ever checked.
reset role;
insert into public.clubs (name, asked_by, status, checked_at, grown) values ('NIGHT BLADES', pg_temp.id('a3'), 'approved', null, false);
select pg_temp.act_as('d1');
select pg_temp.want(public.owner_check_club((select (c ->> 'id')::bigint from jsonb_array_elements(public.owner_clubs()) c where c ->> 'name' = 'NIGHT BLADES'), true) ->> 'why' = 'taken', 'not a second of the same name');

-- ---------- names, limits, and someone under 18 ----------
select pg_temp.act_as('a2');
select pg_temp.want(public.start_club('night blades.') ->> 'why' = 'taken' and public.start_club('Skate-Lodge Team') ->> 'why' = 'taken', 'not a checked club''s name, nor ours');
reset role;
delete from public.clubs where asked_by = pg_temp.id('a2');
delete from public.safety_tries where user_id = pg_temp.id('a2');
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.start_club('Club A')) and pg_temp.ok(public.start_club('Club B')) and pg_temp.ok(public.start_club('Club C')), 'three');
reset role;
delete from public.safety_tries where user_id = pg_temp.id('a2');
select pg_temp.act_as('a2');
select pg_temp.want(public.start_club('Club D') ->> 'why' = 'many', 'not a fourth until one is checked');
select pg_temp.act_as('b2');
select pg_temp.want((public.start_club('Teen Edge') ->> 'pending')::boolean and public.start_club('Teen Edge Two') ->> 'why' = 'many', 'someone under 18 asks');
select pg_temp.want(public.my_clubs() -> 'clubs' = '[]'::jsonb and public.my_clubs() #>> '{asked,status}' = 'pending', 'and it isn''t running');
select pg_temp.act_as('d1');
select pg_temp.want(pg_temp.ok(public.decide_club((select (c ->> 'id')::bigint from jsonb_array_elements(public.club_requests()) c where c ->> 'name' = 'Teen Edge'), true)), 'the owner approves');
reset role;
select pg_temp.want((select c.checked_at is not null and c.grown and public.club_open_young(c.id) from public.clubs c where c.name = 'Teen Edge') and not public.club_big_enough((select id from public.clubs where name = 'Teen Edge')), 'checked, open, and four are needed to write');

delete from public.clubs where asked_by::text like '00000000-0000-0000-0000-0000000058%';
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000058%';
select 'all start a club checks passed' as result;
