-- Sweep 17: the permission model, read from the catalog of the fully migrated database (not sampled).
-- Run on a clone of the migrated template, WITHOUT ON_ERROR_STOP so every check reports:
--   psql -d sweep_17 -q -f supabase/tests/sweep_17_catalog.sql
-- Each check raises 'TEST FAILED: ...' listing the offenders. Passing checks print "ok:" notices.
-- When a check fails because a NEW object was added on purpose, review it, then add it to the expected list here.
-- Lists brought up to 0047 on 2026-12-13 (the owner: "Yes, correct them"; LOG.md the same day). Reviewed: 0044's
-- coach_clips functions (13 called by server/clips.js with the caller's own sign-in, my_coach_clips by account.js's
-- download, each starting from ready_or_stop, check 3c) and its private coach-clips bucket; 0045's first_day table
-- (own row only, behind account_ready()). 0046 adds no callable function (its three helpers are server-only, ready.sql
-- row 48), and 0047 only replaces report_change. 0048: fresh_starts (own row, read only) and start_fresh() (the caller's
-- 0057: password_notices (read only, own rows). own rows only, behind account_ready() and a code from the last 5 minutes). 0050: week_picks (own row, account_ready()), 0087: shop_stars (the same),
-- crowd_live and crowd_history (public numbers with no skater in them), and five gated by ready_or_stop.
-- 0066: a coach's videos of a skill: show_* and shows_* start from ready_or_stop, owner_* from owner_check (check 3c).
-- 0102: practice hours, save_member and club_happened: 24 callable functions, each from ready_or_stop; its 8 tables are readable by nobody.
-- 0063: forget_sign_up_details, a trigger that only takes the age answer and invite out of what Supabase writes.

-- 1a. Every table in public has row security on. (FORCE is not wanted: the definer functions are owned by the table owner.)
do $$ declare off text; begin
  select string_agg(c.relname, ', ') into off from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if off is not null then raise exception 'TEST FAILED: tables with row security OFF: %', off; end if;
  raise notice 'ok: every public table has RLS on (FORCE is off everywhere: %)', (select count(*) from pg_class c join pg_namespace n on n.oid = relnamespace where nspname = 'public' and relkind = 'r' and not relforcerowsecurity);
end $$;

-- 1b. Views, materialized views, rules, event triggers, publications: none expected (a view would bypass RLS).
do $$ declare x text; begin
  select string_agg(n.nspname || '.' || c.relname, ', ') into x from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where c.relkind in ('v', 'm') and n.nspname not in ('pg_catalog', 'information_schema');
  if x is not null then raise exception 'TEST FAILED: views exist (check security_invoker): %', x; end if;
  select string_agg(rulename, ', ') into x from pg_rules where schemaname = 'public';
  if x is not null then raise exception 'TEST FAILED: rules in public: %', x; end if;
  select string_agg(evtname, ', ') into x from pg_event_trigger;
  if x is not null then raise exception 'TEST FAILED: event triggers: %', x; end if;
  select string_agg(pubname || '.' || tablename, ', ') into x from pg_publication_tables;
  if x is not null then raise exception 'TEST FAILED: tables in a realtime publication: %', x; end if;
  raise notice 'ok: no views, rules, event triggers or published tables';
end $$;

-- 1c. Policies. Reference tables may be read by everyone with using(true); nothing else may name anon/public or use true.
do $$ declare x text; begin
  select string_agg(tablename || '.' || policyname || ' (' || array_to_string(roles, ',') || ')', '; ') into x from pg_policies
   where schemaname = 'public'
     and (roles && array['anon', 'public']::name[] or qual = 'true' or with_check = 'true')
     and tablename not in ('charms', 'level_rewards', 'orgs', 'rinks', 'sessions', 'source_checks', 'schedule_sources');
  if x is not null then raise exception 'TEST FAILED: open policies on non-reference tables: %', x; end if;
  select string_agg(tablename || '.' || policyname, '; ') into x from pg_policies
   where schemaname = 'public' and (roles && array['anon', 'public']::name[] or qual = 'true') and cmd <> 'SELECT';
  if x is not null then raise exception 'TEST FAILED: anon/public/true policy that is not SELECT-only: %', x;
  end if;
  raise notice 'ok: only the 7 reference tables are readable by anon';
