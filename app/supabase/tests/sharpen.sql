-- Tries to break the time-to-sharpen alert (0030) in a real Postgres: the count from the account's own rows, one alert
-- per sharpening, the phones handed only to the server's key, and nobody reading the alerts. Made-up emails and names.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
create function pg_temp.alerts(uid uuid) returns bigint language sql as $$
  select count(*) from public.sharpen_alerts where user_id = uid;
$$;
-- A pair as the phone keeps it: 10 hours to the limit, set up on December 1 with the given minutes already on it.
create function pg_temp.pair(id text, start_min integer, limit_min integer default 600) returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'kind', 'classic', 'blades', '', 'limitMin', limit_min,
    'since', jsonb_build_object('at', '2026-12-01T12:00:00.000Z', 'day', '2026-12-01'), 'startMin', start_min, 'alerted', '', 'remindAt', 0);
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000ca1', 'sharpen.a@example.com'), ('00000000-0000-0000-0000-000000000cb1', 'sharpen.b@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000ca1', 'remy_runner', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000cb1', 'bo_bystander', '18+', now() - interval '2 days');
update public.kill_switches set enabled = true where name = 'push';
insert into public.push_phones (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-000000000ca1', 'https://web.push.apple.com/sharpen-test-phone-a-0123456789', repeat('A', 87), repeat('B', 22));

-- ---------- the count comes from the account's own rows ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000ca1');
insert into public.skates (current_pair, pairs, updated_at) values ('p-1', jsonb_build_array(pg_temp.pair('p-1', 0), pg_temp.pair('p-2', 0, 1500)), now());
-- Half the blade: nothing. A session the day before set-up, or in another pair, doesn't count.
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values
  ('sh-1', '2026-12-02', 300, '', '2026-12-02T20:00:00Z', 'p-1'),
  ('sh-0', '2026-11-30', 600, '', '2026-11-30T20:00:00Z', 'p-1'),
  ('sh-x', '2026-12-02', 600, '', '2026-12-02T21:00:00Z', 'p-2');
reset role;
do $$
begin
  if pg_temp.alerts('00000000-0000-0000-0000-000000000ca1') <> 0 then raise exception 'TEST FAILED: an alert before the blade was full'; end if;
end;
$$;

-- The session that fills it: one alert, with the minutes worked out by the database.
select pg_temp.act_as('00000000-0000-0000-0000-000000000ca1');
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values ('sh-2', '2026-12-03', 300, '', '2026-12-03T20:00:00Z', 'p-1');
-- Sent again, and one more past the limit: still one alert for this sharpening.
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values ('sh-2', '2026-12-03', 300, '', '2026-12-03T20:00:00Z', 'p-1')
  on conflict (user_id, id) do update set minutes = excluded.minutes, saved_at = excluded.saved_at;
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values ('sh-3', '2026-12-03', 30, '', '2026-12-03T22:00:00Z', 'p-1');
reset role;
do $$
begin
  if pg_temp.alerts('00000000-0000-0000-0000-000000000ca1') <> 1 then raise exception 'TEST FAILED: a full blade gave % alerts, not 1', pg_temp.alerts('00000000-0000-0000-0000-000000000ca1'); end if;
  if (select minutes from public.sharpen_alerts where user_id = '00000000-0000-0000-0000-000000000ca1') <> 600 then raise exception 'TEST FAILED: the minutes were not counted from the rows'; end if;
end;
$$;

-- ---------- nobody but the server reads the alerts or rings ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000ca1');
do $$
begin
  begin
    perform 1 from public.sharpen_alerts;
    raise exception 'TEST FAILED: a skater could read the alerts table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.push_due_sharpen();
    raise exception 'TEST FAILED: a skater could claim alerts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sharpen_check('00000000-0000-0000-0000-000000000cb1', null);
    raise exception 'TEST FAILED: a skater could note an alert for someone';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.blade_minutes('00000000-0000-0000-0000-000000000cb1', '{}'::jsonb, '[]'::jsonb);
    raise exception 'TEST FAILED: a skater could count someone else''s blades';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- The server's key claims it once: the account's phone, with only the minutes.
reset role;
set role service_role;
do $$
declare
  out jsonb := public.push_due_sharpen();
begin
  if jsonb_array_length(out) <> 1 then raise exception 'TEST FAILED: % phones to ring, not 1', jsonb_array_length(out); end if;
  if (out -> 0 ->> 'minutes')::integer <> 600 then raise exception 'TEST FAILED: the alert carried the wrong minutes'; end if;
  if (select array_agg(k order by k) from jsonb_object_keys(out -> 0) k) is distinct from array['auth', 'endpoint', 'minutes', 'p256dh'] then
    raise exception 'TEST FAILED: the alert carried more than the phone and the minutes';
  end if;
  if jsonb_array_length(public.push_due_sharpen()) <> 0 then raise exception 'TEST FAILED: an alert rang twice'; end if;
end;
$$;
reset role;

-- ---------- sharpened: the count starts again, and the next full blade rings again ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000ca1');
update public.skates set updated_at = now(), sharpenings = '[{"id":"s-1","pairId":"p-1","at":"2026-12-04T12:00:00.000Z","day":"2026-12-04","min":630,"shop":"","hollow":""}]';
-- A session on the day of the sharpening, saved before it, belongs to the old edge.
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values
  ('sh-4', '2026-12-04', 500, '', '2026-12-04T09:00:00Z', 'p-1'),
  ('sh-5', '2026-12-05', 300, '', '2026-12-05T20:00:00Z', 'p-1');
reset role;
do $$
begin
  if pg_temp.alerts('00000000-0000-0000-0000-000000000ca1') <> 1 then raise exception 'TEST FAILED: a sharpened blade rang before it was full again'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000ca1');
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values ('sh-6', '2026-12-06', 300, '', '2026-12-06T20:00:00Z', 'p-1');
-- A lower limit on the other pair fills it at once: the record's own save is checked too.
update public.skates set updated_at = now(), pairs = jsonb_build_array(pg_temp.pair('p-1', 0), pg_temp.pair('p-2', 0, 600));
reset role;
do $$
begin
  if pg_temp.alerts('00000000-0000-0000-0000-000000000ca1') <> 3 then raise exception 'TEST FAILED: % alerts after the second fill and the lower limit, not 3', pg_temp.alerts('00000000-0000-0000-0000-000000000ca1'); end if;
end;
$$;

-- ---------- an alert never stops a save ----------
-- Another skater's sessions in a pair id they don't have, and with no skates record at all: kept, and no alert.
select pg_temp.act_as('00000000-0000-0000-0000-000000000cb1');
insert into public.practice_sessions (id, date, minutes, note, saved_at, skates_id) values ('sh-b', '2026-12-06', 600, '', '2026-12-06T20:00:00Z', 'p-1');
reset role;
do $$
begin
  if not exists (select 1 from public.practice_sessions where user_id = '00000000-0000-0000-0000-000000000cb1' and id = 'sh-b') then raise exception 'TEST FAILED: a session was refused over an alert'; end if;
  if pg_temp.alerts('00000000-0000-0000-0000-000000000cb1') <> 0 then raise exception 'TEST FAILED: an alert for a pair that isn''t theirs'; end if;
end;
$$;

-- Alerts off for everyone: claimed, and nothing rings.
update public.kill_switches set enabled = false where name = 'push';
set role service_role;
do $$
begin
  if jsonb_array_length(public.push_due_sharpen()) <> 0 then raise exception 'TEST FAILED: an alert rang with alerts off'; end if;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'push';
