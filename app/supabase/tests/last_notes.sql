-- Tries to break 0050 (CI runs it after the other checks): picks for next week, how many are on the ice, and friends and
-- clubmates seeing who is checked in. Made-up emails and names only.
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
create function pg_temp.id(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000050' || n)::uuid; $$;
create function pg_temp.seen() returns text language sql as $$
  select coalesce(string_agg(x ->> 'username', ',' order by x ->> 'username'), '') from jsonb_array_elements(public.who_checked_in() -> 'people') x;
$$;
create function pg_temp.must(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'TEST FAILED: %', what; end if;
end;
$$;
create function pg_temp.refused(q text, what text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when insufficient_privilege or check_violation or not_null_violation then return;
  end;
  raise exception 'TEST FAILED: %', what;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) select pg_temp.id(n), 'ln.' || n || '@example.com' from unnest(array['a1', 'b1', 'c1', 'd1', 'e1', 'f1']) n;
update public.kill_switches set enabled = false where name = 'signups';
-- ada shares. ben: her friend. cam: her clubmate. dot: a stranger. eli: 13 to 17, ada's friend and clubmate. fay: a clubmate she blocked.
insert into public.profiles (id, username, age_band) values
  (pg_temp.id('a1'), 'ada_ln', '18+'), (pg_temp.id('b1'), 'ben_ln', '18+'), (pg_temp.id('c1'), 'cam_ln', '18+'),
  (pg_temp.id('d1'), 'dot_ln', '18+'), (pg_temp.id('e1'), 'eli_ln', '13-17'), (pg_temp.id('f1'), 'fay_ln', '18+');
select public.make_friends(pg_temp.id('a1'), pg_temp.id('b1'));
select public.make_friends(pg_temp.id('a1'), pg_temp.id('e1'));
do $$
declare c bigint;
begin
  insert into public.clubs (name, status) values ('Last Notes Test Club', 'approved') returning id into c;
  insert into public.club_members (club_id, user_id, role) select c, pg_temp.id(n), 'skater' from unnest(array['a1', 'c1', 'e1', 'f1']) n;
end;
$$;
insert into public.blocks (user_id, blocked) values (pg_temp.id('a1'), pg_temp.id('f1'));

-- ---------- picks ----------
select pg_temp.act_as(pg_temp.id('a1'));
insert into public.week_picks (weeks, updated_at) values ('[{"week": "2026-12-21", "skills": ["pre-free-skate.waltz-jump", "basic-6.bunny-hop"]}]', now());
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-22", "skills": ["a.b"]}]'$q$, 'a week that starts on a Tuesday');
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-21", "skills": []}]'$q$, 'a week with no picks');
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-21", "skills": ["a","b","c","d","e","f"]}]'$q$, 'six picks');
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-21", "skills": ["a","a"]}]'$q$, 'the same pick twice');
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-21", "skills": ["<b>typed words</b>"]}]'$q$, 'typed words');
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-21", "skills": ["a"], "note": "x"}]'$q$, 'an extra field');
select pg_temp.refused($q$update public.week_picks set weeks = '[{"week": "2026-12-21", "skills": ["a"]}, {"week": "2026-12-21", "skills": ["b"]}]'$q$, 'one week twice');
select pg_temp.refused($q$update public.week_picks set weeks = '{}'$q$, 'not a list');
select pg_temp.act_as(pg_temp.id('b1'));
select pg_temp.must((select count(*) from public.week_picks) = 0, 'a friend read the picks');
select pg_temp.refused(format('insert into public.week_picks (user_id, updated_at) values (%L, now())', pg_temp.id('a1')), 'a friend wrote them');
select pg_temp.act_as(pg_temp.id('a1'), 'aal1');
select pg_temp.must((select count(*) from public.week_picks) = 0, 'read without two-step sign-in');
select pg_temp.act_as(null);
select pg_temp.refused('select 1 from public.week_picks', 'a visitor read the picks');

-- ---------- how many are on the ice ----------
select pg_temp.refused($q$select public.report_crowd('kent', 2)$q$, 'a visitor answered');
select pg_temp.refused('select 1 from public.crowd_now', 'a visitor read who answered');
select pg_temp.must((select count(*) from public.crowd_live()) = 0, 'something before anyone answered');
select pg_temp.act_as(pg_temp.id('a1'), 'aal1');
select pg_temp.refused($q$select public.report_crowd('kent', 2)$q$, 'answered without two-step sign-in');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.refused('select 1 from public.crowd_now', 'a skater read who answered');
select pg_temp.refused('select 1 from public.crowd_days', 'a skater read the counts table');
select pg_temp.must(public.report_crowd('kent', 2) ->> 'why' = 'checkin', 'answered without checking in');
select public.check_in('kent');
select pg_temp.must(public.report_crowd('everett', 2) ->> 'why' = 'checkin', 'answered for another rink');
select pg_temp.must(public.report_crowd('kent', 9) ->> 'why' = 'band', 'an answer off the menu');
select pg_temp.must(public.report_crowd('kent', null) ->> 'why' = 'band', 'no answer');
select pg_temp.must((public.report_crowd('kent', 2) ->> 'ok')::boolean, 'a good answer refused');
select pg_temp.act_as(null);
select pg_temp.must((select count(*) from public.crowd_live()) = 0, 'a tap shows at once, so it can be timed');
reset role;
update public.crowd_now set at = now() - interval '6 minutes';
select pg_temp.act_as(null);
select pg_temp.must((select band from public.crowd_live() where rink_id = 'kent') = 2, 'an answer never shows');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must((public.report_crowd('kent', 4) ->> 'ok')::boolean, 'a changed answer refused');
select pg_temp.act_as(null);
select pg_temp.must((select band from public.crowd_live() where rink_id = 'kent') = 2, 'a change can be timed');
reset role;
update public.crowd_now set at = now() - interval '6 minutes';
select pg_temp.act_as(null);
select pg_temp.must((select count(*) from public.crowd_live() where rink_id = 'kent' and band = 4 and reports = 1) = 1, 'a visitor does not see one answer, the changed one');
select pg_temp.must((select extract(epoch from at)::bigint % 300 from public.crowd_live() where rink_id = 'kent') = 0, 'the exact time shows');
reset role;
insert into public.crowd_now (user_id, rink_id, band, day, part, at) values (pg_temp.id('b1'), 'kent', 2, current_date, 'evening', now() - interval '7 minutes'), (pg_temp.id('c1'), 'kent', 2, current_date, 'evening', now() - interval '7 minutes');
select pg_temp.must((select band from public.crowd_live() where rink_id = 'kent') = 2, 'one far-off answer moved the middle');
-- Off: nothing in, nothing out.
update public.kill_switches set enabled = false where name = 'crowd_counts';
select pg_temp.must((select count(*) from public.crowd_live()) = 0, 'shown while switched off');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must(public.report_crowd('kent', 1) ->> 'why' = 'off', 'answered while switched off');
reset role;
update public.kill_switches set enabled = true where name = 'crowd_counts';
-- After 90 minutes: gone live, one count each, no skater left.
update public.crowd_now set at = now() - interval '91 minutes', day = (now() at time zone 'America/Los_Angeles')::date, part = 'evening';
select pg_temp.must((select count(*) from public.crowd_live()) = 0, 'an old answer still shows as now');
select public.forget_old_crowd();
select public.forget_old_crowd();
select pg_temp.must((select count(*) from public.crowd_now) = 0, 'an old answer kept its skater');
select pg_temp.must((select b2 = 2 and b4 = 1 and b1 + b3 = 0 from public.crowd_days where rink_id = 'kent'), 'the counts are wrong');
select pg_temp.must((select band = 2 from public.crowd_history() where rink_id = 'kent'), 'the history is wrong');
insert into public.crowd_days (rink_id, day, part, b1) select 'kent', (now() at time zone 'America/Los_Angeles')::date - n, 'morning', 1 from unnest(array[35, 36, 364, 372, 401]) n;
select pg_temp.must((select count(*) from public.crowd_history() where part = 'morning') = 2, 'the history shows days it should not');
select public.forget_old_crowd();
select pg_temp.must(not exists (select 1 from public.crowd_days where day < (now() at time zone 'America/Los_Angeles')::date - 400), 'counts over 13 months kept');
-- One skater counts once in a part of the day, however often they answer.
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must((public.report_crowd('kent', 3) ->> 'ok')::boolean, 'a second answer later refused');
reset role;
select pg_temp.must((select not counts from public.crowd_now where user_id = pg_temp.id('a1')), 'one skater counts twice in one part of a day');
delete from public.crowd_now;
-- At most 4 new answers a day.
update public.crowd_limits set n = 4 where user_id = pg_temp.id('a1');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must(public.report_crowd('kent', 4) ->> 'why' = 'limit', 'a fifth new answer in one day');

-- ---------- who is checked in ----------
select pg_temp.act_as(null);
select pg_temp.refused('select public.who_checked_in()', 'a visitor asked who is checked in');
select pg_temp.refused($q$select public.share_checkin('kent', 'friends')$q$, 'a visitor shared');
select pg_temp.act_as(pg_temp.id('b1'), 'aal1');
select pg_temp.refused('select public.who_checked_in()', 'asked without two-step sign-in');
select pg_temp.act_as(pg_temp.id('b1'));
select pg_temp.refused('select 1 from public.checkin_shares', 'the table was read');
select pg_temp.refused(format('select public.clubmates_since(%L, %L, now())', pg_temp.id('a1'), pg_temp.id('c1')), 'asked about two others');
select pg_temp.must(pg_temp.seen() = '', 'a check-in alone showed ada to a friend');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must(public.share_checkin('everett', 'both') ->> 'why' = 'checkin', 'shared a rink she is not at');
select pg_temp.must(public.share_checkin('kent', 'everyone') ->> 'why' = 'who', 'shared with everyone');
select pg_temp.must((public.share_checkin('kent', 'friends') ->> 'ok')::boolean, 'sharing refused');
select pg_temp.must(pg_temp.seen() = '', 'ada sees herself in the list');
select pg_temp.act_as(pg_temp.id('b1'));
select pg_temp.must(pg_temp.seen() = 'ada_ln', 'a friend does not see her');
select pg_temp.act_as(pg_temp.id('c1'));
select pg_temp.must(pg_temp.seen() = '', 'a clubmate saw a share for friends only');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must((public.share_checkin('kent', 'both') ->> 'ok')::boolean, 'sharing with clubs refused');
select pg_temp.must(public.my_here_now() -> 'shown_to' ->> 'rink' = 'kent' and (public.my_here_now() -> 'counts_today' ->> 'n')::int > 0, 'her own download misses it');
select pg_temp.act_as(pg_temp.id('c1'));
select pg_temp.must(public.my_here_now() -> 'shown_to' = 'null'::jsonb, 'a download shows someone else''s');
select pg_temp.must(pg_temp.seen() = 'ada_ln', 'a clubmate does not see her');
select pg_temp.must((select array_agg(k order by k) from jsonb_object_keys(public.who_checked_in() -> 'people' -> 0) k) = array['at', 'colour', 'friend', 'rink', 'username'], 'more than the rink, name, colour and time');
select pg_temp.act_as(pg_temp.id('d1'));
select pg_temp.must(pg_temp.seen() = '', 'a stranger saw her');
select pg_temp.act_as(pg_temp.id('f1'));
select pg_temp.must(pg_temp.seen() = '', 'a clubmate she blocked saw her');
-- 13 to 17: friends only, both in what they choose and in what clubmates are shown.
select pg_temp.act_as(pg_temp.id('e1'));
select public.check_in('kent');
select pg_temp.must(public.share_checkin('kent', 'both') ->> 'why' = 'age', 'a skater of 13 to 17 shared with a whole club');
select pg_temp.must((public.share_checkin('kent', 'friends') ->> 'ok')::boolean, 'a skater of 13 to 17 could not share with friends');
reset role;
update public.checkin_shares set clubs = true where user_id = pg_temp.id('e1');
select pg_temp.act_as(pg_temp.id('c1'));
select pg_temp.must(pg_temp.seen() = 'ada_ln', 'a clubmate saw a skater of 13 to 17');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must(pg_temp.seen() = 'eli_ln', 'a friend does not see eli');
-- And not shown an adult clubmate either: eli stops being ada's friend, but not her clubmate.
reset role;
delete from public.friends where pg_temp.id('e1') in (a, b);
select pg_temp.act_as(pg_temp.id('e1'));
select pg_temp.must(pg_temp.seen() = '', 'a skater of 13 to 17 was shown an adult clubmate');
-- A friend again later doesn't bring back a share from before; nor does joining the club after it.
reset role;
select public.make_friends(pg_temp.id('a1'), pg_temp.id('e1'));
update public.friends set since = now() + interval '1 second' where pg_temp.id('e1') in (a, b);
insert into public.club_members (club_id, user_id, role, since) select club_id, pg_temp.id('d1'), 'skater', now() + interval '1 second' from public.club_members where user_id = pg_temp.id('a1');
select pg_temp.act_as(pg_temp.id('e1'));
select pg_temp.must(pg_temp.seen() = '', 'a share came back with a new friendship');
select pg_temp.act_as(pg_temp.id('d1'));
select pg_temp.must(pg_temp.seen() = '', 'someone who joined the club later saw it');
-- Over the look limit: nobody shown, but the skater can still see they are shown, to stop it.
reset role;
create temp table looks as select * from public.rink_map_limits where user_id = pg_temp.id('a1');
select pg_temp.act_as(pg_temp.id('a1'));
do $$ begin for i in 1..61 loop perform public.who_checked_in(); end loop; end; $$;
select pg_temp.must(public.who_checked_in() ->> 'why' = 'limit' and public.who_checked_in() -> 'me' ->> 'rink' = 'kent', 'over the limit, no way to stop');
reset role;
delete from public.rink_map_limits where user_id = pg_temp.id('a1');
-- No longer friends, paused, ended, moved on, or switched off: gone at once.
reset role;
delete from public.friends where a = least(pg_temp.id('a1'), pg_temp.id('b1')) and b = greatest(pg_temp.id('a1'), pg_temp.id('b1'));
select pg_temp.act_as(pg_temp.id('b1'));
select pg_temp.must(pg_temp.seen() = '', 'an old friend still saw her');
reset role;
update public.profiles set closed_at = now() where id = pg_temp.id('a1');
select pg_temp.act_as(pg_temp.id('c1'));
select pg_temp.must(pg_temp.seen() = '', 'a paused account showed');
reset role;
update public.profiles set closed_at = null where id = pg_temp.id('a1');
update public.checkin_shares set at = now() - interval '3 hours', until = now() - interval '1 second' where user_id = pg_temp.id('a1');
select pg_temp.act_as(pg_temp.id('c1'));
select pg_temp.must(pg_temp.seen() = '', 'one that ended still showed');
reset role;
select pg_temp.must(not exists (select 1 from public.checkin_shares where user_id = pg_temp.id('a1')), 'one that ended was kept');
select pg_temp.act_as(pg_temp.id('a1'));
select public.share_checkin('kent', 'both');
reset role;
update public.checkins set at = now() - interval '3 hours' where user_id = pg_temp.id('a1');
insert into public.checkins (user_id, rink_id, at) values (pg_temp.id('a1'), 'everett', now());
select pg_temp.must(not exists (select 1 from public.checkin_shares where user_id = pg_temp.id('a1')), 'still shown at the first rink after checking in at another');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must(public.share_checkin('kent', 'both') ->> 'why' = 'checkin', 'shared the rink she left');
select pg_temp.must((public.share_checkin('everett', 'both') ->> 'ok')::boolean, 'the new rink refused');
select public.end_checkin_share();
select pg_temp.act_as(pg_temp.id('c1'));
select pg_temp.must(pg_temp.seen() = '', 'still shown after End');
select pg_temp.act_as(pg_temp.id('a1'));
select public.share_checkin('everett', 'both');
reset role;
update public.kill_switches set enabled = false where name = 'checkin_shares';
select pg_temp.must(not exists (select 1 from public.checkin_shares), 'the switch did not end them');
select pg_temp.act_as(pg_temp.id('a1'));
select pg_temp.must(public.share_checkin('everett', 'both') ->> 'why' = 'off' and public.who_checked_in() = '{"on": false}'::jsonb, 'works while switched off');
reset role;
update public.kill_switches set enabled = true where name = 'checkin_shares';
delete from auth.users where id = pg_temp.id('a1');
select pg_temp.must(not exists (select 1 from public.week_picks where user_id = pg_temp.id('a1')) and not exists (select 1 from public.crowd_limits where user_id = pg_temp.id('a1')), 'something outlived the account');
