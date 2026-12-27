-- 0091: a member's own photo, inside one club. Run after board.sql, on the same database. Made-up people only; the "photos" are only letters.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000092' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Photo Club' $$;
create function pg_temp.said() returns text language sql security definer as $$ select string_agg(h.action, ' | ' order by h.at, h.id) from public.club_history h where h.club_id = pg_temp.club() $$;
create function pg_temp.member(who text) returns public.club_members language sql security definer as $$ select m from public.club_members m where m.club_id = pg_temp.club() and m.user_id = pg_temp.id(who) $$;
create function pg_temp.pic(n integer) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000920' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.shut(c text default 'A') returns text language sql as $$ select '1.1.' || repeat(c, 400) $$;
create function pg_temp.ids() returns jsonb language plpgsql as $$ begin return public.club_names(pg_temp.club()) -> 'photos' -> 'ids'; end; $$;
create function pg_temp.opens(n integer) returns boolean language plpgsql as $$ begin return jsonb_array_length(public.read_club_photos(array[pg_temp.pic(n)]) -> 'photos') = 1; end; $$;
create function pg_temp.photos(x boolean) returns void language sql security definer as $$ update public.kill_switches set enabled = x where name = 'photos' $$;
create function pg_temp.rows() returns bigint language sql security definer as $$ select count(*) from public.club_photos f where f.club_id = pg_temp.club() $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'ph.' || x || '@example.com' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.profiles (id, username, age_band, created_at) select pg_temp.id(x), 'ph_' || x, case x when 'a4' then '13-17' else '18+' end, now() - interval '90 days' from unnest(array['a1','a2','a3','a4','a5','a6']) x;
insert into public.clubs (name, status, asked_by, checked_at) values ('Photo Club', 'approved', pg_temp.id('a1'), now());
-- a1 the president, a4 is 13 to 17, a5 isn't in the club, a6 owns Skate Lodge.
insert into public.club_members (club_id, user_id, role, since) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, now() - interval '80 days' from unnest(array['a1','a2','a3','a4']) x;
insert into public.staff (user_id, role) values (pg_temp.id('a6'), 'owner');

-- Switched off: nothing shows, nothing can be added.
select pg_temp.photos(false);
select pg_temp.act_as('a2');
select pg_temp.want(public.club_names(pg_temp.club()) -> 'photos' = 'null'::jsonb and public.set_club_photo(pg_temp.club(), pg_temp.pic(1), pg_temp.shut()) ->> 'why' = 'photos', 'off is off');
select pg_temp.photos(true);

-- 18 and over, in the club, and a locked picture of the right size.
select pg_temp.want(pg_temp.ok(public.set_club_photo(pg_temp.club(), pg_temp.pic(1), pg_temp.shut())) and pg_temp.ids() ->> 'ph_a2' = pg_temp.pic(1)::text, 'a2 has a photo');
select pg_temp.want(public.set_club_photo(pg_temp.club(), pg_temp.pic(2), 'data:image/jpeg;base64,AAAA') ->> 'why' = 'photo' and public.set_club_photo(pg_temp.club(), pg_temp.pic(2), '1.1.' || repeat('A', 90001)) ->> 'why' = 'photo' and public.set_club_photo(pg_temp.club(), null, pg_temp.shut()) ->> 'why' = 'photo', 'only ones our server locked');
select pg_temp.act_as('a4');
select pg_temp.want(public.set_club_photo(pg_temp.club(), pg_temp.pic(3), pg_temp.shut()) ->> 'why' = 'age' and not (public.club_names(pg_temp.club()) -> 'photos' ->> 'can')::boolean, 'not under 18');
select pg_temp.want(pg_temp.opens(1), 'but a clubmate of any age sees one');
select pg_temp.act_as('a5');
select pg_temp.want(not pg_temp.ok(public.set_club_photo(pg_temp.club(), pg_temp.pic(3), pg_temp.shut())) and not pg_temp.opens(1), 'nothing from outside the club');
select pg_temp.act_as('a3');
select pg_temp.want(public.set_club_photo(pg_temp.club(), pg_temp.pic(1), pg_temp.shut('B')) ->> 'why' = 'photo', 'not over someone else''s');
-- One at a time: a new one takes its place.
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.set_club_photo(pg_temp.club(), pg_temp.pic(4), pg_temp.shut('C'))) and pg_temp.rows() = 1 and not pg_temp.opens(1) and pg_temp.opens(4), 'the new one takes its place');

-- A block hides it both ways. A club that isn't checked shows none.
select pg_temp.act_as('a3');
select public.block_user('ph_a2');
select pg_temp.want(not pg_temp.opens(4) and not pg_temp.ids() ? 'ph_a2' and not pg_temp.ok(public.report_club_photo(pg_temp.pic(4))), 'not across a block');
select public.unblock_user('ph_a2');
select pg_temp.want(pg_temp.opens(4), 'and back');

