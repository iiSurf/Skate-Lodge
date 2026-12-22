-- "Start fresh" (ROADMAP.md, Decided, the owner, 2026-12-22: "There needs to be an option for the user to delete all of
-- their data if they choose to", then "Both choices"; the plan in LOG.md the same day). Beside delete_my_account(), which
-- stays as it is, a skater can delete everything they logged and keep the account.
--
-- Deleted: sessions, tonight's plan, jumps, the clips they sent a coach and the notes on them, stamps and check-ins,
-- programs, journal, skates, aches, punch cards, warm-ups, off-ice logs, drills, stars, Choose my ice, goals, Fresh Ice,
-- the bell's list and its alerts, the first-day record, and what XP had unlocked and was put on the profile. XP, level
-- and badges are worked out from those rows, so they go back to nothing by themselves.
-- Kept: the username, age, sign-in, friends, blocks, clubs, coaches (with the homework and cue cards a coach wrote),
-- sharing choices, reports, corrections to shared rink times and shops, the theme, this phone's alerts, and the counts
-- that limit misuse. As a coach: students' clips are the students', so they stay too.
--
-- What could a stranger do with this? It takes nothing from the page: only the signed-in account's rows, with two-step
-- sign-in passed and the 6-digit code typed in the last 5 minutes, as for deleting the account. Once an hour, so wiping
-- check-ins can't be used to send more session reports or skip the limits between rinks.

-- When an account last started fresh. Another phone still holding the old log reads it and clears its older copy
-- (js/account/sync.js), and the trigger below refuses anything from before it, from any phone, however old its page.
create table public.fresh_starts (
  user_id uuid primary key references auth.users on delete cascade,
  at timestamptz not null default now()
);
alter table public.fresh_starts enable row level security;
create policy "own fresh start" on public.fresh_starts for select to authenticated using (user_id = (select auth.uid()));
create policy "ready: fresh start" on public.fresh_starts as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.fresh_starts from public, anon, authenticated;
grant select on public.fresh_starts to authenticated;

-- Two minutes are allowed for a phone whose clock runs a little behind. Refused as a rule of the row (23514), which every
-- version of the page already takes as "this one stays on the phone", without stopping the rest of the sync.
create function public.refuse_before_fresh_start()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  made timestamptz;
begin
  -- Only a skater's own row: for anyone else's, the table's rules answer, so this never tells when they started fresh.
  if new.user_id is distinct from auth.uid() then return new; end if;
  -- A row on its way in when start_fresh() runs is either in before it, and deleted, or waits and is refused.
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || new.user_id::text, 0));
  if tg_argv[0] = 'saved_at' then made := new.saved_at; else made := new.updated_at; end if;
  if exists (select 1 from public.fresh_starts f where f.user_id = new.user_id and made < f.at - interval '2 minutes') then
    raise exception 'This is from before you started fresh.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_before_fresh_start() from public, anon, authenticated;

create trigger sessions_after_fresh before insert on public.practice_sessions for each row execute function public.refuse_before_fresh_start('saved_at');
create trigger jumps_after_fresh before insert on public.jump_results for each row execute function public.refuse_before_fresh_start('saved_at');
create trigger programs_after_fresh before insert on public.programs for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger journal_after_fresh before insert on public.journal_pages for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger skates_after_fresh before insert on public.skates for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger aches_after_fresh before insert on public.aches for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger punch_after_fresh before insert on public.punch_cards for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger warmups_after_fresh before insert on public.warmups for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger picks_after_fresh before insert on public.ice_picks for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger my_ice_after_fresh before insert on public.my_ice_choices for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger drills_after_fresh before insert on public.skill_drills for each row execute function public.refuse_before_fresh_start('updated_at');
create trigger first_day_after_fresh before insert on public.first_day for each row execute function public.refuse_before_fresh_start('updated_at');

-- { ok: true, at } or { ok: false, why }.
create function public.start_fresh()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  done timestamptz;
begin
  if uid is null or not public.account_ready() or not public.code_given_recently(300) then
    raise exception 'Type your code again first.' using errcode = '42501';
  end if;
  -- One at a time, and never beside a check-in (check_in takes the same lock).
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  if exists (select 1 from public.fresh_starts f where f.user_id = uid and f.at > now() - interval '1 hour') then
    return jsonb_build_object('ok', false, 'why', 'You started fresh less than an hour ago. Try again a little later.');
  end if;
  -- Waits for rows already on their way in (the trigger holds the same lock, shared), then holds back any others.
  perform pg_advisory_xact_lock(hashtextextended('start_fresh:' || uid::text, 0));
  insert into public.fresh_starts (user_id, at) values (uid, now()) on conflict (user_id) do update set at = excluded.at returning at into done;
  delete from public.coach_clip_notes where student = uid;
  delete from public.coach_clips where student = uid;
  delete from public.journal_pages where user_id = uid;
  delete from public.programs where user_id = uid;
  delete from public.practice_sessions where user_id = uid;
  delete from public.practice_plans where user_id = uid;
  delete from public.jump_results where user_id = uid;
  delete from public.rink_presence where user_id = uid;
  delete from public.checkins where user_id = uid;
  delete from public.rink_stamps where user_id = uid;
  delete from public.office_logs where user_id = uid;
  delete from public.weekly_goals where user_id = uid;
  delete from public.fresh_ice_days where user_id = uid;
  delete from public.fresh_ice_earned where user_id = uid;
  delete from public.inbox_read where user_id = uid;
  delete from public.schedule_alerts where user_id = uid;
  delete from public.shared_picks where user_id = uid;
  delete from public.sharpen_alerts where user_id = uid;
  delete from public.ice_picks where user_id = uid;
  delete from public.my_ice_choices where user_id = uid;
  delete from public.skill_drills where user_id = uid;
  delete from public.skates where user_id = uid;
  delete from public.aches where user_id = uid;
  delete from public.punch_cards where user_id = uid;
  delete from public.warmups where user_id = uid;
  delete from public.first_day where user_id = uid;
  -- What a level or badge had unlocked, and the outfit.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$$;
revoke execute on function public.start_fresh() from public, anon;
grant execute on function public.start_fresh() to authenticated;

-- The database's clock, so a phone can work out how far off its own is (js/account/sync.js, freshStart).
create function public.server_now()
returns timestamptz
language sql
volatile
security invoker
set search_path = ''
as $$ select clock_timestamp(); $$;
revoke execute on function public.server_now() from public, anon;
grant execute on function public.server_now() to authenticated;
