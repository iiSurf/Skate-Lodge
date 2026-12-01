-- Tries to break block and report in a real Postgres (CI runs it after the other checks). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
  end if;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000004a1', 'block.a@example.com'), ('00000000-0000-0000-0000-0000000004b1', 'block.b@example.com'),
  ('00000000-0000-0000-0000-0000000004c1', 'block.c@example.com'), ('00000000-0000-0000-0000-0000000004d1', 'block.d@example.com'),
  ('00000000-0000-0000-0000-0000000004e1', 'block.e@example.com'), ('00000000-0000-0000-0000-0000000004f1', 'block.owner@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band) values
  ('00000000-0000-0000-0000-0000000004a1', 'axel_amy', '18+'), ('00000000-0000-0000-0000-0000000004b1', 'bully_bo', '18+'),
  ('00000000-0000-0000-0000-0000000004c1', 'camel_cy', '18+'), ('00000000-0000-0000-0000-0000000004d1', 'drag_di', '18+'),
  ('00000000-0000-0000-0000-0000000004e1', 'edge_ed', '13-17'), ('00000000-0000-0000-0000-0000000004f1', 'lodge_keeper', '18+');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000004f1', 'owner');

-- ---------- a visitor can do nothing ----------
select pg_temp.act_as(null);
do $$
begin
  begin
    perform public.block_user('bully_bo');
    raise exception 'TEST FAILED: a visitor could block';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.review_reports();
    raise exception 'TEST FAILED: a visitor could read reports';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- blocking ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a1');
do $$
declare r jsonb;
begin
  r := public.block_user('no_such_skater');
  if r <> '{"ok": true}'::jsonb then raise exception 'TEST FAILED: a name that doesn''t exist answered differently: %', r; end if;
  r := public.block_user('Bully_Bo ');
  if r <> '{"ok": true}'::jsonb then raise exception 'TEST FAILED: blocking answered %', r; end if;
  r := public.block_user('axel_amy');
  if (select count(*) from public.my_blocks()) <> 1 or (select username from public.my_blocks()) <> 'bully_bo' then
    raise exception 'TEST FAILED: my blocks were wrong';
  end if;
  begin
    perform 1 from public.blocks;
    raise exception 'TEST FAILED: a skater could read the blocks table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.is_blocked_between('00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004b1');
    raise exception 'TEST FAILED: a skater could ask whether two accounts blocked each other';
  exception when insufficient_privilege then null;
  end;
  perform public.unblock_user('bully_bo');
  if exists (select 1 from public.my_blocks()) then raise exception 'TEST FAILED: unblocking didn''t'; end if;
end;
$$;
-- The person blocked sees nothing: no list of who blocked them.
select pg_temp.act_as('00000000-0000-0000-0000-0000000004b1');
do $$
begin
  if exists (select 1 from public.my_blocks()) then raise exception 'TEST FAILED: the blocked skater saw a block'; end if;
end;
$$;

-- ---------- reporting ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a1');
do $$
declare r jsonb;
begin
  if (public.report_account('bully_bo', 'mean', null) ->> 'ok')::boolean then raise exception 'TEST FAILED: a reason outside the four went in'; end if;
  if (public.report_account('bully_bo', 'unkind', repeat('x', 201)) ->> 'ok')::boolean then raise exception 'TEST FAILED: a note over 200 characters went in'; end if;
  r := public.report_account('bully_bo', 'unkind', 'Keeps sending mean stickers');
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a good report was refused: %', r; end if;
  if not exists (select 1 from public.my_blocks() where username = 'bully_bo') then raise exception 'TEST FAILED: "block them too" didn''t block'; end if;
  r := public.report_account('bully_bo', 'other', 'Second thoughts', false);
  r := public.report_account('no_such_skater', 'unkind', null);
  if not (r ->> 'ok')::boolean then raise exception 'TEST FAILED: reporting a name that doesn''t exist answered differently'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000004c1');
select public.report_account('bully_bo', 'unkind', 'Rude in the club channel', false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000004d1');
select public.report_account('bully_bo', 'unkind', null, false);
select public.report_account('edge_ed', 'under-13', null, false);
-- The daily limit: 10 reports a day.
do $$
declare r jsonb;
begin
  for k in 1..8 loop
    r := public.report_account('camel_cy', 'other', null, false);
  end loop;
  r := public.report_account('camel_cy', 'other', null, false);
  if r ->> 'why' is distinct from 'limit' then raise exception 'TEST FAILED: the 11th report in a day went in (%)', r; end if;
end;
$$;

-- ---------- the owner's review ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a1');
do $$
begin
  begin
    perform public.review_reports();
    raise exception 'TEST FAILED: a skater could read the review';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.close_account('bully_bo');
    raise exception 'TEST FAILED: a skater could pause an account';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000004f1');
do $$
declare v jsonb := public.review_reports(); first jsonb;
begin
  first := v -> 'accounts' -> 0;
  if first ->> 'username' <> 'bully_bo' or (first ->> 'skaters')::int <> 3 then raise exception 'TEST FAILED: 3 skaters weren''t first: %', first; end if;
  if (first -> 'reasons' ->> 'unkind')::int <> 2 or (first -> 'reasons' ->> 'other')::int <> 1 then raise exception 'TEST FAILED: reasons were %', first -> 'reasons'; end if;
  if jsonb_array_length(first -> 'notes') <> 2 then raise exception 'TEST FAILED: notes were %', first -> 'notes'; end if;
  if v::text ~ '4a1|4c1|4d1|axel_amy|drag_di' then raise exception 'TEST FAILED: the review showed who reported'; end if;
  if (public.close_account('lodge_keeper') ->> 'ok')::boolean then raise exception 'TEST FAILED: the owner paused their own account'; end if;
  if (public.delete_under_13('bully_bo') ->> 'ok')::boolean then raise exception 'TEST FAILED: deleted without an under-13 report'; end if;
  perform public.close_account('bully_bo');
end;
$$;

-- ---------- a paused account stops at once, but can read its profile and delete itself ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000004b1');
do $$
begin
  if public.account_ready() then raise exception 'TEST FAILED: a paused account was still ready'; end if;
  if (select closed_at from public.profiles where id = auth.uid()) is null then raise exception 'TEST FAILED: a paused skater couldn''t see it was paused'; end if;
  begin
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('p1', current_date, 30, now());
    raise exception 'TEST FAILED: a paused account saved a session';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.block_user('axel_amy');
    raise exception 'TEST FAILED: a paused account could block';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- reopen, dismiss, under 13, and 30 days ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000004f1');
do $$
declare v jsonb;
begin
  perform public.reopen_account('bully_bo');
  perform public.dismiss_reports('camel_cy');
  if not (public.delete_under_13('edge_ed') ->> 'ok')::boolean then raise exception 'TEST FAILED: the under-13 account wasn''t deleted'; end if;
  v := public.review_reports();
  if jsonb_array_length(v -> 'accounts') <> 0 then raise exception 'TEST FAILED: settled reports stayed: %', v -> 'accounts'; end if;
  if (select string_agg(x ->> 'action', ',' order by x ->> 'at') from jsonb_array_elements(v -> 'done') x) <> 'paused,reopened,dismissed,deleted, under 13' then
    raise exception 'TEST FAILED: what the owner did was %', v -> 'done';
  end if;
  perform public.close_account('drag_di');
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000004e1') then raise exception 'TEST FAILED: the under-13 account is still there'; end if;
  if exists (select 1 from public.account_reports) then raise exception 'TEST FAILED: notes of settled reports were kept'; end if;
  update public.profiles set closed_at = now() - interval '31 days' where username = 'drag_di';
  -- Two statements: one statement would still see the account it deletes.
  if public.forget_closed() <> 1 then raise exception 'TEST FAILED: the 30-day job didn''t delete exactly one account'; end if;
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000004d1') then
    raise exception 'TEST FAILED: an account paused over 30 days wasn''t deleted';
  end if;
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

select 'all block and report checks passed' as result;
