-- Sweep 08: same hole as sweep_08_backdate.sql for Jump Lab: the late check in 0022 uses the OLD filmed_at.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end; $$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000008e1', 'sw08.jump@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000008e1', 'sw08_jump', '18+', now() - interval '30 days');
set session_replication_role = replica;
insert into public.jump_results (user_id, id, jump, level, tried, outcome, saved_at, filmed_at, first_synced_at) values
  ('00000000-0000-0000-0000-0000000008e1', 'placeholder', 'axel', 1, 1, 'fell', now() - interval '10 days', '2099-01-01', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000008e1', 'control', 'axel', 1, 1, 'fell', now() - interval '10 days', now() - interval '10 days', now() - interval '10 days');
set session_replication_role = default;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008e1');
do $$
begin
  -- Control: an honest old result changed to landed now earns nothing (0022 fix for 06-a).
  update public.jump_results set outcome = 'landed' where id = 'control';
  if (public.my_progress() ->> 'total')::int <> 0 then raise exception 'TEST FAILED (setup): control earned %', public.my_progress() ->> 'total'; end if;
  update public.jump_results set outcome = 'fell' where id = 'control';
  -- Placeholder moved onto the day after it first arrived, and changed to a first landed axel, long after that window.
  update public.jump_results set filmed_at = now() - interval '9 days', outcome = 'landed' where id = 'placeholder';
  if (public.my_progress() ->> 'total')::int > 0 then
    raise exception 'TEST FAILED: BUG 08-d: a Jump Lab result first sent 10 days ago (dated 2099), moved to 9 days ago and changed to landed, earned % XP', public.my_progress() ->> 'total';
  end if;
end; $$;
select 'ok' as result;
