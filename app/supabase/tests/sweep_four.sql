-- The fourth sweep's fixes (0081, SWEEP4.md). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000081' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.club(n text) returns bigint language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.send(who text, chat bigint, n integer) returns uuid language plpgsql as $$
declare v uuid := ('81000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid;
begin
  perform pg_temp.act_as(who);
  perform public.send_message(chat, v, '1.1.' || repeat('x', 60), null);
  return v;
end; $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'sf.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1','f1']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), n, '18+', now() - interval '3 days'
  from (values ('a1','ada_sf'),('b1','bo_sf'),('c1','cy_sf'),('d1','di_sf'),('e1','ed_sf'),('f1','fay_sf')) v(x, n);
insert into public.clubs (name, status, asked_by, checked_at) values ('Sweep Club', 'approved', pg_temp.id('a1'), now()), ('Empty Club', 'approved', pg_temp.id('a1'), now());
insert into public.club_members (club_id, user_id, role) values (pg_temp.club('Sweep Club'), pg_temp.id('a1'), 'admin'), (pg_temp.club('Sweep Club'), pg_temp.id('b1'), 'skater');

-- ---------- reports keep what was said before ----------
create temp table cues as with c as (insert into public.cue_cards (student, coach, cues) values (pg_temp.id('b1'), pg_temp.id('a1'), array['the first one']), (pg_temp.id('b1'), pg_temp.id('a1'), array['the second one']) returning id) select id from c;
grant select on cues to public;
select pg_temp.act_as('b1');
select public.report_account('ada_sf', 'under-13', 'said so to me', false);
select public.report_cue(c.id) from cues c order by c.id;
select public.report_cue(c.id) from cues c order by c.id;
reset role;
select pg_temp.want((select r.reason = 'under-13' and r.note like '%said so to me%' and r.note like '%the first one%' and r.note like '%the second one%' from public.account_reports r where r.reported = pg_temp.id('a1')), 'every report''s words, and seems under 13, are kept');
select pg_temp.want((select length(r.note) - length(replace(r.note, 'the first one', '')) = 13 from public.account_reports r where r.reported = pg_temp.id('a1')), 'the same card twice is said once');
select pg_temp.act_as('b1');
select public.report_account('ada_sf', 'unkind', null, false);
reset role;
select pg_temp.want((select r.reason = 'unkind' and r.note like '%said so to me%' from public.account_reports r where r.reported = pg_temp.id('a1')), 'a reason chosen by hand still counts, with nothing said lost');
select pg_temp.want(char_length(public.report_words(repeat('a', 1990), repeat('b', 200))) = 2000 and public.report_words(null, null) is null and public.report_words('x', null) = 'x', 'joined words stay within the limit');
select pg_temp.want(not has_function_privilege('authenticated', 'public.report_words(text,text)', 'execute'), 'nobody calls it themselves');

-- ---------- a message taken back leaves the phone able to ring ----------
select public.make_friends(pg_temp.id('a1'), pg_temp.id('b1'));
select pg_temp.act_as('a1');
select set_config('t.chat', public.chat_with('bo_sf') ->> 'chat', false);
select pg_temp.send('a1', current_setting('t.chat')::bigint, 1);
reset role;
update public.message_alerts set pushed_at = now() - interval '11 minutes', rang_at = now() - interval '11 minutes' where user_id = pg_temp.id('b1');
select pg_temp.act_as('a1');
select pg_temp.want((public.delete_message('81000000-0000-4000-8000-000000000001') ->> 'ok')::boolean, 'taken back');
select pg_temp.send('a1', current_setting('t.chat')::bigint, 2);
reset role;
select pg_temp.want((select l.pushed_at is null from public.message_alerts l where l.user_id = pg_temp.id('b1') and l.chat_id = current_setting('t.chat')::bigint), 'the next message rings');
update public.message_alerts set pushed_at = now(), rang_at = now(), rang_seq = seq where user_id = pg_temp.id('b1');
select pg_temp.send('a1', current_setting('t.chat')::bigint, 3);
select public.delete_message('81000000-0000-4000-8000-000000000003');
reset role;
select pg_temp.want((select l.pushed_at is not null from public.message_alerts l where l.user_id = pg_temp.id('b1') and l.chat_id = current_setting('t.chat')::bigint), 'the one still unread has rung, and the one taken back never does (0096)');

-- Sent and taken back over and over, it rings no sooner than any other message (0096).
select pg_temp.act_as('b1');
select public.mark_chat_read(current_setting('t.chat')::bigint, 9999);
select pg_temp.send('a1', current_setting('t.chat')::bigint, 4);
reset role;
update public.message_alerts set pushed_at = now() - interval '5 seconds', rang_at = now() - interval '5 seconds' where user_id = pg_temp.id('b1');
select pg_temp.act_as('a1');
select public.delete_message('81000000-0000-4000-8000-000000000004');
select pg_temp.send('a1', current_setting('t.chat')::bigint, 5);
reset role;
select pg_temp.want((select l.pushed_at is null and l.ring_at > now() + interval '9 seconds' from public.message_alerts l where l.user_id = pg_temp.id('b1') and l.chat_id = current_setting('t.chat')::bigint), 'not a second ring within 15 seconds');
select pg_temp.act_as('a1');
select public.delete_message('81000000-0000-4000-8000-000000000005');
reset role;
update public.message_alerts set pushed_at = now() - interval '11 minutes', rang_at = now() - interval '11 minutes' where user_id = pg_temp.id('b1');
select pg_temp.send('a1', current_setting('t.chat')::bigint, 6);
reset role;
select pg_temp.want((select l.pushed_at is null from public.message_alerts l where l.user_id = pg_temp.id('b1') and l.chat_id = current_setting('t.chat')::bigint), 'but a later message does ring');