end $$;

-- 1d. No policy or function authorises from fields a user can edit (user_metadata, raw_user_meta_data, a jwt claim other than aal/amr/sub/role).
do $$ declare x text; begin
  select string_agg(tablename || '.' || policyname, '; ') into x from pg_policies
   where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) ~* '(user_metadata|raw_user_meta|app_metadata|jwt\()';
  if x is not null then raise exception 'TEST FAILED: policies read user-editable claims: %', x; end if;
  select string_agg(p.proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~* '(user_metadata|raw_user_meta_data|raw_app_meta)' and p.proname not in ('on_new_account', 'on_new_account_age', 'forget_sign_up_details');
  if x is not null then raise exception 'TEST FAILED: functions read user-editable metadata (only the sign-up triggers may): %', x; end if;
  select string_agg(p.proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~* 'jwt\(\)' and p.proname not in ('passed_two_step', 'code_given_recently', 'sign_in_open');
  if x is not null then raise exception 'TEST FAILED: functions read jwt claims outside the three reviewed helpers: %', x; end if;
  raise notice 'ok: no authorisation from user-editable fields';
end $$;

-- 1e. Every permissive INSERT/UPDATE/ALL policy on a table authenticated can write has an effective check (with_check, else using) tied to auth.uid().
--     Every table authenticated can write must also have a RESTRICTIVE policy that needs account_ready() (two-step and not paused).
do $$ declare x text; begin
  select string_agg(p.tablename || '.' || p.policyname, '; ') into x from pg_policies p
   where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and p.cmd in ('INSERT', 'UPDATE', 'ALL')
     and coalesce(p.with_check, p.qual) !~ 'auth\.uid\(\)';
  if x is not null then raise exception 'TEST FAILED: write policy whose check does not tie the row to auth.uid(): %', x; end if;
  select string_agg(t.table_name, ', ') into x from (
    select distinct table_name from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'DELETE')) t
   where not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.table_name and p.permissive = 'RESTRICTIVE'
                      and coalesce(p.with_check, p.qual) ~ 'account_ready');
  if x is not null then raise exception 'TEST FAILED: writable tables with no account_ready() restrictive policy (paused/one-step accounts could write): %', x; end if;
  raise notice 'ok: write policies tied to auth.uid(), all gated by account_ready()';
end $$;

-- 2a. Table grants: anon only SELECT on the 6 reference tables (+ columns of schedule_sources); authenticated an exact list.
do $$ declare x text; begin
  select string_agg(grantee || ' ' || table_name || ' ' || privilege_type, '; ') into x from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'PUBLIC')
     and not (privilege_type = 'SELECT' and table_name in ('charms', 'level_rewards', 'orgs', 'rinks', 'sessions', 'source_checks'));
  if x is not null then raise exception 'TEST FAILED: unexpected anon/PUBLIC table grants: %', x; end if;
  select string_agg(grantee || ' ' || table_name || ' ' || privilege_type, '; ') into x from information_schema.role_table_grants
   where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER');
  if x is not null then raise exception 'TEST FAILED: authenticated holds TRUNCATE/REFERENCES/TRIGGER: %', x; end if;
  select string_agg(table_name || ' ' || privs, '; ') into x from (
    select table_name, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'authenticated' group by table_name) g
   where table_name not in ('aches', 'first_day', 'fresh_starts', 'ice_picks', 'journal_pages', 'jump_results', 'my_ice_choices', 'phone_settings', 'practice_entries', 'practice_plans',
          'practice_sessions', 'programs', 'punch_cards', 'skates', 'skill_drills', 'warmups', 'week_picks', 'shop_stars',
          'charms', 'level_rewards', 'orgs', 'rinks', 'sessions', 'source_checks', 'inbox_read', 'profiles', 'reported_sessions', 'rink_stamps', 'weekly_goals', 'office_logs', 'password_notices', 'club_waits')
      or (table_name in ('charms', 'level_rewards', 'orgs', 'rinks', 'sessions', 'source_checks', 'inbox_read', 'profiles', 'reported_sessions', 'rink_stamps', 'weekly_goals', 'password_notices', 'club_waits') and privs <> 'SELECT')
      or (table_name = 'office_logs' and privs <> 'DELETE,SELECT');
  if x is not null then raise exception 'TEST FAILED: authenticated table grants outside the reviewed list: %', x; end if;
  raise notice 'ok: table grants match the reviewed list';
