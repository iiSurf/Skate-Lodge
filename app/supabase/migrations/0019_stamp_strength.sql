-- A stamp counts for schedule changes only once it is earned twice over (the owner left the choice to the agent,
-- 2026-12-02, recorded in ROADMAP.md under Decided): a check-in at that rink on a second, different day, and a first
-- visit at least 7 days ago. One check-in, or a run of check-ins on one day, is not enough to change a rink's schedule.
-- Coaches and club admins in an approved club are not limited (the owner, 2026-12-02): is_trusted() is unchanged.
--
-- rink_stamps keeps its four columns (tests/passport.sql holds it to them). The second day is a row in a table of its
-- own that holds no date at all: only that this skater has been at this rink on more than one day.
-- Counts on the week ("N skaters picked this", "It reached N skaters") include only accounts of 18 and over (the owner,
-- 2026-12-02), as the rink map's "share with everyone" does: a count tells adults that people will be at a rink at a
-- time, so skaters of 13 to 17 are never in one. They still see counts, pick, and get alerts.
--
-- Paste once, after 0018. Stamps from before this file start with no second day, so they need one more check-in on a
-- new day: the file can't know which days older visits fell on.

create table public.stamp_second_days (
  user_id uuid not null,
  rink_id text not null,
  primary key (user_id, rink_id),
  foreign key (user_id, rink_id) references public.rink_stamps (user_id, rink_id) on delete cascade
);
alter table public.stamp_second_days enable row level security;
revoke all on table public.stamp_second_days from public, anon, authenticated;

-- check_in() adds a visit with "on conflict do update set visits = visits + 1". A visit on a day other than the first
-- marks the second day. Nothing else writes to rink_stamps, and no one but the server can.
create function public.note_second_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visits > old.visits and exists (
    select 1 from public.rinks k where k.id = new.rink_id and public.rink_day(now(), k.time_zone) <> new.first_visit) then
    insert into public.stamp_second_days (user_id, rink_id) values (new.user_id, new.rink_id) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger stamps_second_day after update on public.rink_stamps for each row execute function public.note_second_day();

-- Does this skater's stamp at this rink count for schedule changes?
create function public.stamp_counts(p_uid uuid, p_rink text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rink_stamps s
    join public.stamp_second_days d on d.user_id = s.user_id and d.rink_id = s.rink_id
    join public.rinks k on k.id = s.rink_id
    where s.user_id = p_uid and s.rink_id = p_rink and s.first_visit <= public.rink_day(now(), k.time_zone) - 7);
$$;

-- May suggest and confirm at this rink: a stamp that counts, or trusted (a coach or admin of an approved club).
create or replace function public.may_change(p_uid uuid, p_rink text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.stamp_counts(p_uid, p_rink) or public.is_trusted(p_uid);
$$;

-- Only 18 and over may be counted. Anyone under 18 who turned it on is turned off, and the table itself refuses it
-- from now on, so every count (the week's and apply_change's "reached") follows without changing those functions.
update public.profiles set count_me = false where count_me and age_band <> '18+';
alter table public.profiles add constraint profiles_count_me_adults check (not count_me or age_band = '18+');

create or replace function public.set_count_me(p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if coalesce(p_on, false) and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.age_band = '18+') then
    return jsonb_build_object('ok', false, 'why', 'Counting starts at 18.');
  end if;
  update public.profiles set count_me = coalesce(p_on, false) where id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.my_ice(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  trusted boolean;
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  -- Only today to 6 weeks ahead, as on the week: never the past.
  p_from := greatest(coalesce(p_from, today), today);
  p_to := least(coalesce(p_to, today), today + 42);
  trusted := public.is_trusted(me);
  return jsonb_build_object(
    'on', public.shared_on(),
    'trusted', trusted,
    'count_me', (select p.count_me from public.profiles p where p.id = me),
    'may_count', (select p.age_band = '18+' from public.profiles p where p.id = me),
    'rinks', case when trusted then (select coalesce(jsonb_agg(r.id order by r.name), '[]'::jsonb) from public.rinks r)
                  else (select coalesce(jsonb_agg(t.rink_id order by t.rink_id), '[]'::jsonb) from public.rink_stamps t
                        where t.user_id = me and public.stamp_counts(me, t.rink_id)) end,
    -- Stamps that don't count for schedule changes yet, so the page can say when they will (0019).
    'soon', case when trusted then '[]'::jsonb
                 else (select coalesce(jsonb_agg(t.rink_id order by t.rink_id), '[]'::jsonb) from public.rink_stamps t
                       where t.user_id = me and not public.stamp_counts(me, t.rink_id)) end,
    'picks', (select coalesce(jsonb_agg(k.session_id), '[]'::jsonb) from public.shared_picks k join public.shared_sessions s on s.id = k.session_id
              where k.user_id = me and not s.removed and s.day >= public.la_today()),
    'counts', (select coalesce(jsonb_object_agg(x.session_id, x.n), '{}'::jsonb) from (
                 select k.session_id, count(*) as n from public.shared_picks k
                 join public.shared_sessions s on s.id = k.session_id join public.profiles p on p.id = k.user_id
                 where s.day between p_from and p_to and not s.removed and p.count_me and p.age_band = '18+' and p.closed_at is null and k.user_id <> me
                 group by k.session_id having count(*) >= 3) x),
    -- Waiting suggestions: shown to those who may confirm at that rink, and to those who picked that session.
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'session', c.session_id, 'rink', c.rink_id, 'action', c.action,
                  'kind', c.kind, 'date', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
                  'price', c.price_cents, 'note', c.note, 'before', c.before, 'mine', c.by_user = me,
                  'may', public.may_change(me, c.rink_id) and c.by_user is distinct from me) order by c.created_at), '[]'::jsonb)
                from public.session_changes c
                where c.status = 'waiting' and c.created_at > now() - interval '3 days' and c.day >= public.la_today() and c.day between p_from - 42 and p_to + 42
                  and (c.by_user = me or public.may_change(me, c.rink_id)
                       or exists (select 1 from public.shared_picks k where k.user_id = me and k.session_id = c.session_id))),
    -- The latest live change of each session in the last 7 days, which those who may change it can call wrong (or a coach undo).
    'recent', (select coalesce(jsonb_object_agg(x.session_id, jsonb_build_object('id', x.id, 'reported', x.reported, 'mine', x.mine)), '{}'::jsonb) from (
                 select distinct on (c.session_id) c.session_id, c.id, c.by_user = me as mine,
                   exists (select 1 from public.change_reports r where r.change_id = c.id and r.user_id = me) as reported
                 from public.session_changes c join public.shared_sessions s on s.id = c.session_id
                 where c.status = 'live' and c.live_at > now() - interval '7 days' and s.day between p_from and p_to
                   and public.may_change(me, c.rink_id)
                 order by c.session_id, c.live_at desc) x));
end;
$$;

revoke execute on function public.note_second_day(), public.stamp_counts(uuid, text), public.may_change(uuid, text) from public, anon, authenticated;
revoke execute on function public.my_ice(date, date), public.set_count_me(boolean) from public, anon;
grant execute on function public.my_ice(date, date), public.set_count_me(boolean) to authenticated;
