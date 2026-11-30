-- Back-to-back sessions each count (the owner, 2026-11-29: "do not limit it that way because it is possible a user signs
-- up to back to back public skate sessions ... freestyle skate sessions where those skate times are staggered").
-- Runs after 0005, which is already in the testing project.
--
-- Before: a rink counted once every 4 hours, and at most 3 check-ins in 4 hours.
-- Now:    the same rink counts again once 45 minutes have passed (two check-ins for one session still count once), and
--         the limit is 3 different rinks in 4 hours, so several sessions at one rink are never refused.
-- Still:  only the rink and the time of its latest check-in are kept, for about 4 hours; no two rinks far apart within
--         minutes; one check-in at a time per skater.

create or replace function public.check_in(p_rink text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r record;
  other_rinks integer;
  last_here timestamptz;
  day date;
  s record;
  fresh boolean;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  -- One check-in at a time per skater, so sending several at once can't get past the limits below.
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  select k.id, k.name, k.time_zone, k.lat, k.lng into r from public.rinks k where k.id = left(coalesce(p_rink, ''), 40);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'That rink isn''t on the list.');
  end if;
  perform public.forget_old_checkins();
  -- The same session: a check-in here less than 45 minutes after the last one changes nothing.
  select c.at into last_here from public.checkins c where c.user_id = uid and c.rink_id = r.id;
  if last_here is not null and last_here > now() - interval '45 minutes' then
    select * into s from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id;
    return jsonb_build_object('ok', true, 'again', true, 'new_stamp', false, 'rink', r.id,
      'first_visit', s.first_visit, 'visits', s.visits);
  end if;
  -- No two rinks far apart within minutes: getting here from another rink checked in at in the last 4 hours must not
  -- need more than 100 km/h.
  if r.lat is not null and exists (
    select 1 from public.checkins c join public.rinks o on o.id = c.rink_id
    where c.user_id = uid and c.rink_id <> r.id and o.lat is not null
      and public.km_between(o.lat, o.lng, r.lat, r.lng) > 2
      and public.km_between(o.lat, o.lng, r.lat, r.lng) / greatest(extract(epoch from now() - c.at) / 3600, 1.0 / 3600) > 100
  ) then
    return jsonb_build_object('ok', false, 'why', 'You checked in at another rink too recently to be here already. Try again later.');
  end if;
  -- At most 3 different rinks in 4 hours. Another session at a rink already checked in at is always fine.
  if last_here is null then
    select count(*) into other_rinks from public.checkins c where c.user_id = uid;
    if other_rinks >= 3 then
      return jsonb_build_object('ok', false, 'why', 'That''s 3 rinks in 4 hours, the most there can be. Try again later.');
    end if;
  end if;
  -- Keep only the latest check-in per rink: the rink and the time, nothing else.
  insert into public.checkins (user_id, rink_id) values (uid, r.id)
    on conflict (user_id, rink_id) do update set at = now();
  -- The day of the visit, in the rink's own time zone.
  begin
    day := (now() at time zone r.time_zone)::date;
  exception when others then
    day := (now() at time zone 'America/Los_Angeles')::date;
  end;
  fresh := not exists (select 1 from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id);
  insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values (uid, r.id, day, 1)
    on conflict (user_id, rink_id) do update set visits = public.rink_stamps.visits + 1;
  select * into s from public.rink_stamps t where t.user_id = uid and t.rink_id = r.id;
  return jsonb_build_object('ok', true, 'again', false, 'new_stamp', fresh, 'rink', r.id,
    'first_visit', s.first_visit, 'visits', s.visits);
end;
$$;

revoke execute on function public.check_in(text) from public, anon;
grant execute on function public.check_in(text) to authenticated;