end $$;

-- 2b. Column ACLs, sequences, schemas, default privileges.
do $$ declare x text; begin
  select string_agg(c.relname || ' ' || coalesce(c.relacl::text, ''), '; ') into x from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'S' and c.relacl::text ~ '(anon|authenticated|=)';
  if x is not null then raise exception 'TEST FAILED: sequences usable by anon/authenticated/PUBLIC: %', x; end if;
  select string_agg(nspname || ' ' || nspacl::text, '; ') into x from pg_namespace
   where nspname not in ('public', 'auth', 'information_schema') and nspname !~ '^pg_' and nspacl::text ~ '(anon|authenticated|=U)'
     and nspname <> 'pg_catalog';
  if x is not null then raise exception 'TEST FAILED: anon/authenticated/PUBLIC can use other schemas: %', x; end if;
  select string_agg(c.relname || '.' || a.attname, ', ') into x from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and a.attnum > 0 and a.attacl is not null and c.relname <> 'schedule_sources';
  if x is not null then raise exception 'TEST FAILED: column-level grants outside schedule_sources: %', x; end if;
  select string_agg(a.attname, ',') into x from pg_attribute a where a.attrelid = 'public.schedule_sources'::regclass and a.attacl::text ~ 'anon' ;
  if x is distinct from 'id,rink_id,kind,label,approved' then raise exception 'TEST FAILED: anon can read these schedule_sources columns: % (expected id,rink_id,kind,label,approved: url, calendar_id, terms_note stay private)', x; end if;
  raise notice 'ok: sequences, schemas and column grants';
end $$;
-- Informational: default privileges hand NEW functions to anon unless each migration revokes. The check below is the real guard.
do $$ begin
  raise notice 'info: default ACL rows: %', (select string_agg(defaclobjtype::text || '=' || defaclacl::text, '; ') from pg_default_acl);
end $$;

