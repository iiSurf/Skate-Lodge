-- Session reports and "usually quiet" (Decided: "one tap for how busy it was (quiet, busy, packed) and one for the ice
-- (fresh, fine, rough) ... 'usually quiet' ... Choices only ... worth a little experience"; LOG.md 2026-11-29, the plan
-- and "What could a stranger do with this?"). Runs after 0008.
--
-- A report is believed only from a skater checked in at that rink right now, once per check-in, and it is kept with no
-- skater in it: the rink, the day of the week, the part of the day and the week, and the two answers.

-- When a check-in was used for a report (a new visit's later time makes it unused again).
alter table public.checkins add column reported_at timestamptz;

create table public.session_reports (
  id bigint generated always as identity primary key,
  rink_id text not null references public.rinks on delete cascade,
  dow smallint not null check (dow between 1 and 7),
  part text not null check (part in ('morning', 'afternoon', 'evening')),
  week date not null check (extract(isodow from week) = 1),
  busy text not null check (busy in ('quiet', 'busy', 'packed')),
  ice text not null check (ice in ('fresh', 'fine', 'rough'))
);
create index session_reports_slot on public.session_reports (rink_id, dow, part, week);
alter table public.session_reports enable row level security;
revoke all on public.session_reports from anon, authenticated;

-- Which of a skater's own sessions they reported on (for its 5 XP). Out of the phone's reach.
create table public.reported_sessions (
  user_id uuid not null,
  session_id text not null,
  primary key (user_id, session_id),
  foreign key (user_id, session_id) references public.practice_sessions (user_id, id) on delete cascade
);
alter table public.reported_sessions enable row level security;
revoke all on public.reported_sessions from anon, authenticated;

-- Whether this skater may report on a session at this rink now: checked in there, and that check-in not yet used.
create function public.can_report(p_rink text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.account_ready() and exists (
    select 1 from public.checkins c
    where c.user_id = auth.uid() and c.rink_id = left(coalesce(p_rink, ''), 40)
      and c.at >= now() - interval '4 hours' and (c.reported_at is null or c.reported_at < c.at));
$$;

create function public.report_session(p_session text, p_busy text, p_ice text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s record;
  c record;
  local timestamp;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if coalesce(p_busy, '') not in ('quiet', 'busy', 'packed') or coalesce(p_ice, '') not in ('fresh', 'fine', 'rough') then
    return jsonb_build_object('ok', false, 'why', 'Choose how busy it was and how the ice was.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  select x.id, x.rink_id, x.checked_in into s from public.practice_sessions x where x.user_id = uid and x.id = left(coalesce(p_session, ''), 80);
  if not found or not s.checked_in or s.rink_id is null then
    return jsonb_build_object('ok', false, 'why', 'Reports are for a session at a rink you checked in at today.');
  end if;
  select ch.at, k.time_zone into c from public.checkins ch join public.rinks k on k.id = ch.rink_id
    where ch.user_id = uid and ch.rink_id = s.rink_id and ch.at >= now() - interval '4 hours' and (ch.reported_at is null or ch.reported_at < ch.at);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'This visit is already reported, or the check-in has run out.');
  end if;
  begin
    local := c.at at time zone coalesce(c.time_zone, 'America/Los_Angeles');
  exception when others then
    local := c.at at time zone 'America/Los_Angeles';
  end;
  insert into public.session_reports (rink_id, dow, part, week, busy, ice)
    values (s.rink_id, extract(isodow from local)::smallint,
      case when extract(hour from local) < 12 then 'morning' when extract(hour from local) < 17 then 'afternoon' else 'evening' end,
      date_trunc('week', local)::date, p_busy, p_ice);
  update public.checkins set reported_at = now() where user_id = uid and rink_id = s.rink_id;
  insert into public.reported_sessions (user_id, session_id) values (uid, s.id) on conflict do nothing;
  -- Reports older than 12 weeks are never shown, so they aren't kept.
  delete from public.session_reports r where r.week < (now() at time zone 'America/Los_Angeles')::date - 84;
  return jsonb_build_object('ok', true);
end;
$$;

-- The public summary: per rink, day of the week and part of the day, from the last 8 weeks, only from 5 reports up, and
-- an answer only when it is at least 60% of them.
create function public.rink_reports()
returns table (rink_id text, dow smallint, part text, reports integer, busy text, ice text)
language sql
stable
security definer
set search_path = ''
as $$
  with recent as (
    select r.* from public.session_reports r where r.week >= (now() at time zone 'America/Los_Angeles')::date - 56
  ),
  slots as (
    select r.rink_id, r.dow, r.part, count(*)::integer as n,
      count(*) filter (where r.busy = 'quiet') as quiet, count(*) filter (where r.busy = 'busy') as mid, count(*) filter (where r.busy = 'packed') as packed,
      count(*) filter (where r.ice = 'fresh') as fresh, count(*) filter (where r.ice = 'fine') as fine, count(*) filter (where r.ice = 'rough') as rough
    from recent r group by r.rink_id, r.dow, r.part having count(*) >= 5
  )
  select s.rink_id, s.dow, s.part, s.n,
    case when s.quiet * 5 >= s.n * 3 then 'quiet' when s.packed * 5 >= s.n * 3 then 'packed' when s.mid * 5 >= s.n * 3 then 'busy' end,
    case when s.fresh * 5 >= s.n * 3 then 'fresh' when s.rough * 5 >= s.n * 3 then 'rough' when s.fine * 5 >= s.n * 3 then 'fine' end
  from slots s;
$$;

create or replace function public.xp_items(p_uid uuid)
returns setof public.xp_item
language sql
stable
security definer
set search_path = ''
as $$
  with prof as (
    select (p.created_at at time zone 'America/Los_Angeles')::date as start_day from public.profiles p where p.id = p_uid
  ),
  sess as (
    select s.id, s.date, s.minutes, s.checked_in, s.first_synced_at,
      (s.date >= (select start_day from prof)
        and s.first_synced_at is not null
        and s.first_synced_at < public.window_end(s.date)
        and s.date <= (s.first_synced_at at time zone 'America/Los_Angeles')::date + 1
        and not exists (select 1 from public.late_sessions l where l.user_id = p_uid and l.session_id = s.id)) as eligible
    from public.practice_sessions s where s.user_id = p_uid
  ),
  ent as (
    select e.session_id, e.skill_id, e.stars, coalesce(e.landed, 0) as landed,
      coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0) as tries,
      e.target_landed, e.target_of, e.target_stars
    from public.practice_entries e join sess s on s.id = e.session_id
    where e.user_id = p_uid
  ),
  per_skill as (
    select en.session_id, en.skill_id, max(en.stars) as stars, sum(en.landed) as landed, s.date, s.first_synced_at
    from ent en join sess s on s.id = en.session_id group by en.session_id, en.skill_id, s.date, s.first_synced_at
  ),
  hist as (
    select p.*, max(p.stars) over w as best_before
    from per_skill p
    window w as (partition by p.skill_id order by p.date, p.first_synced_at, p.session_id rows between unbounded preceding and 1 preceding)
  ),
  -- Every landing, from both places, keyed by the jump it is; the first per jump is the one that pays.
  landings as (
    select coalesce(public.jump_of(p.skill_id) || ':1', 'skill:' || p.skill_id) as key, p.first_synced_at as at, 0 as src, p.session_id as ref
    from per_skill p where p.landed > 0
    union all
    select r.jump || ':' || r.level, r.first_synced_at, 1, r.id
    from public.jump_results r where r.user_id = p_uid and r.outcome = 'landed' and r.jump <> 'other'
  ),
  first_landings as (
    select distinct on (l.key) l.key, l.src, l.ref from landings l order by l.key, l.at nulls last, l.src, l.ref
  ),
  bests as (
    select h.session_id,
      count(*) filter (where h.stars > 0 and coalesce(h.best_before, 0) > 0 and h.stars > h.best_before) as pbs,
      count(*) filter (where h.stars >= 4 and coalesce(h.best_before, 0) < 4) as solids
    from hist h group by h.session_id
  ),
  firsts as (
    select f.ref as session_id, count(*) as firsts from first_landings f where f.src = 0 group by f.ref
  ),
  lines as (
    select en.session_id,
      count(distinct en.skill_id) filter (where en.tries > 0 or en.stars > 0) as practiced,
      count(*) filter (where (en.target_of is not null and en.tries > 0 and en.landed >= en.target_landed and en.landed * en.target_of >= en.target_landed * en.tries)
                          or (en.target_stars is not null and en.stars > 0 and en.stars >= en.target_stars)) as targets,
      sum(en.landed) as landed, sum(en.tries) as tries
    from ent en group by en.session_id
  ),
  sx as (
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins,
      exists (select 1 from public.reported_sessions rs where rs.user_id = p_uid and rs.session_id = s.id) as reported,
      coalesce(l.practiced, 0) as practiced, coalesce(l.targets, 0) as targets, coalesce(b.pbs, 0) as pbs,
      coalesce(b.solids, 0) as solids, coalesce(f.firsts, 0) as firsts, coalesce(l.landed, 0) as landed, coalesce(l.tries, 0) as tries
    from sess s left join lines l on l.session_id = s.id left join bests b on b.session_id = s.id left join firsts f on f.session_id = s.id
  ),
  jx as (
    select r.id, (coalesce(r.filmed_at, r.saved_at) at time zone 'America/Los_Angeles')::date as day, r.first_synced_at,
      exists (select 1 from first_landings f where f.src = 1 and f.ref = r.id) as first
    from public.jump_results r where r.user_id = p_uid
  )
  select (sx.date, 'session', sx.id,
    round((20 + sx.mins + 5 * sx.practiced + 10 * sx.targets + 10 * sx.pbs + 25 * sx.solids + 50 * sx.firsts) * (case when sx.checked_in then 1.5 else 1 end))::integer
      + (case when sx.reported then 5 else 0 end),
    jsonb_build_object('minutes', sx.mins, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
      'firsts', sx.firsts, 'landed', sx.landed, 'tries', sx.tries, 'checked_in', sx.checked_in, 'reported', sx.reported),
    sx.eligible)::public.xp_item
  from sx
  union all
  select (jx.day, 'jump', jx.id, 5 + (case when jx.first then 50 else 0 end), jsonb_build_object('first_landed', jx.first),
    jx.day >= (select start_day from prof) and jx.first_synced_at is not null
      and jx.first_synced_at < public.window_end(jx.day)
      and jx.day <= (jx.first_synced_at at time zone 'America/Los_Angeles')::date + 1)::public.xp_item
  from jx
  union all
  select (t.first_visit, 'stamp', t.rink_id, 40, '{}'::jsonb, t.first_visit >= (select start_day from prof))::public.xp_item
  from public.rink_stamps t where t.user_id = p_uid;
$$;

revoke execute on function public.xp_items(uuid) from public, anon, authenticated;
revoke execute on function public.can_report(text) from public, anon;
grant execute on function public.can_report(text) to authenticated;
revoke execute on function public.report_session(text, text, text) from public, anon;
grant execute on function public.report_session(text, text, text) to authenticated;
revoke execute on function public.rink_reports() from public;
grant execute on function public.rink_reports() to anon, authenticated;
