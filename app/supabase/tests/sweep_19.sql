-- What the sweep of 2026-12-30 found (0104). Made-up people only.
\set ON_ERROR_STOP 1

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000119' || who)::uuid $$;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000119' || who, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
create function pg_temp.want(x boolean, what text) returns void language plpgsql as $$ begin if x is not true then raise exception 'TEST FAILED: %', what; end if; end; $$;
grant execute on all functions in schema pg_temp to public;

reset role;
-- Pia runs both clubs, Ada and Ari skate; Ann joins after the quarter has ended.
update public.kill_switches set enabled = true where name in ('signups', 'club_life', 'practice_hours');
insert into auth.users (id, email) select pg_temp.id(x), 's19.' || x || '@example.com' from unnest(array['a1','a2','a3','a4']) x;
insert into public.profiles (id, username, age_band) select pg_temp.id(x), n, '18+' from (values ('a1','pia_s19'),('a2','ada_s19'),('a3','ari_s19'),('a4','ann_s19')) v(x, n);
create temp table t (club bigint, fresh bigint, day date, year integer, id bigint);
grant all on t to public;
insert into public.clubs (name, status, asked_by, checked_at) select n, 'approved', pg_temp.id('a1'), now() from unnest(array['Sweep Nineteen', 'Fresh Nineteen']) n;
insert into t (club, fresh, day) select (select id from public.clubs where name = 'Sweep Nineteen'), (select id from public.clubs where name = 'Fresh Nineteen'), public.la_today();
update t set year = public.school_year(day - 5);
insert into public.club_members (club_id, user_id, role, since, practice, practice_since, practice_started, on_team) select club, pg_temp.id(x), r, now() - interval '90 days', p, case when p then now() - interval '80 days' end, case when p then now() - interval '80 days' end, p from t, (values ('a1','admin',false),('a2','skater',true),('a3','skater',true)) v(x, r, p);
insert into public.club_members (club_id, user_id, role) select fresh, pg_temp.id('a1'), 'admin' from t;
-- It ended 5 days ago. Ada practiced 10 hours, and one of 13 and a half hours still waits.
insert into public.club_quarters (club_id, year, term, starts, ends, needed, practice) select club, year, 'autumn', day - 60, day - 5, 600, 600 from t;
insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, asked, minutes, ice, state) select club, pg_temp.id('a2'), day - 40, 'here', 'kraken', (day - 40 + time '08:00') at time zone 'America/Los_Angeles', (day - 40 + time '18:00') at time zone 'America/Los_Angeles', 600, 600, 'yes', 'yes' from t;
insert into public.practice_times (club_id, user_id, day, how, rink_id, came, went, asked, minutes, ice, state) select club, pg_temp.id('a3'), day - 10, 'here', 'kent', (day - 10 + time '08:00') at time zone 'America/Los_Angeles', (day - 10 + time '21:30') at time zone 'America/Los_Angeles', 810, 810, 'none', 'waiting' from t;
update t set id = (select max(id) from public.practice_times);
create function pg_temp.line(who text) returns jsonb language sql as $$ select p from t, jsonb_array_elements(public.practice_summary(club, year, 'autumn') -> 'people') p where p ->> 'username' = who $$;
grant execute on function pg_temp.line(text) to public;

select public.tidy_practice();
select pg_temp.want((select count(*) = 2 and bool_and(asked and on_team and goal = 600) from public.practice_totals p, t where p.club_id = t.club) and (select closed = day from public.club_quarters q, t where q.club_id = t.club), 'the night after it ends, who it was asked of is written down');
select pg_temp.want((select count(*) from public.practice_times x, t where x.club_id = t.club and x.rink_id is not null) = 2, 'and the skates keep their rinks for the 30 days');

-- A stay of more than 12 hours can be answered, after the quarter too, and its totals follow.
select pg_temp.act_as('a1');
select pg_temp.want((public.decide_practice(club, id, 810, null, null) ->> 'ok')::boolean, 'a stay of 13 and a half hours gets its yes') from t;
select pg_temp.want(public.decide_practice(club, id, 1441, 'longer', 810) ->> 'why' = 'minutes', 'more than a day never') from t;
reset role; select public.tidy_practice();
select pg_temp.want((select practiced = 810 from public.practice_totals where user_id = pg_temp.id('a3')), 'an answer after it ended still counts');

-- Winter: Ada stops, Ari leaves the team, and Ann starts. Autumn stays as it was.
insert into public.club_members (club_id, user_id, role, practice, practice_since, on_team) select club, pg_temp.id('a4'), 'skater', true, now(), true from t;
select pg_temp.act_as('a1');
select pg_temp.want((public.save_practice_skaters(club, '{"ada_s19": false}') ->> 'ok')::boolean, 'practice hours taken away') from t;
reset role; update public.club_members set on_team = false where user_id = pg_temp.id('a3');
do $$
begin
  for i in 1 .. 2 loop
    perform pg_temp.act_as('a1');
    perform pg_temp.want((pg_temp.line('ada_s19') ->> 'goal')::integer = 600 and (pg_temp.line('ada_s19') ->> 'practiced')::integer = 600, 'she stays in the summary, pass ' || i);
    perform pg_temp.want((pg_temp.line('ari_s19') ->> 'needed')::integer = 600, 'he was on the team then, pass ' || i);
    perform pg_temp.want(pg_temp.line('ann_s19') is null, 'someone new was never asked for it, pass ' || i);
    perform set_config('role', 'none', false);
    perform public.tidy_practice();
  end loop;
end $$;
select pg_temp.want((select goal = 600 and practiced = 600 and needed = 600 from public.practice_totals where user_id = pg_temp.id('a2')) and not exists (select 1 from public.practice_totals where user_id = pg_temp.id('a4')), 'and the kept lines say the same');

select pg_temp.act_as('a4'); select pg_temp.want((public.club_life(club) #>> '{practice,ends}')::date = day - 5, 'Home is told when it ended') from t; reset role;

-- Its last day moved to after today: open again, and by today's switches.
update public.club_quarters q set ends = t.day + 5 from t where q.club_id = t.club;
select public.tidy_practice();
select pg_temp.want(not exists (select 1 from public.practice_totals p, t where p.club_id = t.club) and (select closed is null from public.club_quarters q, t where q.club_id = t.club), 'not over any more, so nothing is kept');
select pg_temp.act_as('a1'); select pg_temp.want(pg_temp.line('ann_s19') is not null and pg_temp.line('ada_s19') ->> 'goal' is null and pg_temp.line('ari_s19') ->> 'needed' is null, 'and it follows the switches');

-- A club with no quarter: the one it's in.
select pg_temp.want(public.practice_board(fresh) ->> 'term' = public.team_hours(fresh, null) ->> 'term' and not public.club_roster(fresh) ? 'history', 'both pages start at the same quarter, and the roster has no history') from t;
reset role;
select pg_temp.want(string_agg(public.usual_term(d), ' ' order by d) = 'autumn autumn winter winter winter spring spring', 'the quarter by the day') from unnest(array['2026-07-01','2026-12-11','2026-12-12','2027-01-02','2027-03-19','2027-03-20','2027-06-30']::date[]) d;
select pg_temp.act_as('a1');
select pg_temp.want(public.practice_board(fresh) ->> 'term' = (select case when to_char(day, 'MMDD') between '0701' and '1211' then 'autumn' when to_char(day, 'MMDD') between '0320' and '0630' then 'spring' else 'winter' end), 'and that is the one shown') from t;
reset role;
