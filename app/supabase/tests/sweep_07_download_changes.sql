-- BUG 07-a: "Download everything" leaves out a schedule change the skater suggested (once it is live or over) and the
-- "this is wrong" calls they made, though the privacy page says both are kept with the account.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000007a1', 'sweep07.a@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000007a1', 'sweep_seven_a', '18+', now() - interval '2 days');
insert into public.session_changes (rink_id, action, kind, day, start_time, end_time, status, by_user, live_at)
  values ('kent', 'add', 'freestyle', '2031-03-04', '06:15', '07:05', 'live', '00000000-0000-0000-0000-0000000007a1', now());
insert into public.change_reports (change_id, user_id) select id, '00000000-0000-0000-0000-0000000007a1' from public.session_changes where day = '2031-03-04';

select pg_temp.act_as('00000000-0000-0000-0000-0000000007a1');
do $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  everything text := '';
  f text;
begin
  everything := public.my_ice(today, today)::text || public.my_inbox()::text || public.my_friends()::text || public.my_clubs()::text
    || public.my_coaching()::text || public.my_reports()::text || public.my_fresh_ice()::text || public.my_rink_sharing()::text
    || public.my_skate_extras()::text;
  if position('2031-03-04' in everything) = 0 then
    raise exception 'TEST FAILED (BUG 07-a): the download holds no trace of the live change this skater suggested (2031-03-04, 06:15) or of their "this is wrong" call';
  end if;
end;
$$;