-- ---------- the club's link, tapped again by a member ----------
select pg_temp.act_as('a1');
select public.make_club_link(pg_temp.club('Sweep Club'), 14, 1, false);
reset role;
update public.club_links set expires_at = now() - interval '1 day' where club_id = pg_temp.club('Sweep Club');
select set_config('t.code', (select code from public.club_links where club_id = pg_temp.club('Sweep Club')), false);
select pg_temp.act_as('b1');
select pg_temp.want((public.see_club_link(current_setting('t.code')) ->> 'in')::boolean, 'a member is taken to the club');
select pg_temp.act_as('c1');
select pg_temp.want(public.see_club_link(current_setting('t.code')) = '{"ok": false, "why": "code"}'::jsonb, 'nobody else learns anything from an old link');

-- ---------- a club's name, once nobody is in it ----------
reset role;
select pg_temp.want(not public.club_name_taken('Empty Club') and public.club_name_taken('Sweep Club'), 'an empty club''s name is free; a club''s with people in it isn''t');

-- ---------- a president and their account ----------
select pg_temp.act_as('a1');
do $$ begin
  perform public.delete_my_account();
  raise exception 'TEST FAILED: a president left a club with nobody in charge';
exception when others then
  if sqlerrm <> 'president' then raise; end if;
end $$;
reset role;
-- Paused, or with the club paused, they can't hand it over, so nothing keeps their account from going.
insert into auth.users (id, email) select pg_temp.id(x), 'sf.' || x || '@example.com' from unnest(array['a2','a3']) x;
insert into public.profiles (id, username, age_band, closed_at) values (pg_temp.id('a2'), 'pat_sf', '18+', now()), (pg_temp.id('a3'), 'pia_sf', '18+', null);
insert into public.clubs (name, status, asked_by) values ('Club Two', 'approved', pg_temp.id('a2')), ('Club Three', 'paused', pg_temp.id('a3'));
insert into public.club_members (club_id, user_id, role) values (pg_temp.club('Club Two'), pg_temp.id('a2'), 'admin'), (pg_temp.club('Club Two'), pg_temp.id('e1'), 'skater'),
  (pg_temp.club('Club Three'), pg_temp.id('a3'), 'admin'), (pg_temp.club('Club Three'), pg_temp.id('e1'), 'skater');
select pg_temp.act_as('a2');
select public.delete_my_account();
select pg_temp.act_as('a3');
select public.delete_my_account();
reset role;
select pg_temp.want(not exists (select 1 from auth.users where id in (pg_temp.id('a2'), pg_temp.id('a3')))
  and (select count(*) from public.owner_actions where action = 'deleted their account, leaving a club with no president,' and username in ('pat_sf', 'pia_sf')) = 2, 'both go, and the owner''s list says the clubs need a president');
select public.set_president(pg_temp.club('Sweep Club'), pg_temp.id('b1'));
select pg_temp.act_as('a1');
select public.delete_my_account();
reset role;
select pg_temp.want(not exists (select 1 from auth.users where id = pg_temp.id('a1')), 'with another president, the account goes');
insert into public.club_members (club_id, user_id, role) values (pg_temp.club('Sweep Club'), pg_temp.id('c1'), 'skater');
update public.profiles set closed_at = now() - interval '31 days' where id = pg_temp.id('b1');
select public.forget_closed();
select pg_temp.want(exists (select 1 from public.owner_actions where action like '%leaving a club with no president%' and username = 'bo_sf')
  and exists (select 1 from public.club_history where club_id = pg_temp.club('Sweep Club') and action like 'needs a new president%'), 'a club left with nobody in charge is on the owner''s list');
select pg_temp.act_as('d1');
select public.delete_my_account();
reset role;
select pg_temp.want(not exists (select 1 from auth.users where id = pg_temp.id('d1')), 'someone in no club deletes their account as before');

-- ---------- ten warm-ups ----------
insert into public.warmups (user_id, done, updated_at) values (pg_temp.id('e1'), (select jsonb_agg(jsonb_build_object('date', ('2020-01-10'::date + n)::text, 'kind', 'warm', 'routine', 'r1', 'sec', 1)) from generate_series(1, 10) n), now());
select pg_temp.want(not exists (select 1 from public.buddy_days(pg_temp.id('e1'), public.all_items(pg_temp.id('e1')), public.progress_state(pg_temp.id('e1'), public.all_items(pg_temp.id('e1')))) b where b.id = 'axolotl'), 'days before the account began don''t count');
update public.profiles set created_at = '2020-01-01' where id = pg_temp.id('e1');
select pg_temp.want(exists (select 1 from public.buddy_days(pg_temp.id('e1'), public.all_items(pg_temp.id('e1')), public.progress_state(pg_temp.id('e1'), public.all_items(pg_temp.id('e1')))) b where b.id = 'axolotl'), 'ten real days still do');

-- ---------- a sticker pack just unlocked ----------
select public.make_friends(pg_temp.id('e1'), pg_temp.id('f1'));
select pg_temp.act_as('f1');
select pg_temp.want(not (public.leave_sticker('ed_sf', 'snowman') ->> 'ok')::boolean, 'not before the level');
reset role;
\echo done
