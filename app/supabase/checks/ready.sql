-- Is a Supabase project ready for the live site's accounts (phase 3)? Paste this into the project's SQL Editor after
-- the migrations. Every row should say true. It only reads: the one thing it makes is a helper that lasts as long as
-- the editor's connection. CI runs it after the migrations too, where only the "Scheduled:" rows are false (CI's plain
-- Postgres has no scheduler).

-- Runs a count and gives null instead of an error when something it counts isn't there yet, so one missing piece shows
-- as false on its own row instead of stopping the whole check.
create or replace function pg_temp.n(q text) returns bigint language plpgsql as $$
declare r bigint;
begin
  execute q into r;
  return r;
exception when others then
  return null;
end;
$$;

select what, coalesce(ok, false) as ok from (values
  (1, 'The 12 rinks, each with its location',
    pg_temp.n('select count(*) from public.rinks where lat is not null and lng is not null') = 12),
  (2, 'Accounts: profiles, invites and the owner list',
    to_regclass('public.profiles') is not null and to_regclass('public.invites') is not null and to_regclass('public.staff') is not null),
  -- False in the testing project, where sign-ups are switched on for test accounts. Must be true in the real one.
  (3, 'Sign-ups closed: a code, an invite or the robot check is needed',
    pg_temp.n('select count(*) from public.kill_switches where name = ''signups'' and not enabled') = 1),
  (4, 'Every account table needs two-step sign-in',
    pg_temp.n($q$
      select count(*) from pg_catalog.pg_policies p
      where p.schemaname = 'public' and p.permissive = 'PERMISSIVE'
        and (p.tablename = 'profiles' or exists (select 1 from information_schema.columns c
              where c.table_schema = 'public' and c.table_name = p.tablename and c.column_name = 'user_id'))
        and not exists (select 1 from pg_catalog.pg_policies r
              where r.schemaname = 'public' and r.tablename = p.tablename and r.permissive = 'RESTRICTIVE')
    $q$) = 0
    and pg_temp.n('select count(*) from pg_catalog.pg_policies where schemaname = ''public'' and permissive = ''RESTRICTIVE''') >= 10),
  (5, 'Every table has its rules switched on',
    pg_temp.n('select count(*) from public.tables_without_rules()') = 0),
  (6, 'Check-in, passport, XP, reports, off-ice, badges, inbox and looks',
    to_regprocedure('public.check_in(text)') is not null
    and to_regprocedure('public.my_progress(text)') is not null
    and to_regprocedure('public.report_session(text,text,text)') is not null
    and to_regprocedure('public.log_off_ice(date,text,integer)') is not null
    and to_regprocedure('public.my_badges()') is not null
    and to_regprocedure('public.my_inbox()') is not null
    and to_regprocedure('public.set_look(text,text)') is not null),
  (7, 'The level road: something at every level to 50 (0080)',
    pg_temp.n('select count(*) from public.level_rewards') = 71),
  (8, 'Visitors may read report counts, never anyone''s progress',
    pg_temp.n($q$select count(*) where has_function_privilege('anon', 'public.rink_reports()', 'execute')
      and not has_function_privilege('anon', 'public.my_progress(text)', 'execute')$q$) = 1),
  (9, 'Scheduled: old check-ins cleared every 10 minutes',
    pg_temp.n('select count(*) from cron.job where jobname = ''forget-old-checkins'' and active') = 1),
  (10, 'Accounts from 13: the age asked at sign-up, under 13 refused',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger where tgname = 'on_new_account_age' and tgenabled <> 'D'$q$) = 1
    and pg_temp.n('select count(*) from public.profiles where age_band not in (''13-17'', ''18+'')') = 0),
  -- Until 0063 a nightly job did this, from the month each skater turns 18.
  (11, 'No birth month is kept, nor the month anyone turns 18, and the nightly job that used it is gone (0063)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_attribute a where a.attrelid in (to_regclass('public.profiles'), to_regclass('public.signup_ages')) and a.attname = 'adult_from' and not a.attisdropped$q$) = 0
    and to_regprocedure('public.grow_up()') is null and coalesce(pg_temp.n('select count(*) from cron.job where jobname = ''grow-up'''), 0) = 0),
  (12, 'Block and report: blocks, reports and the owner''s review, out of skaters'' direct reach',
    to_regprocedure('public.report_account(text,text,text,boolean)') is not null
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.account_reports', 'select')
      and not has_function_privilege('authenticated', 'public.is_blocked_between(uuid,uuid)', 'execute')
      and not has_function_privilege('anon', 'public.review_reports()', 'execute')$q$) = 1),
  (13, 'Scheduled: paused accounts deleted after 30 days',
    pg_temp.n('select count(*) from cron.job where jobname = ''forget-closed'' and active') = 1),
  (14, 'Friends: requests and codes only through the server, blocks end friendships',
    to_regprocedure('public.use_friend_code(text)') is not null
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.friend_codes', 'select')
      and not has_table_privilege('authenticated', 'public.friends', 'select')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger where tgname = 'on_block'$q$) = 1),
  (15, 'Profiles: friends only, our own pictures, 8 charms earned by level or badge',
    pg_temp.n('select count(*) from public.charms') = 8 and to_regprocedure('public.friend_profile(text)') is not null),
  (16, 'Clubs and coaches: only through the server, coaching ends on a block',
    to_regprocedure('public.coach_view(text)') is not null
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.coach_shares', 'select')
      and not has_table_privilege('authenticated', 'public.club_members', 'select')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger where tgname = 'on_block_coaching'$q$) = 1),
  (17, 'Outfits: only colours from our sets, saved only through the server',
    to_regprocedure('public.set_outfit(jsonb)') is not null
    and pg_temp.n($q$select count(*) where not public.outfit_ok('{"toque":"#000000"}')
      and not has_column_privilege('authenticated', 'public.profiles', 'outfit', 'update')$q$) = 1),
  (18, 'When the ice moves: schedule changes only through the server, switched on',
    to_regprocedure('public.confirm_change(bigint)') is not null
    and pg_temp.n($q$select count(*) from public.kill_switches where name = 'shared_updates' and enabled$q$) = 1
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.shared_sessions', 'select')
      and not has_table_privilege('authenticated', 'public.shared_picks', 'select')
      and not has_function_privilege('authenticated', 'public.apply_change(bigint,uuid,text)', 'execute')
      and has_function_privilege('anon', 'public.shared_week(date,date)', 'execute')$q$) = 1),
  (19, 'When the ice moves: the security review''s fixes are in',
    to_regprocedure('public.revert_change(bigint,text,uuid)') is not null
    and to_regprocedure('public.forget_old_picks()') is not null
    and pg_temp.n($q$select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'session_changes' and column_name = 'ended_by'$q$) = 1
    and pg_temp.n($q$select count(*) where not has_function_privilege('authenticated', 'public.forget_old_picks()', 'execute')
      and not has_function_privilege('authenticated', 'public.revert_change(bigint,text,uuid)', 'execute')$q$) = 1),
  (20, 'Scheduled: picks of past sessions forgotten, once a day',
    pg_temp.n('select count(*) from cron.job where jobname = ''forget-old-picks'' and active') = 1),
  (21, 'When the ice moves: a stamp counts after a second day and a week',
    to_regprocedure('public.stamp_counts(uuid,text)') is not null
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger where tgname = 'stamps_second_day' and not tgisinternal$q$) = 1
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.stamp_second_days', 'select')
      and not has_function_privilege('authenticated', 'public.stamp_counts(uuid,text)', 'execute')$q$) = 1),
  (22, 'When the ice moves: only 18 and over are counted',
    pg_temp.n($q$select count(*) from pg_catalog.pg_constraint where conname = 'profiles_count_me_adults'$q$) = 1
    and pg_temp.n($q$select count(*) from public.profiles where count_me and age_band <> '18+'$q$) = 0),
  (23, 'Lock-screen alerts: phones closed, only the server sends, switched on',
    to_regprocedure('public.push_due()') is not null
    and pg_temp.n($q$select count(*) from public.kill_switches where name = 'push' and enabled$q$) = 1
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.push_phones', 'select')
      and not has_function_privilege('authenticated', 'public.push_due()', 'execute')
      and not has_function_privilege('anon', 'public.save_phone(text,text,text)', 'execute')$q$) = 1),
  (24, 'The bug hunt''s fixes (0021) are in',
    to_regprocedure('public.homework_met(uuid,text)') is not null
    and to_regprocedure('public.my_reports()') is not null
    and pg_temp.n($q$select count(*) where public.is_jump_skill('free-skate-1.toe-loop') and not public.is_jump_skill('pre-free-skate.fi-open-mohawk')$q$) = 1
    and pg_temp.n($q$select count(*) where not has_function_privilege('authenticated', 'public.homework_met(uuid,text)', 'execute')$q$) = 1),
  (25, 'The second look''s fixes (0022) are in',
    to_regprocedure('public.is_skill(text)') is not null
    and to_regprocedure('public.claim_job(text,interval)') is not null
    and to_regclass('public.friend_asks') is not null and to_regclass('public.late_jumps') is not null
    and pg_temp.n($q$select count(*) where public.is_skill('free-skate-1.toe-loop') and not public.is_skill('land a double axel')
      and not public.outfit_ok('{}')
      and not has_function_privilege('authenticated', 'public.is_skill(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.claim_job(text,interval)', 'execute')
      and not has_table_privilege('authenticated', 'public.friend_asks', 'select')$q$) = 1),
  (26, 'The rinks'' yes, Sprinker and collegiate ice (0023 to 0025) are in',
    pg_temp.n($q$select count(*) from public.schedule_sources
      where id in ('kent-public', 'kent-freestyle', 'bremerton-all', 'sprinker-ice') and terms_checked is not null$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint
      where conname = 'sessions_kind_check' and pg_get_constraintdef(oid) like '%collegiate%'$q$) = 1),
  (27, 'The calendar job may read and write its own tables (0026)',
    pg_temp.n($q$select count(*) where has_table_privilege('service_role', 'public.kill_switches', 'select')
      and has_table_privilege('service_role', 'public.job_runs', 'insert') and has_table_privilege('service_role', 'public.job_runs', 'update')
      and has_table_privilege('service_role', 'public.source_checks', 'insert') and has_table_privilege('service_role', 'public.source_checks', 'update') and has_table_privilege('service_role', 'public.source_checks', 'delete')
      and has_table_privilege('service_role', 'public.sessions', 'insert') and has_table_privilege('service_role', 'public.sessions', 'delete')
      and has_column_privilege('service_role', 'public.schedule_sources', 'approved', 'update')
      and not has_table_privilege('anon', 'public.kill_switches', 'select')$q$) = 1),
  (28, 'Sprinker reads its Ice Lights calendar too (0027)',
    pg_temp.n($q$select count(*) from public.schedule_sources where id = 'sprinker-lights' and approved and terms_checked is not null and url like '%catID=173%'$q$) = 1),
  (29, 'A skater''s programs, picks, Choose my ice, drills and settings are kept in the account (0028)',
    to_regclass('public.programs') is not null and to_regclass('public.ice_picks') is not null and to_regclass('public.my_ice_choices') is not null
    and to_regclass('public.skill_drills') is not null and to_regclass('public.phone_settings') is not null
    and pg_temp.n($q$select count(*) where not public.program_path_ok('[[1,2]]') and public.program_path_ok('[[1,2],[3,4]]')
      and has_table_privilege('authenticated', 'public.programs', 'select') and has_table_privilege('authenticated', 'public.programs', 'insert')
      and has_table_privilege('authenticated', 'public.programs', 'update') and has_table_privilege('authenticated', 'public.programs', 'delete')
      and not has_table_privilege('anon', 'public.programs', 'select')
      and not has_table_privilege('anon', 'public.ice_picks', 'select')$q$) = 1),
  (30, 'A skater''s skates (pairs, boots, sharpenings) are kept in the account, and sessions keep their pair (0029)',
    to_regclass('public.skates') is not null
    and pg_temp.n($q$select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'practice_sessions' and column_name in ('skates_id', 'timed')$q$) = 2
    and pg_temp.n($q$select count(*) where not public.skates_pairs_ok('[{}]') and public.skates_pairs_ok('[]')
      and has_table_privilege('authenticated', 'public.skates', 'select') and has_table_privilege('authenticated', 'public.skates', 'insert')
      and has_table_privilege('authenticated', 'public.skates', 'update') and has_table_privilege('authenticated', 'public.skates', 'delete')
      and not has_table_privilege('anon', 'public.skates', 'select')$q$) = 1),
  (31, 'Full blades ring the account''s own phones, worked out by the database, and nobody reads the alerts (0030)',
    to_regclass('public.sharpen_alerts') is not null
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.sharpen_alerts', 'select')
      and not has_function_privilege('authenticated', 'public.push_due_sharpen()', 'execute')
      and has_function_privilege('service_role', 'public.push_due_sharpen()', 'execute')
      and exists (select 1 from pg_catalog.pg_trigger where tgname = 'sharpen_after_session')$q$) = 1),
  (32, 'Shop suggestions go live only when someone else confirms them, nobody reads who, and they have an off switch (0031)',
    to_regclass('public.shop_suggestions') is not null and to_regclass('public.shop_reports') is not null
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.shop_suggestions', 'select')
      and not has_table_privilege('anon', 'public.shop_suggestions', 'select')
      and has_function_privilege('anon', 'public.shops_live()', 'execute')
      and not has_function_privilege('anon', 'public.suggest_shop(text, text, boolean, text[], text)', 'execute')
      and to_regprocedure('public.report_shop(text)') is not null
      and not has_table_privilege('authenticated', 'public.listed_shops', 'select')
      and exists (select 1 from public.listed_shops)
      and exists (select 1 from public.kill_switches k where k.name = 'shop_suggestions')$q$) = 1),
  (33, 'A program keeps its music room (settings, sections, run-throughs by day) but never the music itself (0032)',
    pg_temp.n($q$select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'programs' and column_name in ('music', 'runs') and is_nullable = 'NO'$q$) = 2
    and pg_temp.n($q$select count(*) where public.program_music_ok('{}') and not public.program_music_ok('{"bytes":"AAAA"}')
      and public.program_runs_ok('[]') and not public.program_runs_ok('[["2026-12-11T06:00",1,0,0]]')$q$) = 1),
  (34, 'A journal for each program: pages the skater alone reads, only on their own programs, gone with the program (0033)',
    to_regclass('public.journal_pages') is not null
    and pg_temp.n($q$select count(*) from pg_catalog.pg_class where oid = 'public.journal_pages'::regclass and relrowsecurity$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint
      where conrelid = 'public.journal_pages'::regclass and contype = 'f' and confrelid = 'public.programs'::regclass and confdeltype = 'c'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'journal_pages'
      and (policyname, permissive) in (('own journal', 'PERMISSIVE'), ('ready: journal', 'RESTRICTIVE'))$q$) = 2
    and pg_temp.n($q$select count(*) where public.journal_marks_ok('{"e-1":"good"}') and not public.journal_marks_ok('{"e-1":"great"}')
      and has_table_privilege('authenticated', 'public.journal_pages', 'select') and has_table_privilege('authenticated', 'public.journal_pages', 'insert')
      and has_table_privilege('authenticated', 'public.journal_pages', 'update') and has_table_privilege('authenticated', 'public.journal_pages', 'delete')
      and not has_table_privilege('anon', 'public.journal_pages', 'select, insert, update, delete')$q$) = 1),
  (35, '"Download everything" includes your sharpening alerts and the shops you suggested, confirmed or reported (0034)',
    coalesce(has_function_privilege('authenticated', to_regprocedure('public.my_skate_extras()'), 'execute')
      and not has_function_privilege('anon', to_regprocedure('public.my_skate_extras()'), 'execute'), false)),
  (36, 'The account keeps the four newer themes: Pixel, Rink lines, Candy and Neon (0035)',
    exists (select 1 from pg_constraint where conrelid = 'public.phone_settings'::regclass and conname = 'phone_settings_look_check'
      and pg_get_constraintdef(oid) like '%''pixel''%' and pg_get_constraintdef(oid) like '%''rinklines''%'
      and pg_get_constraintdef(oid) like '%''candy''%' and pg_get_constraintdef(oid) like '%''neon''%')),
  -- "Everyone" has its own switch, which must be off ("Friends only for now", the owner, 2026-12-12).
  -- The switch must exist; it is on in the testing project only (the owner turns it on by hand), off in the real one
  -- until the map's separate review is done and the owner says so.
  (37, 'The rink map: sharing, "I am here" and its daily limits closed to the API, functions only, with an off switch (0036)',
    to_regclass('public.rink_shares') is not null and to_regclass('public.rink_share_asks') is not null and to_regclass('public.rink_presence') is not null
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.rink_presence', 'select')
      and not has_table_privilege('authenticated', 'public.rink_shares', 'select')
      and not has_table_privilege('authenticated', 'public.rink_share_asks', 'select')
      and not has_table_privilege('anon', 'public.rink_presence', 'select')
      and has_function_privilege('authenticated', 'public.rink_map()', 'execute')
      and not has_function_privilege('anon', 'public.rink_map()', 'execute')
      and not has_function_privilege('anon', 'public.who_is_here(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.map_visible(uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.my_rink_sharing()', 'execute')
      and exists (select 1 from pg_catalog.pg_trigger where tgname = 'on_friends_gone')
      and not has_table_privilege('authenticated', 'public.rink_map_limits', 'select')
      and not has_function_privilege('authenticated', 'public.map_limits(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.map_look_ok(uuid)', 'execute')
      and not has_table_privilege('anon', 'public.rink_map_limits', 'select')
      and has_function_privilege('authenticated', 'public.start_presence(text, text, text, integer, double precision, double precision, double precision)', 'execute')
      and exists (select 1 from pg_catalog.pg_trigger where tgname = 'on_rink_map_switch')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.rink_shares'::regclass and confrelid = 'public.friends'::regclass)
      and exists (select 1 from public.kill_switches k where k.name = 'rink_map')
      and exists (select 1 from public.kill_switches k where k.name = 'rink_map_everyone' and not k.enabled)$q$) = 1),
  (38, 'Scheduled: ended "I am here" cleared every 5 minutes',
    pg_temp.n('select count(*) from cron.job where jobname = ''forget-old-presence'' and active') = 1),
  (39, 'The skate bench: boot work and notes on fit kept with your skates, checked by the database (0037)',
    pg_temp.n($q$select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'skates' and column_name in ('boot_work', 'fit_notes')$q$) = 2
    and pg_temp.n($q$select count(*) where public.skates_work_ok('[]') and not public.skates_work_ok('[{}]')
      and public.skates_notes_ok('[]') and not public.skates_notes_ok('[{}]')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.skates'::regclass and conname = 'skates_bench_size')
      and has_table_privilege('authenticated', 'public.skates', 'select') and has_table_privilege('authenticated', 'public.skates', 'insert')
      and has_table_privilege('authenticated', 'public.skates', 'update') and has_table_privilege('authenticated', 'public.skates', 'delete')
      and not has_table_privilege('anon', 'public.skates', 'select')$q$) = 1),
  (40, 'Aches and rest: sore spots and planned rest days kept in the account, own rows only, checked by the database (0038)',
    to_regclass('public.aches') is not null
    and pg_temp.n($q$select count(*) where public.aches_list_ok('[]') and not public.aches_list_ok('[{}]')
      and public.aches_rest_ok('[]') and not public.aches_rest_ok('["2026-12-13", "2026-12-13"]')
      and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.aches'::regclass)
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.aches'::regclass and conname = 'aches_size')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.aches'::regclass and contype = 'f' and confdeltype = 'c')
      and has_table_privilege('authenticated', 'public.aches', 'select') and has_table_privilege('authenticated', 'public.aches', 'insert')
      and has_table_privilege('authenticated', 'public.aches', 'update') and has_table_privilege('authenticated', 'public.aches', 'delete')
      and not has_table_privilege('anon', 'public.aches', 'select')$q$) = 1),
  (41, 'Session history: start and end times on your own sessions, a sore spot''s and a journal page''s session (0039)',
    pg_temp.n($q$select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'practice_sessions' and column_name in ('started_at', 'ended_at')$q$) = 2
    and pg_temp.n($q$select count(*) where public.aches_list_ok('[{"date": "2026-12-12", "spot": "knee", "side": "left", "session": "a-1"}]')
      and not public.aches_list_ok('[{"date": "2026-12-12", "spot": "knee", "side": "left", "session": "<b>"}]')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.practice_sessions'::regclass and conname = 'practice_sessions_times')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.journal_pages'::regclass and conname = 'journal_pages_session' and contype = 'f')
      and exists (select 1 from pg_catalog.pg_trigger where tgname = 'journal_own_session')
      and not has_function_privilege('authenticated', 'public.journal_own_session()', 'execute')$q$) = 1),
  (42, 'Punch cards and warm-ups: passes, punch cards and routines kept in the account, own rows only, checked by the database (0040)',
    to_regclass('public.punch_cards') is not null and to_regclass('public.warmups') is not null
    and pg_temp.n($q$select count(*) where public.punch_cards_ok('[]') and not public.punch_cards_ok('[{}]')
      and public.warmup_routines_ok('[]') and not public.warmup_routines_ok('[{}]')
      and public.warmup_done_ok('[]') and not public.warmup_done_ok('[{}]')
      and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.punch_cards'::regclass)
      and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.warmups'::regclass)
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.punch_cards'::regclass and conname = 'punch_cards_size')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.warmups'::regclass and conname = 'warmups_size')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.punch_cards'::regclass and contype = 'f' and confdeltype = 'c')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.warmups'::regclass and contype = 'f' and confdeltype = 'c')
      and has_table_privilege('authenticated', 'public.punch_cards', 'select') and has_table_privilege('authenticated', 'public.punch_cards', 'insert')
      and has_table_privilege('authenticated', 'public.punch_cards', 'update') and has_table_privilege('authenticated', 'public.punch_cards', 'delete')
      and has_table_privilege('authenticated', 'public.warmups', 'select') and has_table_privilege('authenticated', 'public.warmups', 'insert')
      and has_table_privilege('authenticated', 'public.warmups', 'update') and has_table_privilege('authenticated', 'public.warmups', 'delete')
      and not has_table_privilege('anon', 'public.punch_cards', 'select')
      and not has_table_privilege('anon', 'public.warmups', 'select')$q$) = 1),
  (43, 'The season sheet: the month your season starts, kept with your settings, and your own XP for a season (0041)',
    pg_temp.n($q$select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'phone_settings' and column_name = 'season_month'$q$) = 1
    and pg_temp.n($q$select count(*) where exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.phone_settings'::regclass and conname = 'phone_settings_season_month')
      and to_regprocedure('public.my_season(date, date)') is not null
      and has_function_privilege('authenticated', 'public.my_season(date, date)', 'execute')
      and not has_function_privilege('anon', 'public.my_season(date, date)', 'execute')$q$) = 1),
  -- True whether the switch is on or off: it only has to exist. The owner turns it on when ready.
  (44, 'The Kraken schedule: the page_reader switch and the rink''s four sources, read only by the job (0042)',
    pg_temp.n('select count(*) from public.kill_switches where name = ''page_reader''') = 1
    and pg_temp.n($q$select count(*) from public.schedule_sources where rink_id = 'kraken' and via in ('page', 'browser')
      and approved and terms_checked is not null and url ~ '^https://www\.krakencommunityiceplex\.com/'$q$) = 4
    and pg_temp.n($q$select count(*) where not has_table_privilege('anon', 'public.kill_switches', 'select, insert, update, delete')
      and not has_table_privilege('authenticated', 'public.kill_switches', 'select, insert, update, delete')
      and not has_column_privilege('anon', 'public.schedule_sources', 'url', 'select')
      and not has_column_privilege('authenticated', 'public.schedule_sources', 'url', 'select')
      and not has_table_privilege('service_role', 'public.kill_switches', 'update')
      and to_regclass('public.source_checks') is not null
      and has_column_privilege('service_role', 'public.source_checks', 'covered_to', 'update')$q$) = 1),
  -- True whether the switch is on or off: it only has to exist.
  (45, 'The gate: old logs cleared and spike alerts to the owner, run only by the job (0043)',
    pg_temp.n('select count(*) from public.kill_switches where name = ''spike_alerts''') = 1
    and pg_temp.n($q$select count(*) where to_regprocedure('public.tidy_logs()') is not null
      and to_regprocedure('public.spike_counts(timestamptz)') is not null
      and to_regprocedure('public.owner_phones()') is not null
      and has_function_privilege('service_role', 'public.tidy_logs()', 'execute')
      and has_function_privilege('service_role', 'public.spike_counts(timestamptz)', 'execute')
      and has_function_privilege('service_role', 'public.owner_phones()', 'execute')
      and not has_function_privilege('anon', 'public.tidy_logs()', 'execute')
      and not has_function_privilege('authenticated', 'public.tidy_logs()', 'execute')
      and not has_function_privilege('anon', 'public.spike_counts(timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.spike_counts(timestamptz)', 'execute')
      and not has_function_privilege('anon', 'public.owner_phones()', 'execute')
      and not has_function_privilege('authenticated', 'public.owner_phones()', 'execute')$q$) = 1
    -- Each runs with the owner's rights and an empty search_path.
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p
      where p.oid in ('public.tidy_logs()'::regprocedure, 'public.spike_counts(timestamptz)'::regprocedure, 'public.owner_phones()'::regprocedure)
        and p.prosecdef and p.proconfig @> array['search_path=""']$q$) = 3),
  -- Storage's own rules: the bucket is private with its limits, and no policy anywhere names it, so nobody reads or writes
  -- a clip except through our server's short links.
  (46, 'Send a jump to your coach: the private coach-clips bucket with no policy, and the clip functions (0044)',
    pg_temp.n($q$select count(*) from storage.buckets b where b.id = 'coach-clips' and b.public = false and b.file_size_limit = 52428800
      and b.allowed_mime_types = array['video/mp4', 'video/quicktime']$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_policies p where p.schemaname = 'storage'
      and (coalesce(p.qual, '') ~ 'coach-clips' or coalesce(p.with_check, '') ~ 'coach-clips'
        or (coalesce(p.qual, '') !~ 'bucket_id' and coalesce(p.with_check, '') !~ 'bucket_id'))$q$) = 0
    and pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.coach_clips', 'select, insert, update, delete')
      and not has_table_privilege('authenticated', 'public.coach_clip_replies', 'select, insert, update, delete')
      and not has_table_privilege('authenticated', 'public.coach_clip_trash', 'select, insert, update, delete')
      and has_function_privilege('authenticated', 'public.clip_start(text, text, integer, numeric, numeric, jsonb, jsonb)', 'execute')
      and not has_function_privilege('anon', 'public.clip_start(text, text, integer, numeric, numeric, jsonb, jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'public.clip_ready(uuid, integer, numeric, numeric)', 'execute')
      and has_function_privilege('service_role', 'public.clip_ready(uuid, integer, numeric, numeric)', 'execute')
      and has_function_privilege('service_role', 'public.clip_trash_due()', 'execute')
      and not has_function_privilege('authenticated', 'public.clip_trash_due()', 'execute')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger where tgname in ('on_clip_gone', 'on_link_gone', 'on_block_clip_notes') and not tgisinternal$q$) = 3),
  (47, 'The first-day setup: whether it was shown, Not now, and the level last picked, own row only (0045)',
    to_regclass('public.first_day') is not null
    and pg_temp.n($q$select count(*) where (select relrowsecurity from pg_catalog.pg_class where oid = 'public.first_day'::regclass)
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.first_day'::regclass and conname = 'first_day_level')
      and exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.first_day'::regclass and contype = 'f' and confdeltype = 'c')
      and exists (select 1 from pg_catalog.pg_policy where polrelid = 'public.first_day'::regclass and polname = 'ready: first day' and not polpermissive)
      and exists (select 1 from pg_catalog.pg_policy where polrelid = 'public.first_day'::regclass and polname = 'own first day' and polpermissive)
      and has_table_privilege('authenticated', 'public.first_day', 'select') and has_table_privilege('authenticated', 'public.first_day', 'insert')
      and has_table_privilege('authenticated', 'public.first_day', 'update') and has_table_privilege('authenticated', 'public.first_day', 'delete')
      and not has_table_privilege('anon', 'public.first_day', 'select, insert, update, delete')$q$) = 1),
  -- The word check reads past marks between letters but keeps "Axels/Lutz"; the row limits are checked once a statement.
  (48, 'The sweep fixes: the word check, the new limits and the three helpers kept to the server (0046)',
    pg_temp.n($q$select count(*) where public.has_blocked_word('s.l-u.t') and public.has_blocked_word('s l u t')
      and not public.has_blocked_word('Axels/Lutz') and not public.has_blocked_word('is lutz')
      and exists (select 1 from pg_catalog.pg_constraint where conname = 'safety_tries_kind_check'
        and pg_catalog.pg_get_constraintdef(oid) ~ '''name''' and pg_catalog.pg_get_constraintdef(oid) ~ '''look''')
      and (select provolatile from pg_catalog.pg_proc where oid = 'public.friend_profile(text)'::regprocedure) = 'v'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t
      where t.tgname in ('sessions_limit', 'entries_limit', 'jumps_limit') and not t.tgisinternal
        and t.tgfoid = 'public.under_the_limit_all()'::regprocedure and t.tgtype & 1 = 0 and t.tgnewtable = 'new_rows'$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p
      where p.oid in ('public.has_blocked_word(text)'::regprocedure, 'public.back_is_taken(bigint)'::regprocedure, 'public.under_the_limit_all()'::regprocedure)
        and p.prosecdef and p.proconfig @> array['search_path=""']
        and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')$q$) = 3),
  -- A waiting schedule suggestion is turned down by two skaters with the stamp, or one coach or club admin (the owner).
  (49, 'Turning down a waiting schedule suggestion takes two skaters, or one coach or club admin (0047)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p
      where p.oid = 'public.report_change(bigint)'::regprocedure and p.prosecdef and p.proconfig @> array['search_path=""']
        and p.prosrc ~ 'is_trusted\(me\) or n >= 2' and has_function_privilege('authenticated', p.oid, 'execute')
        and not has_function_privilege('anon', p.oid, 'execute')$q$) = 1),
  -- Start fresh: a fresh code first, own rows only, and an old copy from another phone refused.
  (50, 'Start fresh: deletes what a skater logged, keeps the account, and refuses an older copy (0048)',
    to_regclass('public.fresh_starts') is not null
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p
      where p.oid = 'public.start_fresh()'::regprocedure and p.prosecdef and p.proconfig @> array['search_path=""']
        and p.prosrc ~ 'code_given_recently\(300\)' and has_function_privilege('authenticated', p.oid, 'execute')
        and not has_function_privilege('anon', p.oid, 'execute')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname like '%\_after\_fresh' and not t.tgisinternal$q$) = 14
    and pg_temp.n($q$select count(*) where (select relrowsecurity from pg_catalog.pg_class where oid = 'public.fresh_starts'::regclass)
      and has_table_privilege('authenticated', 'public.fresh_starts', 'select')
      and not has_table_privilege('authenticated', 'public.fresh_starts', 'insert, update, delete')
      and not has_table_privilege('anon', 'public.fresh_starts', 'select, insert, update, delete')$q$) = 1),
  -- The second sweep: a paused coach's clip notes hidden, a live clip's note never pushed out, a 0-second clip refused.
  (51, 'The second sweep''s fixes to sending a jump to your coach (0049)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.prosecdef and p.proconfig @> array['search_path=""'] and not has_function_privilege('anon', p.oid, 'execute')
        and ((p.proname = 'my_clips' and p.prosrc ~ 'cp\.closed_at is null' and has_function_privilege('authenticated', p.oid, 'execute'))
          or (p.proname = 'clip_note' and p.prosrc ~ 'n\.clip_id is null and n\.id not in' and has_function_privilege('authenticated', p.oid, 'execute'))
          or (p.proname = 'clip_start' and p.prosrc ~ 'round\(p_seconds, 2\) <= 0' and has_function_privilege('authenticated', p.oid, 'execute'))
          or (p.proname = 'clip_ready' and p.prosrc ~ 'round\(p_seconds, 2\) <= 0' and not has_function_privilege('authenticated', p.oid, 'execute')))$q$) = 4),
  -- The owner's last notes (0050).
  (52, 'Picks for next week: the skater''s own, checked, deleted with the account (0050)',
    to_regclass('public.week_picks') is not null
    and pg_temp.n($q$select count(*) where public.week_picks_ok('[{"week": "2026-12-21", "skills": ["a.b"]}]') and not public.week_picks_ok('[{"week": "2026-12-22", "skills": ["a.b"]}]')
      and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.week_picks'::regclass)
      and exists (select 1 from pg_catalog.pg_policy where polrelid = 'public.week_picks'::regclass and polname = 'ready: week picks' and not polpermissive)
      and not has_table_privilege('anon', 'public.week_picks', 'select, insert, update, delete')$q$) = 1),
  (53, 'How many are on the ice: only numbers can be read, and only a checked-in skater can answer (0050)',
    pg_temp.n($q$select count(*) from unnest(array['crowd_now', 'crowd_days', 'crowd_limits']) t
      where (select relrowsecurity from pg_catalog.pg_class where oid = ('public.' || t)::regclass)
        and not has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete')
        and not has_table_privilege('authenticated', 'public.' || t, 'select, insert, update, delete')$q$) = 3
    and pg_temp.n($q$select count(*) where has_function_privilege('anon', 'public.crowd_live()', 'execute') and has_function_privilege('anon', 'public.crowd_history()', 'execute')
      and not has_function_privilege('anon', 'public.report_crowd(text, integer)', 'execute')$q$) = 1),
  (54, 'Friends and clubmates see who is checked in: only through the server, chosen each time, and it ends (0050)',
    pg_temp.n($q$select count(*) where not has_table_privilege('authenticated', 'public.checkin_shares', 'select, insert, update, delete')
      and not has_table_privilege('anon', 'public.checkin_shares', 'select, insert, update, delete')
      and not has_function_privilege('anon', 'public.who_checked_in()', 'execute')
      and not has_function_privilege('authenticated', 'public.clubmates_since(uuid, uuid, timestamptz)', 'execute')
      and exists (select 1 from pg_catalog.pg_trigger where tgname = 'on_checkin_moves_share' and not tgisinternal)$q$) = 1),
  (55, 'Scheduled: old crowd answers and old check-ins shared are cleared every 5 minutes (0050)',
    pg_temp.n($q$select count(*) from cron.job where jobname in ('forget-old-crowd', 'forget-old-checkin-shares') and active$q$) = 2),
  -- Naming your skater (0051).
  (56, 'Skater names: letters only, checked, set only through the server, and taken down only by the owner (0051)',
    pg_temp.n($q$select count(*) where public.skater_name_ok('Zoë Blade') and not public.skater_name_ok('call 555') and not public.skater_name_ok('a.com')
      and not has_table_privilege('authenticated', 'public.profiles', 'insert, update, delete')
      and not has_function_privilege('anon', 'public.set_skater_name(text)', 'execute')
      and not has_function_privilege('anon', 'public.take_down_skater_name(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.skater_name_problem(text)', 'execute')
      and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.skater_names_past'::regclass)
      and not has_table_privilege('anon', 'public.skater_names_past', 'select, insert, update, delete')
      and not has_table_privilege('authenticated', 'public.skater_names_past', 'select, insert, update, delete')$q$) = 1),
  (57, 'Scheduled: past skater names are cleared after a day (0051)',
    pg_temp.n($q$select count(*) from cron.job where jobname = 'forget-old-skater-names' and active$q$) = 1),
  -- Friends online and visiting a pond (0052).
  (58, 'Last on and pond stickers: closed to skaters except through the server, and a friendship ending clears them (0052)',
    pg_temp.n($q$select count(*) from unnest(array['last_on', 'pond_stickers']) t
      where (select relrowsecurity from pg_catalog.pg_class where oid = ('public.' || t)::regclass)
        and not has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete')
        and not has_table_privilege('authenticated', 'public.' || t, 'select, insert, update, delete')$q$) = 2
    and pg_temp.n($q$select count(*) where exists (select 1 from pg_catalog.pg_trigger where tgname = 'on_friends_end' and not tgisinternal)
      and not has_function_privilege('authenticated', 'public.online_step(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.i_am_on()', 'execute')
      and not has_function_privilege('anon', 'public.friend_card(text)', 'execute')
      and not has_function_privilege('anon', 'public.visit_pond(text)', 'execute')$q$) = 1),
  (59, 'Scheduled: stickers older than 60 days cleared, once a day (0052)', pg_temp.n($q$select count(*) from cron.job where jobname = 'forget-old-stickers' and active$q$) = 1),
  -- The wardrobe (0053).
  (60, 'The wardrobe: ten sets, put on only through the server''s level check (0053)',
    pg_temp.n($q$select count(*) where has_function_privilege('authenticated', 'public.wear_set(text)', 'execute')
      and not has_function_privilege('anon', 'public.wear_set(text)', 'execute')
      and not has_column_privilege('authenticated', 'public.profiles', 'wearing', 'update')
      and public.set_level('signature') = 2 and public.set_level('archive') = 25$q$) = 1),
  -- Messages (0054).
  (61, 'Messages: tables closed to everyone, reading and writing only through the server''s checks (0054)',
    pg_temp.n($q$select count(*) where has_function_privilege('authenticated', 'public.read_chat(bigint, uuid, bigint)', 'execute')
      and not has_function_privilege('anon', 'public.read_chat(bigint, uuid, bigint)', 'execute')
      and not has_function_privilege('authenticated', 'public.can_read_chat(uuid, bigint)', 'execute')
      and not has_table_privilege('authenticated', 'public.messages', 'select')
      and not has_table_privilege('authenticated', 'public.message_reports', 'select')$q$) = 1),
  (62, 'Scheduled: ended chats deleted after 60 days, deleted words after 14 (0054)',
    pg_temp.n($q$select count(*) from cron.job where jobname = 'tidy-messages' and active$q$) = 1),
  (63, 'Clubs have one president each, and the owner''s switch for small clubs (0055)',
    pg_temp.n($q$select count(*) where to_regclass('public.club_members_one_president') is not null
      and has_function_privilege('authenticated', 'public.hand_over_club(bigint, text)', 'execute')
      and not has_function_privilege('anon', 'public.owner_clubs()', 'execute')
      and not has_function_privilege('authenticated', 'public.set_president(bigint, uuid)', 'execute')$q$) = 1),
  (64, 'Channels like Slack, titles, the club link and photos: tables closed, and # general in every club (0056)',
    pg_temp.n($q$select count(*) where has_function_privilege('authenticated', 'public.make_channel(bigint, text, boolean, text[])', 'execute')
      and not has_function_privilege('anon', 'public.see_club_link(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.runs_channel(uuid, bigint)', 'execute')
      and not has_table_privilege('authenticated', 'public.message_photos', 'select')
      and not has_table_privilege('authenticated', 'public.chat_people', 'select')
      and not exists (select 1 from public.clubs c where c.status = 'approved' and not exists (select 1 from public.chats g where g.club_id = c.id and g.main and g.name = 'general' and g.ended_at is null))$q$) = 1),
  (65, 'A club''s code opens sign-up, and a forgotten password without email (0057)',
    pg_temp.n($q$select count(*) where has_function_privilege('anon', 'public.use_password_code(text, text, text)', 'execute')
      and not has_function_privilege('anon', 'public.make_password_code(text, bigint)', 'execute')
      and not has_function_privilege('anon', 'public.club_code_opens(text, uuid)', 'execute')
      and not has_table_privilege('authenticated', 'public.password_codes', 'select')
      and has_table_privilege('auth.users', 'update') and has_table_privilege('auth.sessions', 'delete')
      and extensions.crypt('a', extensions.gen_salt('bf', 4)) like '$2a$04$%'$q$) = 1),
  (66, 'Anyone can start a club, and a new one waits to be checked (0058)',
    pg_temp.n($q$select count(*) where has_function_privilege('authenticated', 'public.start_club(text)', 'execute')
      and not has_function_privilege('anon', 'public.start_club(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.make_start_ticket(text)', 'execute')
      and has_function_privilege('service_role', 'public.make_start_ticket(text)', 'execute')
      and exists (select 1 from pg_trigger t where t.tgname = 'on_member_age' and t.tgenabled = 'O')
      and exists (select 1 from public.kill_switches k where k.name = 'club_starts')$q$) = 1),
  -- The third sweep (0059).
  (67, 'The third sweep: a full code still opens for whoever holds a place, goals, clip tries and Pacific days (0059)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where
      (p.oid = to_regprocedure('public.see_club_link(text)') and p.prosrc like '%club_code_accounts%')
      or (p.oid = to_regprocedure('public.set_weekly_goal(integer)') and p.prosrc like '%g.from_week > starts%')
      or (p.oid = to_regprocedure('public.push_due_sharpen()') and p.prosrc like '%order by f.user_id%')
      or (p.oid = to_regprocedure('public.clip_start(text, text, integer, numeric, numeric, jsonb, jsonb)') and p.prosrc like '%''clipstart'', 8)%')
      or (p.oid = to_regprocedure('public.on_clip_gone()') and p.prosrc like '%safety_tries%')
      or (p.oid = to_regprocedure('public.my_skate_extras()') and p.prosrc not like '%_at::date%')$q$) = 6),
  (68, 'The third sweep: changes to a rink''s schedule, and to a friendship, happen one at a time (0059)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace
      and ((p.proname in ('suggest_change', 'confirm_change', 'report_change', 'undo_change', 'suggest_shop', 'report_shop') and p.prosrc like '%public.hold_rink(%' and p.prosrc like '%limits:%')
        or (p.proname in ('pick_shared', 'give_homework') and p.prosrc like '%limits:%')
        or (p.proname in ('make_friends', 'ask_friend', 'answer_request', 'use_friend_code', 'on_block_pair') and p.prosrc like '%public.hold_pair(%'))$q$) = 13
    and pg_temp.n($q$select count(*) where exists (select 1 from pg_catalog.pg_trigger t where t.tgname = 'on_block_pair' and t.tgenabled = 'O')
      and not has_function_privilege('authenticated', 'public.hold_pair(uuid, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.hold_rink(text)', 'execute')$q$) = 1),
  (69, 'The third sweep: locked channels need the Checked mark, and channels open on the page by themselves (0059)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname in ('on_members_open_channels', 'on_club_opens_channels') and t.tgenabled = 'O'$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.channel_big_enough(bigint)') and p.prosrc like '%k.checked_at is not null%'$q$) = 1),
  (70, 'The third sweep: the indexes for messages, and the tidying (0059)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_indexes i where i.schemaname = 'public' and (i.indexname in ('messages_replies', 'chats_club', 'message_alerts_chat')
      or (i.indexname = 'messages_gone' and i.indexdef like '%photo%'))$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.tidy_logs()') and p.prosrc like '%crowd_limits%' and p.prosrc like '%job_run_details%'$q$) = 1),
  -- Club life (0060).
  (71, 'Club life: its tables are closed to everyone, and it can be switched off (0060)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relrowsecurity and c.relname in ('club_dates', 'club_fundraisers', 'fundraiser_places', 'message_cards', 'club_quarters', 'club_hours', 'club_orders', 'order_items', 'order_pictures', 'orders_sent', 'order_choices', 'club_reminders', 'club_feeds')
      and not has_table_privilege('authenticated', c.oid, 'select') and not has_table_privilege('anon', c.oid, 'select')$q$) = 13
    and pg_temp.n($q$select count(*) from public.kill_switches k where k.name = 'club_life'$q$) = 1),
  (72, 'Club life: nobody approves their own hours, and only the server claims reminders (0060)',
    pg_temp.n($q$select count(*) where exists (select 1 from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.decide_hours(bigint, jsonb)') and p.prosrc like '%who = me%')
      and exists (select 1 from pg_catalog.pg_constraint k where k.conrelid = to_regclass('public.club_hours') and pg_catalog.pg_get_constraintdef(k.oid) like '%decided_by IS DISTINCT FROM user_id%')
      and has_function_privilege('service_role', 'public.push_due_reminders()', 'execute') and not has_function_privilege('authenticated', 'public.push_due_reminders()', 'execute')$q$) = 1),
  (74, 'Club life: a phone''s calendar link is read by the server only (0060)',
    pg_temp.n($q$select count(*) where has_function_privilege('service_role', 'public.club_feed(text)', 'execute') and not has_function_privilege('authenticated', 'public.club_feed(text)', 'execute')
      and not has_function_privilege('anon', 'public.club_feed(text)', 'execute') and has_function_privilege('authenticated', 'public.calendar_link(bigint, boolean)', 'execute')$q$) = 1),
  (73, 'Club life: channel cards, the inbox, and leaving a club know about it (0060)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'message_seen' and p.prosrc like '%message_card(%') or (p.proname = 'inbox_items' and p.prosrc like '%club_reminders%')
      or (p.proname = 'set_president' and p.prosrc like '%purchaser = false%') or (p.proname = 'club_roster' and p.prosrc like '%m.on_team%'))$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname = 'on_member_gone_life' and t.tgenabled = 'O'$q$) = 1),
  -- Club rewards (0061).
  (75, 'Club rewards: who came and who paid are closed to everyone, and nobody ticks themself (0061)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relrowsecurity and c.relname in ('club_visits', 'order_payments')
      and not has_table_privilege('authenticated', c.oid, 'select') and not has_table_privilege('anon', c.oid, 'select')$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint k where k.conrelid = to_regclass('public.club_visits') and pg_catalog.pg_get_constraintdef(k.oid) like '%by_user IS DISTINCT FROM user_id%'$q$) = 1),
  (76, 'Club rewards: XP, trophies and the inbox know about club events (0061)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'xp_items' and p.prosrc like '%paid_visits(%') or (p.proname = 'badges_for' and p.prosrc like '%club-10%')
      or (p.proname = 'progress_state' and p.prosrc like '%''event''%') or (p.proname = 'inbox_items' and p.prosrc like '%club_visits%'))$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname in ('on_hours_came', 'on_member_gone_sets') and t.tgenabled = 'O'$q$) = 2),
  (77, 'Club rewards: an order clears 14 days after it closes, and only the owner opens the wardrobe to a club (0061)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'tidy_club_life' and p.prosrc like '%order_clears(%') or (p.proname = 'owner_club_sets' and p.prosrc like '%owner_check()%')
      or (p.proname = 'wear_set' and p.prosrc like '%sets_from(%'))$q$) = 3),
  -- The reminder timer (0062).
  (78, 'Reminder timer: tickets are closed to everyone, and only the server can spend one (0062)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid = to_regclass('public.push_tickets') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select') and not has_table_privilege('anon', c.oid, 'select')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('ring_reminders', 'take_push_ticket')
      and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
      and has_function_privilege('service_role', p.oid, 'execute') = (p.proname = 'take_push_ticket')$q$) = 2),
  (79, 'Scheduled: reminders checked every 5 minutes, and the tool that rings the site is on (0062)',
    pg_temp.n($q$select count(*) from cron.job where jobname = 'ring-reminders' and active and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net')$q$) = 1),
  -- What the sign-up page sends (0063). True only if no account holds any of it now, so run this again after new people join.
  (80, 'Sign-up: the age answer, any month and year of birth, and the invite code are in neither sign-in table, and can''t be written there (0063)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname = 'forget_sign_up_details' and t.tgenabled = 'O' and t.tgfoid = to_regproc('public.forget_sign_up_details')
      and ((t.tgrelid = to_regclass('auth.identities') and t.tgtype = 23) or (t.tgrelid = to_regclass('auth.users') and t.tgtype = 19))$q$) = 2
    and pg_temp.n($q$select (select count(*) from auth.identities where identity_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'])
      + (select count(*) from auth.users where raw_user_meta_data ?| array['birth_year', 'birth_month', 'age_band', 'invite'])$q$) = 0
    and pg_temp.n($q$select count(*) where not row_security_active('auth.identities') and not row_security_active('auth.users')$q$) = 1),
  -- Names inside a club, and counting visits (0064). 81 and 82 are free.
  (83, 'Club names: read through one function, by signed-in members only, and an answer of no keeps none (0064)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('club_names', 'set_club_name', 'use_club_link', 'clean_name', 'first_word')
      and not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute') = (p.proname not in ('clean_name', 'first_word'))$q$) = 5
    and pg_temp.n($q$select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name in ('club_members', 'club_asks') and c.column_name = 'name'$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint k where k.conrelid = to_regclass('public.club_asks') and k.contype = 'c' and pg_catalog.pg_get_constraintdef(k.oid) like '%no_at IS NULL%name IS NULL%'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'decide_asks' and p.prosrc like '%name = null%') or (p.proname = 'my_clubs' and p.prosrc like '%my_name%'))$q$) = 2),
  (84, 'Visits: only the server counts them, and nobody else can read them (0064)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('visit_counts', 'visit_pace') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 2
    and pg_temp.n($q$select count(*) where has_function_privilege('service_role', 'public.count_visit(text[], boolean)', 'execute') and not has_function_privilege('authenticated', 'public.count_visit(text[], boolean)', 'execute')
      and not has_function_privilege('anon', 'public.count_visit(text[], boolean)', 'execute') and exists (select 1 from public.kill_switches where name = 'visits')$q$) = 1),
  (85, 'The record book''s adult skills can be homework (0065)',
    pg_temp.n($q$select count(*) from unnest(array['adult-1.sit-stand', 'adult-1.rocking-horse', 'adult-1.dip', 'adult-2.two-foot-turns', 'adult-3.moving-two-foot-turns', 'adult-4.bkwd-half-swizzle-pumps', 'adult-5.fwd-swing-rolls', 'adult-6.power-pull']) as s(id) where public.is_skill(s.id)$q$) = 8
    and pg_temp.n($q$select count(*) where public.is_skill('pre-free-skate.fi-open-mohawk') and not public.is_skill('adult-1.double-axel')
      and not has_function_privilege('authenticated', 'public.is_skill(text)', 'execute') and not has_function_privilege('anon', 'public.is_skill(text)', 'execute')$q$) = 1),
  -- A coach's own video of a skill (0066).
  (86, 'Coaches'' videos: their tables are closed to everyone, and only the server can say one is ready (0066)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('coach_shows', 'coach_show_people', 'coach_show_reports', 'coach_shows_held', 'coach_show_links') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 5
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('show_ready', 'show_refuse', 'show_room', 'tidy_shows', 'show_start', 'show_access', 'shows_for_me', 'owner_show')
      and not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute') = (p.proname not in ('show_ready', 'show_refuse', 'show_room', 'tidy_shows'))$q$) = 8
    and pg_temp.n('select count(*) from storage.buckets where id = ''coach-clips'' and not public') = 1),
  (87, 'Coaches'' videos: one goes from a student''s card when the link ends, and a reported one is held (0066)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgenabled = 'O' and ((t.tgname = 'on_show_gone' and t.tgrelid = to_regclass('public.coach_shows')) or (t.tgname = 'on_link_gone_shows' and t.tgrelid = to_regclass('public.coach_links')))$q$) = 2
    and pg_temp.n($q$select count(*) from public.kill_switches where name = 'coach_shows'$q$) = 1),
  -- Numbers that are short to send and very long to write out (0067).
  (88, 'A saved record can''t fill the memory with very long numbers (0067)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname = 'a_json_calm' and t.tgenabled = 'O' and t.tgrelid in (to_regclass('public.aches'), to_regclass('public.journal_pages'), to_regclass('public.jump_results'), to_regclass('public.practice_plans'),
      to_regclass('public.programs'), to_regclass('public.punch_cards'), to_regclass('public.skates'), to_regclass('public.warmups'), to_regclass('public.week_picks'), to_regclass('public.coach_clips'), to_regclass('public.coach_clip_notes'), to_regclass('public.profiles'))$q$) = 12
    and pg_temp.n($q$select count(*) where not public.calm_json('[0e-9000]') and public.calm_json('[0.25]')$q$) = 1),
  -- The finish line, and who sets the hours (0068).
  (89, 'Volunteer hours: the board can set them, and finishing a quarter pays once and is closed to everyone (0068)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid = to_regclass('public.hour_finishes') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgenabled = 'O' and ((t.tgname = 'on_hours_finish' and t.tgrelid = to_regclass('public.club_hours')) or (t.tgname = 'on_team_finish' and t.tgrelid = to_regclass('public.club_members')))$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('settle_finish', 'paid_finishes', 'on_hours_finish', 'on_team_finish') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'set_quarter' and p.prosrc like '%is_board(p_club)%') or (p.proname = 'badges_for' and p.prosrc like '%finish-1%'))$q$) = 2),
  -- The newest line of each chat, for the list on Messages (0069).
  (90, 'Messages: each chat''s newest line comes only through the check that opens the chat (0069)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'newest_lines' and p.prosrc like '%public.can_read_chat(me, c.id)%' and p.prosrc like '%public.ready_or_stop()%'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 1),
  -- 10 XP for each page opened for the first time (0070).
  (91, 'Pages opened: 10 XP each, once, from the database''s own list, and closed to everyone else (0070)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid = to_regclass('public.pages_opened') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('page_opened', 'my_pages_opened') and p.prosrc like '%public.ready_or_stop()%'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'xp_items' and p.prosrc like '%public.pages_opened%') or (p.proname = 'progress_state' and p.prosrc like '%in (''finish'', ''page'')%')
      or (p.proname = 'my_progress' and p.prosrc like '%not in (''finish'', ''page'')%') or (p.proname = 'start_fresh' and p.prosrc like '%public.pages_opened%'))$q$) = 4),
  -- The National Dynamic Warm-Up's moves (0071).
  (92, 'Warm-ups: the nine new moves can be saved, and nothing outside the list (0071)',
    pg_temp.n($q$select count(*) where public.warmup_move_ok('"grapevine"') and public.warmup_move_ok('"march"') and not public.warmup_move_ok('"backflip"')$q$) = 1),
  -- Hair, eyes, makeup and beards (0072).
  (93, 'Your skater''s look: hair and makeup can be saved, only from the lists (0072)',
    pg_temp.n($q$select count(*) where public.look_ok('{"hair":"curls","lips":"#b3264a"}') and not public.look_ok('{"hair":"mohawk"}') and not public.look_ok('{"note":"hi"}') and not public.look_ok('{}')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'outfit_ok' and p.prosrc like '%public.look_ok(%') or (p.proname = 'my_outfit' and p.prosrc like '%''looks'', true%'))$q$) = 2),
  -- Students as their own skaters, and landed jumps for friends (0073).
  (94, 'Coach: a student''s last 7 days follow their own switches; landed jumps show to friends only once turned on (0073)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'my_students' and p.prosrc like '%when sh.sessions then%' and p.prosrc like '%when sh.landed then%')
      or (p.proname = 'friend_profile' and p.prosrc like '%p.jumps_shown and public.are_friends(me, other)%') or (p.proname = 'landed_jumps' and not has_function_privilege('authenticated', p.oid, 'execute'))
      or (p.proname = 'show_jumps' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_attribute a where a.attrelid = to_regclass('public.profiles') and a.attname = 'jumps_shown' and a.attnotnull$q$) = 1),
  -- The open times on the fundraisers' list (0074).
  (95, 'Fundraisers: the list says how many places each time has left, never who took them (0074)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'club_fundraisers_list' and p.prosrc like '%generate_series(0, public.slots_in(f) - 1)%'
      and p.prosrc not like '%shown%' and p.prosrc like '%not public.in_club_life(p_club)%' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 1),
  -- The app's own sentences, with no hyphens (0075).
  (96, 'Words: badges, the inbox and refusals are in plain words, with no hyphens (0075)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and (p.prosrc like '%Off-ice%' or p.prosrc like '%lower-case letters%' or p.prosrc like '%Lock-screen%'
      or p.prosrc like '%''Cancelled: ''%' or p.prosrc like '%Sign-ups aren%' or p.prosrc like '%''Getting regular''%')$q$) = 0
    and pg_temp.n($q$select count(*) from public.level_rewards where name like 'Avatar colour%'$q$) = 0
    and pg_temp.n($q$select count(*) from public.level_rewards where name like 'Ring color: %'$q$) = 12),
  -- The pond's poses, which top Home shows, and what's been tried in Learn the app (0076).
  (97, 'Your pond, Home and Learn the app: a pose, a top and what you''ve tried can be saved, only from the lists (0076)',
    pg_temp.n($q$select count(*) where public.look_ok('{"stand":"spiral"}') and public.look_ok('{"hair":"curls","stand":"hips"}') and not public.look_ok('{"stand":"backflip"}')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'my_outfit' and p.prosrc like '%''stands'', true%'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint c where c.conrelid = 'public.phone_settings'::regclass and c.conname = 'phone_settings_home_top' and pg_get_constraintdef(c.oid) like '%pond%rink%'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint c where c.conrelid = 'public.phone_settings'::regclass and c.conname = 'phone_settings_learned' and pg_get_constraintdef(c.oid) like '%takeoff%'$q$) = 1),
  -- Every level in the record book (0077).
  (98, 'Skills: every level in the record book can be homework, and the same jump in two programs counts once (0077)',
    pg_temp.n($q$select count(*) where public.is_skill('sam-1.march-in-place') and public.is_skill('dance-6.fiesta-tango') and public.is_skill('basic-1.march') and not public.is_skill('sam-9.fly')
      and public.is_jump_skill('axel-on.standstill') and not public.is_jump_skill('dance-1.kilian') and public.jump_of('pairs-4.toe-loops') = 'toe-loop'$q$) = 1),
  -- Sprinker's sharpening, ICELINK, Northwest Skates and Highland (0078).
  (99, 'Skate shops: Sprinker''s sharpening, ICELINK, Northwest Skates and Highland can be reported by skaters of their rinks (0078)',
    pg_temp.n($q$select count(*) from public.listed_shops l where (l.id, l.rink_id) in (('l-sprinker-sharpening', 'sprinker'), ('l-icelink', 'lynnwood'), ('l-northwest-skates', 'snoking-snoqualmie'), ('l-highland', 'olympicview'))$q$) = 4),
  -- Messaging someone in your club (0079).
  (100, 'Messages: clubmates who are both 18 or over can write to each other, it can be turned off, and a block or leaving the club ends it (0079)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'can_dm' and p.prosrc like '%club_messages%' and p.prosrc like '%is_blocked_between%' and not has_function_privilege('authenticated', p.oid, 'execute'))
      or (p.proname = 'club_pair' and p.prosrc like '%is_adult(x) and public.is_adult(y)%' and not has_function_privilege('authenticated', p.oid, 'execute'))
      or (p.proname = 'can_write_chat' and p.prosrc like '%can_dm(c.a, c.b)%') or (p.proname = 'club_people' and p.prosrc like '%my_role(p_club)%' and p.prosrc like '%if mine is null%' and p.prosrc like '%else coalesce(may, false) end%' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname in ('on_block_dm', 'on_member_chats', 'on_friends_chat') and t.tgenabled = 'O'$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('chat_with', 'on_friends_chat', 'on_block_dm', 'remove_friend') and p.prosrc like '%closed_to%'$q$) = 4),
  -- The level road to 50, Double XP, trophies with counts, buddies and sticker packs (0080).
  (101, 'Level road: 24 buddies, Double XP six ways, trophies that count, and friends'' levels; only yours can be picked or hatched (0080)',
    pg_temp.n($q$select count(*) from public.level_rewards where kind = 'buddy'$q$) = 20
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('minute_in_app', 'my_extras', 'pick_extra', 'hatch_buddy', 'my_extras_kept')
      and p.prosrc like '%public.ready_or_stop()%' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 5
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'my_progress' and p.provolatile = 'v' and p.prosrc like '%public.claim_double(uid, items, st)%')
      or (p.proname = 'claim_double' and p.prosrc like '%public.double_held(p_uid) >= 3 or public.double_this_week(p_uid) >= 3%' and not has_function_privilege('authenticated', p.oid, 'execute'))
      or (p.proname = 'progress_state' and p.prosrc like '%least(100 + 50 * (lvl - 1), 1300)%') or (p.proname = 'leave_sticker' and p.prosrc like '%public.sticker_pack(p_sticker)%')
      or (p.proname = 'start_fresh' and p.prosrc like '%delete from public.app_time%') or (p.proname = 'my_friends' and p.prosrc like '%p.level_now%')
      or (p.proname in ('friend_card', 'friend_profile') and p.prosrc like '%''level'', p.level_now%') or (p.proname = 'look_state' and p.prosrc like '%<> ''Time in the lodge''%') or (p.proname = 'revert_change' and p.prosrc like '%public.double_held(e.user_id)%'))$q$) = 10
    and pg_temp.n($q$select count(*) where has_table_privilege('authenticated', 'public.app_time', 'select') or has_table_privilege('authenticated', 'public.double_earned', 'select')$q$) = 0),
  -- The fourth sweep (0081).
  (102, 'Fourth sweep: reports keep every word, a deleted message leaves the phone ringing, and a president hands the club over before deleting their account (0081)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'report_account' and p.prosrc like '%public.report_words(%')
      or (p.proname = 'delete_message' and p.prosrc like '%delete from public.message_alerts%') or (p.proname = 'see_club_link' and p.prosrc like '%(public.my_role(k.club_id) is not null or (%')
      or (p.proname = 'club_name_taken' and p.prosrc like '%public.club_members%') or (p.proname = 'buddy_days' and p.prosrc like '%p.created_at at time zone%')
      or (p.proname = 'leave_sticker' and p.prosrc like '%public.progress_state(me%') or (p.proname = 'delete_my_account' and p.prosrc like '%''president''%')
      or (p.proname = 'forget_closed' and p.prosrc like '%public.club_loses_president(r.id)%') or (p.proname = 'send_message' and (p.prosrc like '%public.new_in_chat(l.user_id%' or p.prosrc like '%public.ring_messages()%')))$q$) = 9
    and pg_temp.n($q$select count(*) where has_function_privilege('authenticated', 'public.report_words(text,text)', 'execute') or has_function_privilege('authenticated', 'public.club_loses_president(uuid)', 'execute')$q$) = 0),
  -- The ice times' timer (0082).
  (103, 'Ice times timer: tickets are closed to everyone, and only the server can spend one (0082)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid = to_regclass('public.job_tickets') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select') and not has_table_privilege('anon', c.oid, 'select')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('start_job', 'take_job_ticket')
      and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
      and has_function_privilege('service_role', p.oid, 'execute') = (p.proname = 'take_job_ticket')$q$) = 2),
  (104, 'Scheduled: ice times read four times a day and the Kraken rink''s three, and the tool that asks the site is on (0082)',
    pg_temp.n($q$select count(*) from cron.job where (jobname like 'ice-times-_' or jobname like 'kraken-times-_') and active and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net')$q$) = 7),
  -- The weekly club challenge (0083).
  (105, 'Club challenge: its two tables are closed to everyone, and only the four questions the pages ask are open to skaters (0083)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid in (to_regclass('public.club_weeks'), to_regclass('public.toys_won')) and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select') and not has_table_privilege('anon', c.oid, 'select')$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('challenge_from', 'challenge_on', 'challenge_people', 'usual_skaters', 'week_points', 'work_club_weeks', 'giant_of', 'toy_held')
      and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 8
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('club_challenge', 'my_toys', 'hold_toy', 'challenge_seen')
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 4),
  (106, 'Club challenge: the outfit, friends and ponds say which stuffed animal is held, and a fresh start clears them (0083)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname in ('my_outfit', 'my_friends', 'visit_pond') and p.prosrc like '%''toy'', public.toy_held(p.id)%')
      or (p.proname = 'my_pond' and p.prosrc like '%public.giant_of(auth.uid())%') or (p.proname = 'start_fresh' and p.prosrc like '%delete from public.toys_won%'))$q$) = 5
    and pg_temp.n($q$select count(*) from public.kill_switches where name = 'club_challenge'$q$) = 1),
  (107, 'Club challenge: a finished week keeps its goal, and what you won is yours at once (0084)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'work_club_weeks' and p.prosrc like '%never make a finished week harder%')
      or (p.proname = 'club_challenge' and p.prosrc like '%greatest(last.week, joined)%'))$q$) = 2),
  (108, 'Sixth sweep: a coach''s homework, cue cards and notes outlive their account, late skills earn nothing, and the time to sharpen goes by when you skated (0085)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_constraint c where c.contype = 'f' and c.confdeltype = 'n' and c.confrelid = 'auth.users'::regclass
      and c.conname in ('homework_coach_fkey', 'cue_cards_coach_fkey', 'coach_clip_notes_coach_fkey')$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where not t.tgisinternal and (t.tgname, t.tgrelid) in (('on_coach_gone', 'auth.users'::regclass::oid), ('entries_mark_late', to_regclass('public.practice_entries')::oid))$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('on_coach_gone', 'mark_late_entry')
      and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname in ('xp_items', 'homework_met') and p.prosrc like '%and not e.late%')
      or (p.proname = 'flag_late_entries' and p.prosrc like '%not r.late%') or (p.proname = 'my_coaching' and p.prosrc like '%h.put_away%') or (p.proname = 'blade_minutes' and p.prosrc like '%ps.first_saved_at%')
      or (p.proname = 'sharpen_check' and p.prosrc like '%a.seen%') or (p.proname = 'log_off_ice' and p.prosrc like '%from the day you joined%') or (p.proname = 'club_fundraisers_list' and p.prosrc like '%''came''%')
      or (p.proname = 'claim_double' and p.prosrc like '%not h.put_away%') or (p.proname = 'stamp_row_facts' and p.prosrc like '%new.first_saved_at%'))$q$) = 10),
  (109, 'A coach''s name leaves their students'' plans with their account (0086)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where not t.tgisinternal and t.tgname = 'b_plan_names' and t.tgrelid = to_regclass('public.practice_plans')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname = 'on_plan_names' or (p.proname = 'on_coach_gone' and p.prosrc like '%public.practice_plans%'))
      and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 2),
  (110, 'Starred shops: each skater''s own, and a fresh start clears them (0087)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid = to_regclass('public.shop_stars') and c.relrowsecurity and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_policy where polrelid = to_regclass('public.shop_stars') and polname in ('own shop stars', 'ready: shop stars')$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'start_fresh' and p.prosrc like '%public.shop_stars%'$q$) = 1),
  (111, 'An animal won in two clubs is still tossed after leaving one (0088)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'club_challenge' and p.prosrc like '%public.my_role(t.club_id) is null%'$q$) = 1),
  (112, 'Club calendar, hours and team: approved hours stay approved, a moved reminder is new again, nothing saved twice (0089)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'tidy_club_life' and p.prosrc like '%delete from public.fundraiser_places%')
      or (p.proname = 'move_reminders' and p.prosrc like '%public.inbox_read%') or (p.proname = 'set_team' and p.prosrc like '%m.board or m.purchaser%')
      or (p.proname = 'add_hours' and p.prosrc like '%public.school_year(public.la_today() - 60)%') or (p.proname = 'my_hours' and p.prosrc like '%public.la_today() - 60%') or (p.proname = 'on_member_gone_life' and p.prosrc like '%public.stamp_cards%')
      or (p.proname in ('give_homework', 'save_fundraiser', 'save_order') and p.prosrc like '%interval ''2 minutes''%') or (p.proname in ('save_club_date', 'save_club_event', 'save_order_item') and p.prosrc like '%lost on the way%') or (p.proname = 'hours_waiting' and p.prosrc like '%p.user_id <> auth.uid()%') or (p.proname = 'clip_reply' and p.prosrc like '%lost on the way%'))$q$) = 13),
  (113, 'Whoever runs an order can take off someone who has left (0090)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'order_list' and p.prosrc like '%''left''%') or (p.proname = 'take_off_order' and p.prosrc like '%public.hold_order(p_id)%'))
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 2),
  (114, 'The board page, a new board in one save, and club photos, locked away (0091)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid in (to_regclass('public.club_board_cards'), to_regclass('public.club_photos'), to_regclass('public.club_photo_reports')) and c.relrowsecurity
      and not has_table_privilege('anon', c.oid, 'select, insert, update, delete') and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where not t.tgisinternal and t.tgname in ('on_seat', 'on_off_board') and t.tgrelid = to_regclass('public.club_members')$q$) = 2
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname in ('club_board', 'set_board_card', 'clear_board_card', 'report_board_card', 'start_board', 'set_club_photo', 'drop_club_photo', 'read_club_photos',
        'report_club_photo', 'owner_club_photos', 'owner_club_photo', 'owner_keep_club_photo', 'owner_club_photo_done') or (p.proname = 'club_names' and p.prosrc like '%club_photo_ids%') or (p.proname = 'club_life' and p.prosrc like '%seat_year%'))
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 15),
  (115, 'Only accounts of 18 and over can add a picture in a club (0092)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('send_message', 'read_chat', 'set_order_picture', 'set_club_sign', 'set_club_photo') and p.prosrc like '%public.is_adult(%'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 5),
  (116, 'A deleted photo leaves one line, a deleted message none, and only its writer or the president deletes (0093)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'read_chat' and p.prosrc like '%''can_remove''%' and p.prosrc like '%''deleted'', exists%' and p.prosrc like '%m.photo_gone is not null or exists%')
      or (p.proname = 'delete_message' and p.prosrc like '%public.my_role(m.club_id) = ''admin''%' and p.prosrc like '%photo_gone = case%') or (p.proname in ('message_seen', 'on_message_writer_gone') and p.prosrc like '%photo_gone%')
      or (p.proname = 'deleted_messages' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 5),
  (117, 'A deleted message can still be reported after a block, and reading a chat stays quick (0094)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'read_chat' and p.prosrc like '%public.deleted_for(me, z)%' and p.prosrc like '%offset 0))%')
      or (p.proname = 'deleted_messages' and p.prosrc like '%public.deleted_for(me, z)%') or (p.proname = 'deleted_for' and not has_function_privilege('authenticated', p.oid, 'execute'))
      or (p.proname = 'report_message' and p.prosrc like '%not (not public.shown_to(me, m.sender)%' and p.prosrc like '%is true desc, n limit 60%')
      or (p.proname in ('review_reports', 'delete_under_13', 'spike_counts') and p.prosrc like '%public.message_reports%')
      or (p.proname in ('report_account', 'keep_report', 'report_board_card', 'report_club_photo', 'report_show') and p.prosrc like '%club_at is distinct from%' and (p.proname <> 'keep_report' or p.prosrc like '%is true desc, n limit 60%')))$q$) = 12
    and pg_temp.n($q$select count(*) from pg_catalog.pg_indexes i where i.schemaname = 'public' and i.indexname = 'messages_held'$q$) = 1),
  (118, 'Any one emoji as a reaction, and everyone in the chat can see who reacted (0095)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'react' and p.prosrc like '%public.one_emoji(p_emoji)%' and p.prosrc like '%public.message_open_to(me, p_id)%' and p.prosrc like '%''emojis''%')
      or (p.proname in ('one_emoji', 'message_open_to') and not has_function_privilege('authenticated', p.oid, 'execute')) or (p.proname = 'who_reacted' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 4
    and pg_temp.n($q$select count(*) from pg_catalog.pg_constraint c where c.conname = 'message_reactions_emoji_check' and pg_get_constraintdef(c.oid) like '%one_emoji%'$q$) = 1),
  (119, 'An alert for every message, sent by the database and tried until it arrives (0096)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid = to_regclass('public.push_tries') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'send_message' and p.prosrc like '%public.ring_messages()%') or (p.proname in ('mark_chat_read', 'delete_message') and p.prosrc like '%public.still_to_ring(%')
      or (p.proname in ('push_due_messages', 'push_sent') and p.prosrc like '%public.push_tries%' and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
      or (p.proname in ('ring_messages', 'still_to_ring') and not has_function_privilege('authenticated', p.oid, 'execute')) or (p.proname = 'looking_at' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 8),
  (120, 'Scheduled: message alerts checked every 20 seconds (0096)',
    pg_temp.n($q$select count(*) from cron.job where jobname = 'ring-messages' and active and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net')$q$) = 1),
  (121, 'Two people at the same moment never stop each other, and a session with nothing in it earns nothing (0097)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'on_member_chats' and p.prosrc like '%where (c.club_id = old.club_id)%')
      or (p.proname = 'free_time' and p.prosrc like '%m.user_id = who for share of m%') or (p.proname = 'leave_channel' and p.prosrc like '%for no key update of m%') or (p.proname = 'post_fundraiser' and p.prosrc like '%for key share%')
      or (p.proname = 'ask_friend' and p.prosrc like '%if target <> me then%') or (p.proname = 'xp_items' and p.prosrc like '%s.minutes > 0 or%')
      or (p.proname = 'stamp_row_facts' and p.prosrc like '%new.minutes = 0 and trim(old.note)%'))$q$) = 7),
  (122, 'The club challenge starts on January 11, 2027, and no week before it is kept (0098)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'challenge_from' and p.prosrc like '%2027-01-11%'$q$) = 1
    and pg_temp.n($q$select count(*) from public.club_weeks where week < '2027-01-11'$q$) = 0),
  (123, 'An account can be made without a club''s code, after the robot check (0099)',
    pg_temp.n($q$select count(*) from public.kill_switches k where k.name = 'open_accounts'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'on_new_account' and p.prosrc like '%open_accounts%')
      or (p.proname = 'make_start_ticket' and p.prosrc like '%open_accounts%' and has_function_privilege('service_role', p.oid, 'execute')
        and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')))$q$) = 2),
  (124, 'Recovery codes: kept scrambled, read by nobody, and able to replace a lost authenticator (0100)',
    pg_temp.n($q$select count(*) from public.kill_switches k where k.name = 'recovery_codes'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.oid in (to_regclass('public.recovery_sets'), to_regclass('public.recovery_codes'), to_regclass('public.code_passwords')) and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname in ('swap_authenticator', 'recovery_status', 'make_recovery_codes', 'recovery_saved', 'check_recovery_code')
        and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
      or (p.proname in ('recovery_on', 'sign_in_open', 'take_recovery_code', 'helper_code_good') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
      or (p.proname = 'use_password_code' and p.prosrc like '%public.take_recovery_code(%') or (p.proname = 'make_password_code' and p.prosrc like '%unchecked%') or (p.proname = 'inbox_items' and p.prosrc like '%new recovery codes%'))$q$) = 12
    -- The one that replaces an authenticator runs as its owner, who has to be able to remove one, past any row rules.
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_roles r on r.oid = p.proowner join pg_catalog.pg_class c on c.oid = to_regclass('auth.mfa_factors')
      where p.pronamespace = 'public'::regnamespace and p.proname = 'swap_authenticator' and has_table_privilege(r.oid, c.oid, 'select') and has_table_privilege(r.oid, c.oid, 'delete') and (r.rolbypassrls or r.rolsuper or not c.relrowsecurity)$q$) = 1),
  (125, 'The club calendar: colors, when an event ends, and events that come back every week, changed only by the president (0101)',
    pg_temp.n($q$select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'club_dates' and column_name in ('until', 'colour', 'series')$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname in ('save_club_event', 'remove_club_event') and p.prosrc like '%is distinct from ''admin''%'
        and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
      or (p.proname = 'save_club_date' and p.prosrc like '%public.save_club_event(%') or (p.proname = 'remove_club_date' and p.prosrc like '%public.remove_club_event(%')
      or (p.proname = 'club_date' and p.prosrc like '%''repeats''%')
      or (p.proname = 'club_days' and p.prosrc like '%d.colour%' and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 6),
  (126, 'Practice hours: what counts is worked out by the database, its tables are read by nobody, and the board''s pages ask who you are each time (0102)',
    pg_temp.n($q$select count(*) from public.kill_switches k where k.name = 'practice_hours'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('practice_open', 'practice_checkins', 'ice_kept', 'practice_times', 'practice_off', 'practice_medals', 'practice_totals', 'practice_nudges') and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 8
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('practice_board', 'practice_person', 'decide_practice', 'decide_time_off', 'save_practice_goal', 'save_practice_skaters', 'club_waiting', 'practice_summary', 'club_happened')
      and p.prosrc like '%public.is_board(p_club)%' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 9
    and pg_temp.n($q$select count(*) from pg_catalog.pg_trigger g where g.tgname in ('on_practice_time_new', 'on_practice_time', 'on_practice_goal', 'on_practice_checkin', 'on_ice_gone', 'on_team_practice') and g.tgenabled = 'O'$q$) = 6
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'badges_for' and p.prosrc like '%medal-winter-gold%') or (p.proname = 'xp_items' and p.prosrc like '%paid_medals%') or (p.proname = 'inbox_items' and p.prosrc like '%practice_nudges%')
      or (p.proname = 'on_member_gone_life' and p.prosrc like '%practice_times%') or (p.proname = 'my_club_life' and p.prosrc like '%practice_checkins%') or (p.proname in ('push_due_reminders', 'ring_reminders') and p.prosrc like '%practice_nudges%'))$q$) = 7),
  (127, 'Letting someone in on one screen, and the club''s history for its board, without password codes, a coach''s notes or deleted messages (0102)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname = 'save_member' and p.prosrc like '%is distinct from ''admin''%') or (p.proname = 'club_log' and p.prosrc like '%history_group%')
      or (p.proname = 'make_password_code' and p.prosrc like '%by_name%' and p.prosrc not like '%club_log%') or (p.proname = 'decide_asks' and p.prosrc like '%who asked to join%') or (p.proname = 'set_team' and p.prosrc like '%off the competition team%'))$q$) = 5),
  (128, 'Scheduled: the practice heads up and its nightly tidying (0102)',
    pg_temp.n($q$select count(*) from cron.job where jobname in ('nudge-practice', 'tidy-practice') and active$q$) = 2),
  (129, 'Run the club: the database says which practice requests add up, and only the board can ask (0103)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace
      and ((p.proname = 'club_waiting' and p.prosrc like '%public.practice_adds(t)%' and p.prosrc like '%public.is_board(p_club)%' and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
        or (p.proname = 'practice_adds' and p.prosrc like '%public.is_adult(t.user_id)%' and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')))$q$) = 2),
  (130, 'The sweep: a quarter that is over keeps who it was asked of, long stays can be answered, and the club''s page is lighter (0104)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and ((p.proname in ('practice_lines', 'tidy_practice') and p.prosrc like '%closed%') or (p.proname = 'decide_practice' and p.prosrc like '%between 0 and 1440%')
      or (p.proname in ('practice_board', 'team_hours') and p.prosrc like '%usual_term%') or (p.proname = 'club_roster' and p.prosrc not like '%club_history%') or (p.proname = 'club_life' and p.prosrc like '%''ends'', case when q.practice%'))$q$) = 7
    and pg_temp.n($q$select count(*) from information_schema.columns where table_schema = 'public' and (table_name, column_name) in (('club_quarters', 'closed'), ('practice_totals', 'asked'), ('practice_totals', 'on_team'))$q$) = 3
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('usual_term', 'practice_lines', 'tidy_practice') and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))$q$) = 0),
  (131, '"Your ice moved" for the rinks'' own calendars: watched as each is saved, closed to everyone, and in the bell and the alerts (0105)',
    pg_temp.n($q$select count(*) from public.kill_switches k where k.name = 'ice_watch'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = 'ice_moves' and c.relrowsecurity
      and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proconfig @> array['search_path=""'] and not has_function_privilege('anon', p.oid, 'execute')
      and ((p.proname in ('ice_watch', 'ice_stars', 'ice_spans', 'ring_ice', 'ice_second_look', 'ice_bars') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('service_role', p.oid, 'execute'))
        or (p.proname = 'replace_source_sessions' and p.prosrc like '%public.ice_watch(%' and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
        or (p.proname = 'forget_source' and p.prosrc like '%public.ice_moves%' and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
        or (p.proname = 'push_due' and p.prosrc like '%public.ice_moves%' and not has_function_privilege('authenticated', p.oid, 'execute'))
        or (p.proname = 'my_inbox' and p.prosrc like '%public.ice_bars(uid)%' and has_function_privilege('authenticated', p.oid, 'execute'))
        or (p.proname in ('start_fresh', 'my_ice_moves') and p.prosrc like '%public.ice_moves%' and has_function_privilege('authenticated', p.oid, 'execute')))$q$) = 12
    -- Runs with its caller's rights, which only my_inbox and mark_inbox_read are.
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'inbox_items' and p.prosrc like '%icecal:%'
      and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')$q$) = 1),
  (132, 'Scheduled: the second look at a calendar that changed (0105)',
    pg_temp.n($q$select count(*) from cron.job where jobname = 'ice-second-look' and active and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net')$q$) = 1),
  (133, 'Blocking someone takes them out of the invite only channels you look after (0106)',
    pg_temp.n($q$select count(*) from pg_catalog.pg_trigger t where t.tgname = 'on_block_channels' and t.tgenabled = 'O'$q$) = 1
    and pg_temp.n($q$select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and not has_function_privilege('anon', p.oid, 'execute')
      and ((p.proname = 'part_in_channels' and p.prosrc like '%public.runs_channel(p_by, c.id)%' and p.prosrc like '%''admin''%' and not has_function_privilege('authenticated', p.oid, 'execute'))
        or (p.proname = 'on_block_channels' and p.prosrc like '%public.part_in_channels(%' and not has_function_privilege('authenticated', p.oid, 'execute'))
        or (p.proname = 'leave_channel' and p.prosrc not like '%is_blocked_between%' and has_function_privilege('authenticated', p.oid, 'execute')))$q$) = 3)
) as t(n, what, ok)
order by n;