-- Reported: hidden from everyone but its own skater, at once. The owner looks, and it's written down.
select pg_temp.want(pg_temp.ok(public.report_club_photo(pg_temp.pic(4))) and not pg_temp.opens(4), 'hidden at once');
select pg_temp.act_as('a1');
select pg_temp.want(not pg_temp.opens(4) and not pg_temp.ids() ? 'ph_a2', 'from the president too');
select pg_temp.want(not pg_temp.ok(public.report_club_photo(pg_temp.pic(4))), 'one that can''t be seen can''t be reported');
do $$ begin perform public.owner_club_photo(pg_temp.pic(4)); raise exception 'TEST FAILED: only the owner opens one'; exception when insufficient_privilege then null; end $$;
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.opens(4) and (public.club_names(pg_temp.club()) -> 'photos' ->> 'waiting')::boolean and (public.club_names(pg_temp.club()) -> 'photos' ->> 'hidden')::boolean and public.set_club_photo(pg_temp.club(), pg_temp.pic(5), pg_temp.shut()) ->> 'why' = 'waiting', 'no new one until it is looked at');
select pg_temp.want(not pg_temp.ok(public.report_club_photo(pg_temp.pic(4))), 'not your own');
select pg_temp.want(pg_temp.ok(public.drop_club_photo(pg_temp.club())) and pg_temp.rows() = 0, 'they can take it down');
select pg_temp.act_as('a6');
select pg_temp.want(jsonb_array_length(public.owner_club_photos()) = 1 and public.owner_club_photo(pg_temp.pic(4)) ->> 'body' = pg_temp.shut('C'), 'the owner can still look');
select pg_temp.want(pg_temp.ok(public.owner_keep_club_photo(pg_temp.pic(4))) and pg_temp.ok(public.owner_club_photo_done(pg_temp.pic(4), true)), 'kept, then taken down');
select pg_temp.want(jsonb_array_length(public.owner_club_photos()) = 0 and not pg_temp.ok(public.owner_club_photo_done(pg_temp.pic(4), false)), 'once');
select pg_temp.want(pg_temp.ok(public.owner_club_photo(pg_temp.pic(4))), 'the kept copy opens');
select pg_temp.act_as('a2');
select pg_temp.want(public.set_club_photo(pg_temp.club(), pg_temp.pic(4), pg_temp.shut('C')) ->> 'why' = 'photo' and pg_temp.ok(public.set_club_photo(pg_temp.club(), pg_temp.pic(6), pg_temp.shut('D'))), 'not that one again; another is fine');
-- The picture under one id never changes: only a new id is a new picture, or one could be swapped for another while it is looked at.
select pg_temp.want(pg_temp.ok(public.set_club_photo(pg_temp.club(), pg_temp.pic(6), pg_temp.shut('Z'))), 'the same id again is taken, as after a lost answer');
select pg_temp.want(public.read_club_photos(array[pg_temp.pic(6)])::text like '%' || pg_temp.shut('D') || '%' and public.read_club_photos(array[pg_temp.pic(6)])::text not like '%' || pg_temp.shut('Z') || '%', 'and changes nothing');
-- Found fine: shown again, and a second report doesn't hide it.
select pg_temp.act_as('a3');
select pg_temp.want(pg_temp.ok(public.report_club_photo(pg_temp.pic(6))), 'reported again');
select pg_temp.act_as('a6');
select pg_temp.want(pg_temp.ok(public.owner_club_photo_done(pg_temp.pic(6), false)), 'found fine');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.opens(6) and public.report_club_photo(pg_temp.pic(6)) @> '{"ok": true, "hidden": false}' and pg_temp.opens(6), 'and stays, and the page is told so');

-- The president takes one down; a member can't.
select pg_temp.act_as('a3');
select pg_temp.want(not pg_temp.ok(public.drop_club_photo(pg_temp.club(), 'ph_a2')) and pg_temp.rows() = 1, 'not by a member');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.drop_club_photo(pg_temp.club(), 'ph_a2')) and pg_temp.rows() = 0 and pg_temp.said() like '%took down the club photo of ph_a2%', 'by the president, and written down');

-- Gone when they leave, and with "Download everything" while they're here.
select pg_temp.act_as('a2');
select pg_temp.want(pg_temp.ok(public.set_club_photo(pg_temp.club(), pg_temp.pic(7), pg_temp.shut('E'))), 'one more');
select pg_temp.want(jsonb_array_length(public.my_club_life() -> 'club_photos') = 1, 'in my own copy');
select public.leave_club(pg_temp.club());
select pg_temp.want(pg_temp.rows() = 0, 'gone with the member');
do $$ begin perform 1 from public.club_photos; raise exception 'TEST FAILED: the photos can be read'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.club_photo_ids(1); raise exception 'TEST FAILED: the helper can be called'; exception when insufficient_privilege then null; end $$;
reset role;
delete from public.kept_photos where id = pg_temp.pic(4);
delete from public.clubs where name = 'Photo Club';
delete from auth.users where email like 'ph.%@example.com';
select pg_temp.want(not exists (select 1 from public.club_photo_reports), 'reports go with the account');
select 'club_photos: all passed' as result;
