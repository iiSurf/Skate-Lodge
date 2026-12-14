-- Audit 06 (BUG): a Jump Lab result changed long after its window still earns. LOG.md 2026-11-29 ("the separate review
-- of XP") fixed this for sessions ("late edits earn nothing", late_sessions), but jump_results have no such guard: an old
-- result whose outcome is changed to "landed" weeks later becomes a first landing and adds 50 XP to an old day.
-- Expected to FAIL until fixed. Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  else
    perform set_config('role', 'authenticated', false);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  end if;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006b1', 'audit06.jump@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000006b1', 'audit06_jump', '18+', now() - interval '40 days');

-- A salchow that fell, filmed and synced 20 days ago (made old by hand, as time would).
select pg_temp.act_as('00000000-0000-0000-0000-0000000006b1');
insert into public.jump_results (id, jump, level, tried, outcome, saved_at, filmed_at)
  values ('old-fall', 'salchow', 1, 1, 'fell', now(), now());
reset role;
set session_replication_role = replica;
update public.jump_results set first_synced_at = now() - interval '20 days', synced_at = now() - interval '20 days',
  filmed_at = now() - interval '20 days', saved_at = now() - interval '20 days' where id = 'old-fall';
set session_replication_role = origin;

select pg_temp.act_as('00000000-0000-0000-0000-0000000006b1');
do $$
declare p jsonb := public.my_progress();
begin
  if (p ->> 'total')::int <> 5 then raise exception 'TEST FAILED (setup): the old fall should give 5, gave %', p ->> 'total'; end if;
end;
$$;

-- Today, the skater rewrites that old result as landed.
update public.jump_results set outcome = 'landed' where id = 'old-fall';
do $$
declare p jsonb := public.my_progress();
begin
  if (p ->> 'total')::int <> 5 then
    raise exception 'TEST FAILED: BUG: changing a 20-day-old Jump Lab result to landed earned XP (total % instead of 5)', p ->> 'total';
  end if;
end;
$$;
