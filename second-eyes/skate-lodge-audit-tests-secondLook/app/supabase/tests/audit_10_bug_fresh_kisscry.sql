-- Audit 10, BUG: on a Fresh Ice day the kiss and cry says a session added half the XP it really added.
-- ROADMAP "Phase 5's numbers": "on a Fresh Ice day, that day's practice counts twice and the day's limit is 600 XP in place
-- of 300". 0017 taught progress_state about Fresh Ice days, but my_progress (0010) still works out session.added and
-- session.capped with its own "cap constant integer := 300" and no doubling. kisscry.js shows session.added as "N XP." and,
-- when capped, "Today's limit is <p.cap> XP" with p.cap = 600 from progress_state.
-- EXPECTED TO FAIL until my_progress knows about Fresh Ice days.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000001b0001', 'audit10.fk@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000001b0001', 'aud10_fk', '18+', now() - interval '3 days');
-- A goal of 7 so no goal ring closes today, and today is this skater's Fresh Ice day.
insert into public.weekly_goals (user_id, from_week, goal) values ('00000000-0000-0000-0000-0000001b0001', date_trunc('week', pg_temp.d(0))::date, 7);
insert into public.fresh_ice_days (user_id, day) values ('00000000-0000-0000-0000-0000001b0001', pg_temp.d(0));

select pg_temp.act_as('00000000-0000-0000-0000-0000001b0001');
-- The first session today: 20 + 60 minutes = 80 XP, which counts twice today.
insert into public.practice_sessions (id, date, minutes, saved_at) values ('fk1', pg_temp.d(0), 60, now());
do $$
declare p jsonb := public.my_progress('fk1');
begin
  if (p ->> 'today')::int <> 160 then raise exception 'setup: expected today = 160 on a Fresh Ice day, got %', p ->> 'today'; end if;
  if (p -> 'session' ->> 'added')::int <> 160 then
    raise exception 'BUG: on a Fresh Ice day the kiss and cry says this session added % XP, but today went from 0 to % XP (cap %)',
      p -> 'session' ->> 'added', p ->> 'today', p ->> 'cap';
  end if;
end;
$$;

select 'audit 10 fresh kiss and cry: passed' as result;
