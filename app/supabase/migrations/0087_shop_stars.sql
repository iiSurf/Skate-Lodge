-- Starred shops (the owner, 2026-12-26). Run after 0086. Safe while the old pages are live, and safe to run twice.
-- The skate shops a skater starred, which sit at the top of the page: up to 100 of the shops' own ids, nothing typed. One row a skater,
-- theirs alone: no friend, clubmate or shop can see who starred what, and nothing is counted.
create or replace function public.shop_stars_ok(s jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when s is null or jsonb_typeof(s) <> 'array' then false when jsonb_array_length(s) > 100 then false else
    not exists (select 1 from jsonb_array_elements(s) x where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^(s-[0-9]{1,18}|l-[a-z0-9-]{1,40})$')
    and (select count(distinct x) from jsonb_array_elements(s) x) = jsonb_array_length(s) end;
$$;
revoke execute on function public.shop_stars_ok(jsonb) from public, anon;
grant execute on function public.shop_stars_ok(jsonb) to authenticated;

create table if not exists public.shop_stars (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  shops jsonb not null default '[]'::jsonb check (public.shop_stars_ok(shops)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now()
);
create or replace trigger shop_stars_not_ahead before insert or update on public.shop_stars for each row execute function public.updated_not_ahead();
create or replace trigger shop_stars_synced_at before insert or update on public.shop_stars for each row execute function public.stamp_synced_at();
create or replace trigger shop_stars_after_fresh before insert on public.shop_stars for each row execute function public.refuse_before_fresh_start('updated_at');
create or replace trigger a_json_calm before insert or update on public.shop_stars for each row execute function public.on_json_calm();
alter table public.shop_stars enable row level security;
drop policy if exists "own shop stars" on public.shop_stars;
create policy "own shop stars" on public.shop_stars for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "ready: shop stars" on public.shop_stars;
create policy "ready: shop stars" on public.shop_stars as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.shop_stars from anon, authenticated;
grant select, insert, update, delete on public.shop_stars to authenticated;

-- Start fresh, as it was, and the stars go with the rest.
CREATE OR REPLACE FUNCTION public.start_fresh()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  delete from public.week_picks where user_id = uid;
  delete from public.shop_stars where user_id = uid;
  delete from public.crowd_now where user_id = uid;
  delete from public.checkin_shares where user_id = uid;
  delete from public.pond_stickers where pond = uid or from_id = uid;
  delete from public.last_on where user_id = uid;
  delete from public.pages_opened where user_id = uid;
  delete from public.toys_won where user_id = uid;
  update public.profiles set holding = null, miss_seen = null where id = uid;
  delete from public.double_earned where user_id = uid;
  delete from public.app_time where user_id = uid;
  update public.profiles set buddy = null, trail = null, move = null, hatched = '{}', level_now = 1 where id = uid;
  update public.profiles set wearing = null where id = uid; -- the level it was earned with is gone
  delete from public.skater_names_past where user_id = uid and not taken_down;
  -- What a level or badge had unlocked, the outfit, and the skater's name.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null, skater_name = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$function$;
revoke execute on function public.start_fresh() from public, anon;
grant execute on function public.start_fresh() to authenticated;

notify pgrst, 'reload schema';
