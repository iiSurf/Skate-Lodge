-- 0106: blocking someone takes them out of the invite only channels you look after, and out of nothing else. Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000106' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
create function pg_temp.ok(r jsonb) returns boolean language sql as $$ select coalesce((r ->> 'ok')::boolean, false) $$;
create function pg_temp.club() returns bigint language sql security definer as $$ select id from public.clubs where name = 'Block Test Club' $$;
create function pg_temp.c(x text) returns bigint language sql security definer as $$ select id from public.chats where club_id = pg_temp.club() and name = x $$;
-- Who is in a channel, whoever asks.
create function pg_temp.who(x text) returns text language sql security definer as $$
  select coalesce(string_agg(right(p.username, 2), ' ' order by p.username), '') from public.chat_people q join public.profiles p on p.id = q.user_id where q.chat_id = pg_temp.c(x) $$;
grant execute on all functions in schema pg_temp to public;

reset role;
update public.kill_switches set enabled = true;
insert into auth.users (id, email) select pg_temp.id(x), 'bl.' || x || '@example.com' from unnest(array['a1','b1','c1','d1','e1']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), 'bl_' || x, '18+' from unnest(array['a1','b1','c1','d1','e1']) x;
insert into public.clubs (name, status, asked_by) values ('Block Test Club', 'approved', pg_temp.id('a1'));
-- a1 the president, b1 may make invite only channels, the rest skaters.
insert into public.club_members (club_id, user_id, role, can_lock) select pg_temp.club(), pg_temp.id(x), case x when 'a1' then 'admin' else 'skater' end, x = 'b1' from unnest(array['a1','b1','c1','d1','e1']) x;

select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.make_channel(pg_temp.club(), 'trip', true, array['bl_b1','bl_c1','bl_d1','bl_e1'])) and pg_temp.ok(public.make_channel(pg_temp.club(), 'dress', true, array['bl_c1','bl_d1','bl_e1'])), 'two channels of the president');
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.ok(public.make_channel(pg_temp.club(), 'rides', true, array['bl_a1','bl_c1','bl_d1','bl_e1'])), 'and one of b1');
select pg_temp.want(pg_temp.who('trip') = 'a1 b1 c1 d1 e1' and pg_temp.who('dress') = 'a1 c1 d1 e1' and pg_temp.who('rides') = 'a1 b1 c1 d1 e1', 'as they start');

-- A skater who looks after nothing blocks someone: nobody leaves anything.
select pg_temp.act_as('c1');
select pg_temp.want(pg_temp.ok(public.block_user('bl_d1')) and pg_temp.who('trip') = 'a1 b1 c1 d1 e1' and pg_temp.who('rides') = 'a1 b1 c1 d1 e1', 'a skater''s block takes nobody out');
-- And blocking the one who looks after it doesn't put them out, nor the blocker.
select pg_temp.want(pg_temp.ok(public.block_user('bl_b1')) and pg_temp.who('rides') = 'a1 b1 c1 d1 e1', 'nor the one who looks after it');
-- Remove works across that block.
select pg_temp.act_as('b1');
select pg_temp.want(pg_temp.ok(public.leave_channel(pg_temp.c('rides'), 'bl_c1')) and pg_temp.who('rides') = 'a1 b1 d1 e1', 'they can be removed across a block');

-- b1 looks after trip (may make them) and rides, isn't in dress, and never puts the president out.
select pg_temp.want(pg_temp.ok(public.block_user('bl_d1')) and pg_temp.who('trip') = 'a1 b1 c1 e1' and pg_temp.who('rides') = 'a1 b1 e1' and pg_temp.who('dress') = 'a1 c1 d1 e1', 'out of the ones b1 looks after, and no other');
select pg_temp.want(pg_temp.ok(public.block_user('bl_a1')) and pg_temp.who('trip') = 'a1 b1 c1 e1' and pg_temp.who('rides') = 'a1 b1 e1', 'never the president');
select pg_temp.act_as('d1');
select pg_temp.want(not pg_temp.ok(public.channel_people(pg_temp.c('trip'))) and not pg_temp.ok(public.read_chat(pg_temp.c('trip'))) and not pg_temp.ok(public.add_to_channel(pg_temp.c('trip'), array['bl_d1'])), 'and can''t read it any more');
select pg_temp.want(exists (select 1 from jsonb_array_elements(public.my_chats() -> 'clubs' -> 0 -> 'channels') x where (x ->> 'main')::boolean) and not (public.my_chats()::text like '%"trip"%'), 'the open one stays, the other is gone from the list');

-- Lifting the block brings nobody back, and a report that blocks does the same as a block.
select pg_temp.act_as('b1');
select public.unblock_user('bl_d1');
select pg_temp.want(pg_temp.who('trip') = 'a1 b1 c1 e1' and pg_temp.ok(public.add_to_channel(pg_temp.c('trip'), array['bl_d1'])) and pg_temp.who('trip') = 'a1 b1 c1 d1 e1', 'invited again, not let back in by itself');
select pg_temp.act_as('a1');
select pg_temp.want(pg_temp.ok(public.report_account('bl_e1', 'unkind', null, false)) and pg_temp.who('dress') = 'a1 c1 d1 e1', 'a report alone takes nobody out');
select pg_temp.want(pg_temp.ok(public.report_account('bl_e1', 'unkind', null, true)) and pg_temp.who('trip') = 'a1 b1 c1 d1' and pg_temp.who('dress') = 'a1 c1 d1' and pg_temp.who('rides') = 'a1 b1', 'a report that blocks does');

-- Nobody can call the helper, and blocks from before today are put right by running the file again.
select pg_temp.want(not has_function_privilege('authenticated', 'public.part_in_channels(uuid, uuid)', 'execute') and not has_function_privilege('anon', 'public.part_in_channels(uuid, uuid)', 'execute'), 'the helper is closed');
reset role;
alter table public.blocks disable trigger on_block_channels;
insert into public.blocks (user_id, blocked) values (pg_temp.id('a1'), pg_temp.id('c1'));
alter table public.blocks enable trigger on_block_channels;
select pg_temp.want(pg_temp.who('trip') = 'a1 b1 c1 d1', 'an old block, with both still in');
\ir ../migrations/0106_block_leaves_channels.sql
select pg_temp.want(pg_temp.who('trip') = 'a1 b1 d1' and pg_temp.who('dress') = 'a1 d1', 'taken out once by the file');
select pg_temp.want((select count(*) from pg_trigger where tgname = 'on_block_channels' and tgenabled = 'O') = 1, 'one trigger, after running it twice');