-- 3a. Every function in public: search_path pinned to '' for definers (and every function here), no PUBLIC execute on definers.
do $$ declare x text; begin
  select string_agg(p.proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proconfig is null or not p.proconfig @> array['search_path=""']);
  if x is not null then raise exception 'TEST FAILED: functions without search_path = '''': %', x; end if;
  select string_agg(p.proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and has_function_privilege('public'::regrole::oid::regrole::text, p.oid, 'execute') is true;
  raise notice 'ok: all functions pin search_path (%)', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public');
exception when others then
  if sqlerrm like 'TEST FAILED%' then raise; end if;
end $$;
do $$ declare x text; begin
  select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE');
  if x is not null then raise exception 'TEST FAILED: SECURITY DEFINER functions executable by PUBLIC: %', x; end if;
  select string_agg(proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' group by n.nspname having count(*) <> count(distinct proname);
  select string_agg(proname, ', ') into x from (select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' group by proname having count(*) > 1) d;
  if x is not null then raise exception 'TEST FAILED: overloaded functions (check each is locked down): %', x; end if;
  raise notice 'ok: no PUBLIC execute on definers, no overloads';
end $$;

-- 3b. Who may call what. anon: only the reviewed list. Trigger functions and uuid-taking helpers: nobody but service_role.
do $$ declare x text; begin
  select string_agg(p.proname, ', ' order by p.proname) into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('check_invite', 'crowd_history', 'crowd_live', 'rink_reports', 'shared_week', 'shops_live', 'signups_open', 'use_password_code');
  if x is not null then raise exception 'TEST FAILED: SECURITY DEFINER functions callable by anon beyond the reviewed 7: %', x; end if;
  select string_agg(p.proname, ', ' order by p.proname) into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and not p.prosecdef and has_function_privilege('anon', p.oid, 'execute') and p.proname !~ '(_ok|_key|^json_|^passed_two_step$)'
     and p.proname <> 'name_key';
  if x is not null then raise exception 'TEST FAILED: invoker functions callable by anon beyond the pure validators: %', x;
  end if;
  raise notice 'ok: anon can call 7 definers and pure validators only';
end $$;
do $$ declare x text; begin
  select string_agg(p.proname, ', ' order by p.proname) into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in (
      'account_ready','am_i_owner','start_club','set_club_page','wait_for_club','owner_check_club','owner_pause_club','make_password_code','use_password_code','swap_authenticator','recovery_status','make_recovery_codes','recovery_saved','check_recovery_code','crowd_history','crowd_live','end_checkin_share','my_here_now','report_crowd','share_checkin','who_checked_in','answer_request','answer_rink_share','ask_for_club','ask_friend','ask_rink_share','block_user','can_report','cancel_request','check_in','check_invite',
      'clip_access','clip_answer','clip_coaches','clip_delete','clip_detail','clip_note','clip_pending','clip_reply','clip_start','clips_for_coach',
      'my_clips','my_coach_clips','report_clip_note','report_clip_reply',
      'my_coach_videos','owner_keep_show','owner_show','owner_show_done','owner_shows','report_show','show_access','show_delete','show_detail','show_hide','show_pending','show_start','show_who','shows_by_me','shows_for_me',
      'close_account','club_requests','club_roster','code_given_recently','coach_view','confirm_change','confirm_shop','create_my_profile','decide_club','delete_my_account','delete_under_13',
      'dismiss_reports','end_presence','end_rink_share','forget_all_phones','forget_phone','friend_profile','give_homework','leave_club','log_off_ice','make_club_invite','make_friend_code',
      'make_invite','mark_inbox_read','my_badges','my_blocks','my_challenges','my_clubs','my_coaching','my_fresh_ice','my_friends','my_ice','my_ice_moves','my_inbox','my_look','my_outfit','my_progress',
      'my_reports','my_rink_sharing','my_season','my_skate_extras','my_students','phone_saved','pick_shared','push_ring','remove_friend','remove_member','reopen_account','report_account',
      'report_change','report_cue','report_session','report_shop','review_reports','review_schedule','rink_map','rink_reports','save_phone','send_cue_card','set_coach_shares','set_count_me',
      'server_now','set_look','set_map_status','set_outfit','start_fresh','set_profile','set_weekly_goal','set_who_may_ask','shared_week','shops_live','shops_waiting','signups_open','start_presence','suggest_change',
      'channel_people','read_photo','deleted_messages','who_reacted','looking_at','add_to_channel','leave_channel','set_title','set_club_sign','make_club_link','end_club_link','see_club_link','use_club_link','decide_asks','club_logo','owner_photo','owner_keep_photo','my_chats','newest_lines','club_people','set_club_messages','page_opened','my_pages_opened','minute_in_app','my_extras','pick_extra','hatch_buddy','my_extras_kept','chat_with','read_chat','chat_stamp','mark_chat_read','send_message','react','delete_message','make_channel','delete_channel','report_message','report_closed_chat','hand_over_club','owner_clubs','owner_name_president','owner_small_club','open_reported_messages','reported_message_counts','my_messages','wear_set','friend_card','i_am_on','leave_sticker','my_online_kept','my_pond','online_told','set_show_online','sweep_pond','visit_pond',
      'show_jumps','my_skater_names','set_skater_name','take_down_skater_name',
      'club_names','set_club_name','club_challenge','my_toys','hold_toy','challenge_seen','event_came','save_came','set_paid','take_off_order','club_board','set_board_card','clear_board_card','report_board_card','start_board','set_club_photo','drop_club_photo','read_club_photos','report_club_photo','owner_club_photos','owner_club_photo','owner_keep_club_photo','owner_club_photo_done','owner_club_sets','calendar_link','stop_calendar_link','set_jobs','set_team','club_life','club_calendar','club_date','save_club_date','remove_club_date','save_club_event','remove_club_event','start_practice','set_practice_heads_up','practice_now','practice_in','practice_out','practice_drop','practice_share','take_back_practice','ask_practice','see_practice','ask_time_off','take_back_time_off','my_practice','club_ready','practice_board','practice_person','decide_practice','decide_time_off','save_practice_goal','save_practice_skaters','club_waiting','practice_summary','save_member','club_happened','set_reminder','club_fundraisers_list','fundraiser','save_fundraiser','end_fundraiser','take_time','free_time','post_fundraiser','my_hours','add_hours','take_back_hours','hours_waiting','decide_hours','set_quarter','team_hours','club_orders_list','club_order','order_list','save_order','move_order','remove_order','save_order_item','remove_order_item','set_order_picture','order_picture','send_order','report_order','my_club_life',
      'suggest_shop','unblock_user','undo_change','unlink_coach','use_club_invite','use_fresh_ice','use_friend_code','who_is_here','passed_two_step')
     and p.proname !~ '(_ok|_key|^json_)' and p.proname <> 'name_key';
  if x is not null then raise exception 'TEST FAILED: authenticated can call functions outside the reviewed list: %', x; end if;
  -- Nothing that takes someone else's id (a uuid) or is a trigger may be callable by anon/authenticated.
  select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
     and (p.prorettype = 'trigger'::regtype or pg_get_function_identity_arguments(p.oid) ~ '(p_uid|uid uuid|p_student uuid|p_coach uuid|me uuid|x uuid|y uuid)')
     ;
  if x is not null then raise exception 'TEST FAILED: callable functions that take a uuid or are triggers: %', x; end if;
  raise notice 'ok: authenticated list matches the reviewed list';
end $$;

-- 3c. Every callable definer (other than the 7 public-read ones) starts from a gate: ready_or_stop / account_ready / owner_check / am_i_owner / passed_two_step / uid check.
do $$ declare x text; begin
  select string_agg(p.proname, ', ' order by p.proname) into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in ('check_invite', 'crowd_history', 'crowd_live', 'rink_reports', 'shared_week', 'shops_live', 'signups_open', 'use_password_code')
     and p.prosrc !~ '(ready_or_stop|account_ready|owner_check|passed_two_step|auth\.uid\(\) is null)';
  if x is not null then raise exception 'TEST FAILED: definer functions without a sign-in/two-step gate: %', x; end if;
  -- Functions that only need a uid (no aal2 / not-paused check). Each one is listed so a new one is noticed.
  select string_agg(p.proname, ', ' order by p.proname) into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in ('check_invite', 'crowd_history', 'crowd_live', 'rink_reports', 'shared_week', 'shops_live', 'signups_open', 'use_password_code')
     and p.prosrc !~ '(ready_or_stop|account_ready|owner_check|passed_two_step|code_given_recently)';
  -- swap_authenticator (0100) is for someone who can't pass two-step sign-in: it asks for a password sign-in of the last hour and a code.
  if x is distinct from 'forget_all_phones, swap_authenticator' then raise exception 'TEST FAILED: gated by uid only (no aal2, no paused check): %', x; end if;
  raise notice 'ok: gates';
end $$;

-- 4. Dynamic SQL: no function body uses EXECUTE; the migrations only execute 'create extension'.
do $$ declare x text; begin
  select string_agg(p.proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prolang = (select oid from pg_language where lanname = 'plpgsql') and p.prosrc ~* '\mexecute\M' ;
  if x is not null then raise exception 'TEST FAILED: functions with dynamic SQL (check %%I/%%L): %', x; end if;
  select string_agg(p.proname, ', ') into x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~* '\m(i?like|similar to)\M.*(p_|\$)';
  raise notice 'ok: no dynamic SQL; LIKE with a parameter on the right: %', coalesce(x, 'none');
end $$;

-- 5. Triggers that run as definer all pin search_path (part of 3a); list them.
do $$ begin
  raise notice 'info: definer triggers: %', (select string_agg(distinct c.relname || '.' || t.tgname, ', ') from pg_trigger t join pg_class c on c.oid = t.tgrelid
     join pg_proc p on p.oid = t.tgfoid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal and p.prosecdef);
end $$;

-- 6. Storage, extensions, cron. In CI's stand-in there is no pg_cron; on Supabase list them here. The one bucket is 0044's
--    coach-clips, private (SECURITY.md section 7).
do $$ declare x text; begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'select string_agg(id || ' || quote_literal(' public=') || ' || public::text, ' || quote_literal(', ') || ' order by id) from storage.buckets' into x;
    if x is distinct from 'coach-clips public=false' then raise exception 'TEST FAILED: storage buckets other than the private coach-clips (0044): %', x; end if;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'info: cron jobs: %', (select string_agg(jobname || ' as ' || username || ': ' || command, '; ') from cron.job);
  end if;
  raise notice 'ok: storage/extensions: % extensions', (select count(*) from pg_extension);
end $$;
