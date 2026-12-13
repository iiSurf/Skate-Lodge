-- Tries the gate's clean-up and counts (0043) in a real Postgres (CI runs it after the other checks): old traces go, fresh
-- ones stay, records kept with an account stay, the counts carry no names, only the owner's phones are given, and nobody
-- but the job's key can run any of it. Made-up emails only.
\set ON_ERROR_STOP 1

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000043a1', 'tidy.owner@example.com'), ('00000000-0000-0000-0000-0000000043b1', 'tidy.b@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000043a1', 'owner') on conflict do nothing;

-- One old and one fresh row of each kind.
insert into public.safety_tries (user_id, day, kind, n) values
  ('00000000-0000-0000-0000-0000000043b1', public.la_today() - 10, 'ask', 3),
  ('00000000-0000-0000-0000-0000000043b1', public.la_today(), 'ask', 2);
insert into public.push_sends (user_id, day, n) values
  ('00000000-0000-0000-0000-0000000043b1', public.la_today() - 5, 1), ('00000000-0000-0000-0000-0000000043b1', public.la_today(), 1);
insert into public.rink_map_limits (user_id, day, starts) values
  ('00000000-0000-0000-0000-0000000043a1', public.la_today() - 1, 2), ('00000000-0000-0000-0000-0000000043b1', public.la_today(), 2);
insert into public.friend_codes (code, user_id, expires_at) values
  ('TKDYAAAAAA', '00000000-0000-0000-0000-0000000043a1', now() - interval '1 minute'),
  ('TKDYBBBBBB', '00000000-0000-0000-0000-0000000043b1', now() + interval '5 minutes');
insert into public.checkins (user_id, rink_id, at) values
  ('00000000-0000-0000-0000-0000000043a1', 'kent', now() - interval '5 hours'), ('00000000-0000-0000-0000-0000000043b1', 'kent', now());
insert into public.invites (code, email, expires_at, used_at) values
  ('TIDYOLDUSED1', 'tidy.old@example.com', now() - interval '50 days', now() - interval '40 days'),
  ('TIDYOLDOPEN1', 'tidy.open@example.com', now() - interval '31 days', null),
  ('TIDYNEWOPEN1', 'tidy.new@example.com', now() + interval '10 days', null);
insert into public.job_runs (name, last_started) values ('spike:tidy-old', now() - interval '31 days'), ('spike:tidy-new', now())
  on conflict (name) do update set last_started = excluded.last_started;
