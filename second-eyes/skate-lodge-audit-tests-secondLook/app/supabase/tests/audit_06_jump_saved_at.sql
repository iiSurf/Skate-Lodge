-- Audit 06 (BUG, low): a Jump Lab result's XP day comes from saved_at, which the phone writes. BUILD.md phase 3:
-- "Anything that ever awards points uses the server's own times (synced_at, check-ins), never saved_at". xp_items (0009)
-- uses coalesce(filmed_at, saved_at), so a skater already at today's 300 can push results onto yesterday's limit by
-- back-dating saved_at. Expected to FAIL until fixed.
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
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006a7', 'audit06.saved@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000006a7', 'audit06_saved', '18+', now() - interval '10 days');

select pg_temp.act_as('00000000-0000-0000-0000-0000000006a7');
-- Sent today, with no filming time and the phone's own saved_at a day back.
insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('s1', 'other', 1, 1, 'fell', now() - interval '1 day');
do $$
declare p jsonb := public.my_progress();
begin
  if (p ->> 'total')::int <> 5 then raise exception 'TEST FAILED (setup): total %', p ->> 'total'; end if;
  if (p ->> 'today')::int <> 5 then
    raise exception 'TEST FAILED: BUG: a result sent today counts on the day of the phone''s saved_at (today % XP, total %)', p ->> 'today', p ->> 'total';
  end if;
end;
$$;
