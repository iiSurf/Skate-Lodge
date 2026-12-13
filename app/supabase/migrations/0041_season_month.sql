-- The season sheet (ROADMAP.md, Decided, the kiss and cry: "A longer sheet at the end of each week and each season. Each
-- skater picks the month their season starts, July by default", the owner, 2026-12-13; the plan in LOG.md the same day).
--
-- 1. The month a skater's season starts, kept with their other settings (0028's phone_settings, own row only, two-step
--    sign-in passed, account not paused). A choice from twelve, never typed: 1 (January) to 12 (December), or none,
--    which the phone reads as July. The phone sends it only once the skater has picked one (account/records.js), so a
--    phone that knows it can't stop the settings syncing with a database that doesn't yet: this must be in a project
--    before the app that offers the menu reaches it. "Download everything" reads the whole row; it goes with the account.
--
-- 2. my_season(from, to): the signed-in skater's own XP before and during a season, and the weeks in it whose goal
--    ring closed, for the sheet's "XP gained", "levels" and "weeks in a row". Worked out by progress_state, the same
--    replay my_progress uses, so the numbers agree with the kiss and cry. It answers only for auth.uid(): it takes no
--    account id, refuses a paused or half-signed-in account, and returns numbers and Mondays, never a place or a time.

alter table public.phone_settings
  add column season_month smallint constraint phone_settings_season_month check (season_month between 1 and 12);

create function public.my_season(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  st jsonb;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'A season is a year at most.' using errcode = '22023';
  end if;
  st := public.progress_state(uid, public.all_items(uid));
  if st is null then
    return jsonb_build_object('before', 0, 'gained', 0, 'rings', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'before', coalesce((select sum((d ->> 'xp')::integer) from jsonb_array_elements(st -> 'days') d
                        where (d ->> 'day')::date < p_from), 0),
    'gained', coalesce((select sum((d ->> 'xp')::integer) from jsonb_array_elements(st -> 'days') d
                        where (d ->> 'day')::date between p_from and p_to), 0),
    'rings', coalesce((select jsonb_agg(distinct to_char(date_trunc('week', r.value::date), 'YYYY-MM-DD'))
                       from jsonb_array_elements_text(st -> 'ring_days') r
                       where r.value::date between p_from and p_to), '[]'::jsonb));
end;
$$;

revoke execute on function public.my_season(date, date) from public, anon;
grant execute on function public.my_season(date, date) to authenticated;