insert into public.owner_actions (at, action, username) values (now() - interval '3 years', 'paused', 'tidy_old'), (now(), 'paused', 'tidy_new');
-- A record kept with an account: must stay whatever its age.
insert into public.blocks (user_id, blocked, at) values ('00000000-0000-0000-0000-0000000043b1', '00000000-0000-0000-0000-0000000043a1', now() - interval '90 days');
-- Phones: the owner's and another skater's.
insert into public.push_phones (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-0000000043a1', 'https://web.push.apple.com/tidy-owner-phone-000000000000', repeat('A', 87), repeat('B', 22)),
  ('00000000-0000-0000-0000-0000000043b1', 'https://web.push.apple.com/tidy-skater-phone-00000000000', repeat('A', 87), repeat('B', 22));

-- Nobody but the job's key may run these.
do $$
begin
  if has_function_privilege('anon', 'public.tidy_logs()', 'execute') or has_function_privilege('authenticated', 'public.tidy_logs()', 'execute')
     or has_function_privilege('anon', 'public.spike_counts(timestamptz)', 'execute') or has_function_privilege('authenticated', 'public.spike_counts(timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.owner_phones()', 'execute') or has_function_privilege('authenticated', 'public.owner_phones()', 'execute') then
    raise exception 'TEST FAILED: a visitor or a skater may run the clean-up, the counts or the owner''s phones';
  end if;
  if not has_function_privilege('service_role', 'public.tidy_logs()', 'execute') or not has_function_privilege('service_role', 'public.spike_counts(timestamptz)', 'execute')
     or not has_function_privilege('service_role', 'public.owner_phones()', 'execute') then
    raise exception 'TEST FAILED: the job can''t run the clean-up, the counts or the owner''s phones';
  end if;
  if not exists (select 1 from public.kill_switches where name = 'spike_alerts' and enabled) then
    raise exception 'TEST FAILED: the spike_alerts switch is missing or off';
  end if;
end;
$$;

-- As a signed-in skater: refused.
set role authenticated;
do $$
begin
  perform public.tidy_logs();
  raise exception 'TEST FAILED: a skater ran tidy_logs';
exception when insufficient_privilege then null;
end;
$$;
reset role;

-- The counts, then the clean-up, as the job.
set role service_role;
create temp table tidy_counts as select public.spike_counts(now() - interval '6 hours') as c;
create temp table tidy_phones as select * from public.owner_phones();
create temp table tidy_out as select public.tidy_logs() as o;
reset role;

do $$
declare
  c jsonb := (select c from tidy_counts);
  o jsonb := (select o from tidy_out);
begin
  -- Numbers only, and the kinds the server expects.
  if (select count(*) from jsonb_each(c) e where jsonb_typeof(e.value) <> 'number') > 0 then raise exception 'TEST FAILED: spike_counts gave something other than numbers: %', c; end if;
  if not (c ?& array['signups', 'reports', 'under13', 'blocks', 'proposals', 'failed_reads', 'map_starts', 'asks']) then raise exception 'TEST FAILED: spike_counts is missing a kind: %', c; end if;
  if (c ->> 'signups')::int < 2 then raise exception 'TEST FAILED: the two new accounts weren''t counted: %', c; end if;
  if (c ->> 'map_starts')::int < 2 or (c ->> 'asks')::int < 2 then raise exception 'TEST FAILED: today''s map starts or asks weren''t counted: %', c; end if;
  -- The 90-day-old block isn't in the last 6 hours.
  if exists (select 1 from public.blocks b where b.at >= now() - interval '6 hours' and b.user_id = '00000000-0000-0000-0000-0000000043b1') then raise exception 'TEST FAILED: setup'; end if;

  if not exists (select 1 from tidy_phones where endpoint like '%tidy-owner-phone%') then raise exception 'TEST FAILED: the owner''s phone wasn''t given'; end if;
  if exists (select 1 from tidy_phones where endpoint like '%tidy-skater-phone%') then raise exception 'TEST FAILED: a skater''s phone was given as the owner''s'; end if;

  if exists (select 1 from public.safety_tries where user_id = '00000000-0000-0000-0000-0000000043b1' and day < public.la_today() - 2) then raise exception 'TEST FAILED: old safety_tries stayed'; end if;
  if not exists (select 1 from public.safety_tries where user_id = '00000000-0000-0000-0000-0000000043b1' and day = public.la_today()) then raise exception 'TEST FAILED: today''s safety_tries went'; end if;
  if exists (select 1 from public.push_sends where user_id = '00000000-0000-0000-0000-0000000043b1' and day < public.la_today() - 1) then raise exception 'TEST FAILED: old push_sends stayed'; end if;
  if not exists (select 1 from public.push_sends where user_id = '00000000-0000-0000-0000-0000000043b1' and day = public.la_today()) then raise exception 'TEST FAILED: today''s push_sends went'; end if;
  if exists (select 1 from public.rink_map_limits where user_id = '00000000-0000-0000-0000-0000000043a1') then raise exception 'TEST FAILED: yesterday''s map counts stayed'; end if;
  if not exists (select 1 from public.rink_map_limits where user_id = '00000000-0000-0000-0000-0000000043b1') then raise exception 'TEST FAILED: today''s map counts went'; end if;
  if exists (select 1 from public.friend_codes where code = 'TKDYAAAAAA') or not exists (select 1 from public.friend_codes where code = 'TKDYBBBBBB') then raise exception 'TEST FAILED: friend codes'; end if;
  if exists (select 1 from public.checkins where user_id = '00000000-0000-0000-0000-0000000043a1') or not exists (select 1 from public.checkins where user_id = '00000000-0000-0000-0000-0000000043b1') then raise exception 'TEST FAILED: check-ins'; end if;
  if exists (select 1 from public.invites where code in ('TIDYOLDUSED1', 'TIDYOLDOPEN1')) then raise exception 'TEST FAILED: old invites stayed'; end if;
  if not exists (select 1 from public.invites where code = 'TIDYNEWOPEN1') then raise exception 'TEST FAILED: an open invite went'; end if;
  if exists (select 1 from public.job_runs where name = 'spike:tidy-old') or not exists (select 1 from public.job_runs where name = 'spike:tidy-new') then raise exception 'TEST FAILED: spike claims'; end if;
  if exists (select 1 from public.owner_actions where username = 'tidy_old') or not exists (select 1 from public.owner_actions where username = 'tidy_new') then raise exception 'TEST FAILED: the owner''s record'; end if;
  if not exists (select 1 from public.blocks where user_id = '00000000-0000-0000-0000-0000000043b1') then raise exception 'TEST FAILED: a block (kept with an account) was cleared'; end if;
  if (o ->> 'invites')::int < 2 then raise exception 'TEST FAILED: tidy_logs didn''t report its counts: %', o; end if;
end;
$$;

-- Clean up.
delete from public.job_runs where name like 'spike:tidy-%';
delete from public.owner_actions where username = 'tidy_new';
delete from public.invites where code like 'TIDY%';
delete from auth.users where id in ('00000000-0000-0000-0000-0000000043a1', '00000000-0000-0000-0000-0000000043b1');
