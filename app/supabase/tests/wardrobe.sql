-- Tries to break the wardrobe in a real Postgres (0053). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000053' || x)::uuid, 'ward.' || x || '@example.com' from unnest(array['a1','b1','c1','d1']) x;
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000053a1', 'wanda_wears', '18+', now() - interval '200 days'), ('00000000-0000-0000-0000-0000000053b1', 'finn_friend', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000053c1', 'sid_stranger2', '18+', now() - interval '2 days'), ('00000000-0000-0000-0000-0000000053d1', 'cleo_club2', '18+', now() - interval '2 days');
select public.make_friends('00000000-0000-0000-0000-0000000053a1', '00000000-0000-0000-0000-0000000053b1');
with c as (insert into public.clubs (name, status, asked_by) values ('Wardrobe Test Club', 'approved', '00000000-0000-0000-0000-0000000053a1') returning id)
insert into public.club_members (club_id, user_id, role) select c.id, u.id::uuid, u.role from c, (values ('00000000-0000-0000-0000-0000000053a1', 'admin'), ('00000000-0000-0000-0000-0000000053d1', 'skater')) u(id, role);
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'TEST FAILED: %', what; end if; end $$;
grant execute on function pg_temp.want(boolean, text) to public;

-- ---------- a new skater is level 1: nothing yet, and nothing by hand ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000053a1');
select pg_temp.want(public.wear_set('signature') = '{"ok": false, "why": "That set unlocks at level 2."}', 'level 1 is refused');
select pg_temp.want(public.wear_set('archive') ->> 'why' = 'That set unlocks at level 25.', 'the last set too');
select pg_temp.want(public.wear_set('Signature') = '{"ok": false, "why": "That set isn''t in the wardrobe."}' and not (public.wear_set('') ->> 'ok')::boolean, 'only the ten');
do $$ begin update public.profiles set wearing = 'archive' where id = '00000000-0000-0000-0000-0000000053a1'; raise exception 'TEST FAILED: by hand'; exception when insufficient_privilege then null; end $$;
select pg_temp.want(public.my_outfit() ->> 'wearing' is null and public.my_outfit() ? 'wearing', 'nothing on');

-- ---------- logged practice raises the level ----------
insert into public.practice_sessions (id, date, minutes, note, saved_at)
  select 'w' || g, current_date - g, 60, '', now() from generate_series(1, 6) g;
do $$ declare lv integer := (public.my_progress() ->> 'level')::integer; begin
  if lv < 2 or lv >= 25 then raise exception 'TEST FAILED: the made-up log gives level %', lv; end if;
end $$;
select pg_temp.want(public.wear_set('signature') = '{"ok": true, "wearing": "signature"}', 'earned, so worn');
select pg_temp.want(not (public.wear_set('archive') ->> 'ok')::boolean and public.my_outfit() ->> 'wearing' = 'signature', 'a refusal changes nothing');

-- ---------- who sees it: friends and clubmates, as with the outfit ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000053b1');
select pg_temp.want(public.friend_card('wanda_wears') ->> 'wearing' = 'signature' and public.visit_pond('wanda_wears') ->> 'wearing' = 'signature'
  and public.friend_profile('wanda_wears') ->> 'wearing' = 'signature' and public.my_friends() -> 'friends' -> 0 ->> 'wearing' = 'signature', 'a friend sees it everywhere');
select pg_temp.act_as('00000000-0000-0000-0000-0000000053d1');
select pg_temp.want(public.friend_profile('wanda_wears') ->> 'wearing' = 'signature' and public.friend_card('wanda_wears') = '{"ok": false}', 'a clubmate sees it on the profile only');
select pg_temp.act_as('00000000-0000-0000-0000-0000000053c1');
select pg_temp.want(public.friend_profile('wanda_wears') = '{"ok": false}', 'a stranger sees nothing');
do $$ begin perform public.set_level('archive'); raise exception 'TEST FAILED: set_level is open'; exception when insufficient_privilege then null; end $$;

-- ---------- off, and starting fresh ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000053a1');
select public.wear_set(null);
select pg_temp.want(public.my_outfit() ->> 'wearing' is null, 'taken off');
select public.wear_set('signature');
select set_config('request.jwt.claims', json_build_object('sub', auth.uid(), 'role', 'authenticated', 'aal', 'aal2', 'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
select public.start_fresh();
select pg_temp.want(public.my_outfit() ->> 'wearing' is null, 'starting fresh takes it off');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000053a1', 'role', 'authenticated', 'aal', 'aal1')::text, false);
do $$ begin perform public.wear_set(null); raise exception 'TEST FAILED: no two-step'; exception when insufficient_privilege then null; end $$;
reset role;
set role anon;
do $$ begin perform public.wear_set('signature'); raise exception 'TEST FAILED: a visitor'; exception when insufficient_privilege then null; end $$;
reset role;

select 'all wardrobe checks passed' as result;
