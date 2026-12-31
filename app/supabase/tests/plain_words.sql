-- 0075: the sentences changed, and nothing else did: who may call each function, whose rights it runs with, and what it answers.
\set ON_ERROR_STOP 1
\o /dev/null
begin;
do $$
declare n integer;
begin
  -- No visible sentence has the old words.
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace
     and (p.prosrc like '%Off-ice%' or p.prosrc like '%lower-case letters%' or p.prosrc like '%Lock-screen%' or p.prosrc like '%''Cancelled: ''%' or p.prosrc like '%Sign-ups aren%');
  if n <> 0 then raise exception 'TEST FAILED: % functions still say it the old way', n; end if;
  if public.username_problem('A') is distinct from 'A username is 3 to 20 lowercase letters, numbers or _.' then
    raise exception 'TEST FAILED: the username line says %', public.username_problem('A');
  end if;
  -- Every function made again still runs with its owner's rights and a fixed search path, and strangers still can't call the ones inside.
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('badges_for', 'inbox_items', 'week_challenges', 'progress_state')
     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if n <> 0 then raise exception 'TEST FAILED: % inside functions opened up', n; end if;
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('suggest_change', 'confirm_change', 'undo_change', 'save_phone', 'report_session', 'log_off_ice', 'make_password_code')
     and (not p.prosecdef or p.proconfig is null or has_function_privilege('anon', p.oid, 'execute'));
  if n <> 0 then raise exception 'TEST FAILED: % functions lost their rights or their search path', n; end if;
  select count(*) into n from public.level_rewards where name like 'Ring color: %';
  if n <> 12 then raise exception 'TEST FAILED: % ring colors', n; end if;
  -- The owner's list of actions is a fixed set, and its words stay as the table's own check has them.
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'make_password_code' and p.prosrc like '%''made a new-password code for''%';
  if n <> 1 then raise exception 'TEST FAILED: the owner''s list would refuse a password code'; end if;
end $$;
-- Run again, it changes nothing and still says yes. (0080 counts the sessions in the trophy's own name instead, and 0102 keeps password codes out of the club's history, so their old words are put back for a moment.)
create function public.old_words() returns text language sql as $$ select 'Finding your rhythm' || 'made a password code for ' $$;
\ir ../migrations/0075_plain_words.sql
rollback;
\o
\echo plain words: all passed
