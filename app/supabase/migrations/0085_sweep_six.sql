-- Fixes from the sixth sweep (2026-12-25). Run after 0084. Safe while the old pages are live, and safe to run twice.
-- 1. A coach's homework, cue cards and clip notes stay with the skater when the coach's account goes, without the coach's name, and so
--    does the XP that homework earned. What the skater couldn't see any more (a blocked coach, a closed account) doesn't come back.
-- 2. A session saved in time whose skills only arrive days later, because the signal dropped, keeps what its minutes earned. Those late
--    skills earn nothing. Adding skills later to a session that already had some still costs it its XP, as before, and so does moving
--    one out of it.
-- 3. The time to sharpen counts a session by when it ended, or else by when it was first saved. Fixing a note no longer moves its time
--    onto fresh blades.
-- 4. Raise the sharpening limit after an alert, and one more alert comes when the new limit is reached.
-- 5. Logging off ice work for a day before you joined says why it can't be logged.
-- 6. The list of fundraisers says whether a time of yours was approved, so the page can say "You came" only then.

-- ---------- 1. what a coach sent stays when the coach's account goes ----------
alter table public.homework alter column coach drop not null;
alter table public.homework drop constraint if exists homework_coach_fkey;
alter table public.homework add constraint homework_coach_fkey foreign key (coach) references auth.users (id) on delete set null;
alter table public.cue_cards alter column coach drop not null;
alter table public.cue_cards drop constraint if exists cue_cards_coach_fkey;
alter table public.cue_cards add constraint cue_cards_coach_fkey foreign key (coach) references auth.users (id) on delete set null;
alter table public.coach_clip_notes alter column coach drop not null;
alter table public.coach_clip_notes drop constraint if exists coach_clip_notes_coach_fkey;
alter table public.coach_clip_notes add constraint coach_clip_notes_coach_fkey foreign key (coach) references auth.users (id) on delete set null;
-- Homework the skater couldn't see any more when its coach's account went. It stays hidden, and what it earned stays.
alter table public.homework add column if not exists put_away boolean not null default false;

-- Just before an account goes, while the blocks and the closing are still there to read.
create or replace function public.on_coach_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  shut boolean := exists (select 1 from public.profiles p where p.id = old.id and p.closed_at is not null);
begin
  update public.homework h set put_away = true where h.coach = old.id and (shut or public.is_blocked_between(h.student, old.id));
  delete from public.cue_cards c where c.coach = old.id and (shut or public.is_blocked_between(c.student, old.id));
  delete from public.coach_clip_notes n where n.coach = old.id and (shut or public.is_blocked_between(n.student, old.id));
  return old;
end;
$$;
revoke execute on function public.on_coach_gone() from public, anon, authenticated;
create or replace trigger on_coach_gone before delete on auth.users for each row execute function public.on_coach_gone();

-- As in 0015 and after, with what a coach whose account is gone sent. "gone" says there is nobody left to name or report.
create or replace function public.my_coaching()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'coaches', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour,
        'sessions', s.sessions, 'skills', s.skills, 'landed', s.landed, 'homework', s.homework, 'notes', s.notes) order by p.username)
      from public.coach_links l join public.profiles p on p.id = l.coach
      join public.coach_shares s on s.student = me and s.coach = l.coach
      where l.student = me and public.linked_coach(l.coach, me)), '[]'::jsonb),
    'homework', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'coach', public.name_of(h.coach), 'gone', h.coach is null, 'skill', h.skill_id,
        'target_landed', h.target_landed, 'target_of', h.target_of, 'target_stars', h.target_stars, 'week', h.week, 'done', d.done_day) order by h.week desc, h.id)
      from public.homework h left join public.homework_done(me) d on d.id = h.id
      where h.student = me and not h.put_away and not public.is_blocked_between(me, h.coach)
        and (h.coach is null or exists (select 1 from public.profiles cp where cp.id = h.coach and cp.closed_at is null)) and h.week >= date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date - 28), '[]'::jsonb),
    'cues', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'coach', public.name_of(c.coach), 'gone', c.coach is null, 'cues', to_jsonb(c.cues), 'at', c.at) order by c.at desc)
      from (select * from public.cue_cards c where c.student = me and not public.is_blocked_between(me, c.coach)
        and (c.coach is null or exists (select 1 from public.profiles cp where cp.id = c.coach and cp.closed_at is null)) order by c.at desc limit 5) c), '[]'::jsonb));
end;
$$;

create or replace function public.my_clips()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'clips', coalesce((select jsonb_agg(public.clip_json(c, false) || jsonb_build_object('linked', public.clip_pair(c.coach, c.student))
        || case when exists (select 1 from public.profiles cp where cp.id = c.coach and cp.closed_at is null) then '{}'::jsonb else '{"note": null}'::jsonb end order by c.sent_at desc)
      from public.coach_clips c where c.student = auth.uid() and c.status = 'ready' and c.deletes_at > now()), '[]'::jsonb),
    -- Notes whose clip is gone stay with the skater.
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'coach', public.name_of(n.coach), 'gone', n.coach is null, 'jump', n.jump, 'level', n.level,
        'frame', n.frame, 'cues', to_jsonb(n.cues), 'drawing', n.drawing, 'pose', n.pose, 'answer', n.answer, 'at', n.at) order by n.at desc)
      from (select * from public.coach_clip_notes k where k.student = auth.uid() and k.clip_id is null
        and (k.coach is null or exists (select 1 from public.profiles cp where cp.id = k.coach and cp.closed_at is null)) order by k.at desc limit 20) n), '[]'::jsonb));
end;
$$;

create or replace function public.report_cue(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  perform public.ready_or_stop();
  select * into c from public.cue_cards where id = p_id and student = auth.uid();
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  -- Nobody is left to report. Never by the word a missing name shows as: that could be someone's username.
  if c.coach is null then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  return public.report_account(public.name_of(c.coach), 'other', left('Cue card: ' || array_to_string(c.cues, ' / '), 200), false);
end;
$$;

create or replace function public.report_clip_note(p_note bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  n record;
begin
  perform public.ready_or_stop();
  select * into n from public.coach_clip_notes k where k.id = p_note and k.student = auth.uid();
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  -- Nobody is left to report. Never by the word a missing name shows as: that could be someone's username.
  if n.coach is null then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  return public.report_account(public.name_of(n.coach), 'other', left('Note on a clip: ' || coalesce(nullif(array_to_string(n.cues, ' / '), ''), '(a drawing only)'), 200), false);
end;
$$;

-- As in 0080, but homework that was put away is not waited for: the skater can't see it, so they couldn't finish the week.
create or replace function public.claim_double(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := public.la_today();
  saturday date := date_trunc('month', today)::date + ((6 - extract(dow from date_trunc('month', today))::integer + 7) % 7);
  waiting text[];
  k text;
begin
  select array_agg(x.key order by x.day, x.key) into waiting from (
    select 'week:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD') as key, r.v::date as day from jsonb_array_elements_text(p_state -> 'ring_days') r(v)
    union all select 'level:' || l.level, l.day from public.level_days(p_state) l where l.level % 5 = 0
    union all select 'rink:' || i.ref, i.day from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'homework:' || to_char(h.week, 'YYYY-MM-DD'), max(i.day) from public.homework h left join unnest(p_items) i on i.kind = 'homework' and i.ref = h.id::text
      where h.student = p_uid and not h.put_away group by h.week having bool_and(i.ref is not null)
    union all select 'saturday:' || to_char(saturday, 'YYYY-MM'), saturday
      where exists (select 1 from public.profiles p where p.id = p_uid and (p.created_at at time zone 'America/Los_Angeles')::date <= saturday)
  ) x where x.day between today - 14 and today and not exists (select 1 from public.double_earned d where d.user_id = p_uid and d.key = x.key);
  if waiting is null then
    return;
  end if;
  -- One at a time, and beside use_fresh_ice and apply_change, which hold the same row.
  perform 1 from public.profiles p where p.id = p_uid for update;
  foreach k in array waiting loop
    exit when public.double_held(p_uid) >= 3 or public.double_this_week(p_uid) >= 3;
    insert into public.double_earned (user_id, key) values (p_uid, k) on conflict do nothing;
  end loop;
end;
$$;

-- ---------- 2. skills that arrive late, for a session that arrived in time ----------
-- Set here and never by a skater: a late skill is kept and shown like any other, and earns nothing.
alter table public.practice_entries add column if not exists late boolean not null default false;

create or replace function public.mark_late_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.late := old.late;
    return new;
  end if;
  -- Only for a session that would earn, and that has no skills but late ones. The skills of any other session (one from before the
  -- account, say) still count as what the skater could already do, so nothing old is paid as new.
  new.late := exists (
      select 1 from public.practice_sessions s join public.profiles p on p.id = s.user_id
      where s.user_id = new.user_id and s.id = new.session_id and now() >= public.window_end(s.date) and s.first_synced_at < public.window_end(s.date)
        and s.date >= (p.created_at at time zone 'America/Los_Angeles')::date
        and s.date <= (s.first_synced_at at time zone 'America/Los_Angeles')::date + 1
        and not exists (select 1 from public.late_sessions l where l.user_id = s.user_id and l.session_id = s.id))
    and not exists (select 1 from public.practice_entries e where e.user_id = new.user_id and e.session_id = new.session_id and not e.late);
  return new;
end;
$$;
revoke execute on function public.mark_late_entry() from public, anon, authenticated;
create or replace trigger entries_mark_late before insert or update on public.practice_entries for each row execute function public.mark_late_entry();

-- As in 0007, but a late skill earned nothing, so adding, changing or removing one costs the session nothing.
create or replace function public.flag_late_entries()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then
    return new;
  end if;
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if not r.late and exists (select 1 from public.practice_sessions s where s.user_id = r.user_id and s.id = r.session_id and now() >= public.window_end(s.date)) then
    insert into public.late_sessions (user_id, session_id) values (r.user_id, r.session_id) on conflict do nothing;
  end if;
  -- A skill moved out of an old session changes that session too. The app never does this.
  if tg_op = 'UPDATE' and new.session_id is distinct from old.session_id and not old.late
    and exists (select 1 from public.practice_sessions s where s.user_id = old.user_id and s.id = old.session_id and now() >= public.window_end(s.date)) then
    insert into public.late_sessions (user_id, session_id) values (old.user_id, old.session_id) on conflict do nothing;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- As before, without the late skills: every kind of XP, the badges, the seasons and the club's weeks are worked out from these.
create or replace function public.xp_items(p_uid uuid)
returns SETOF xp_item language sql stable security definer set search_path = '' as $$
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
    select e.session_id, e.skill_id, e.stars::integer as stars, coalesce(e.landed, 0)::integer as landed,
      (coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0))::integer as tries,
      e.target_landed::integer as target_landed, e.target_of::integer as target_of, e.target_stars::integer as target_stars
    from public.practice_entries e join sess s on s.id = e.session_id
    where e.user_id = p_uid and not e.late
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
      and not exists (select 1 from public.late_jumps lj where lj.user_id = p_uid and lj.jump_id = r.id) -- (second look, 2026-12-05)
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
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins, greatest(s.minutes, 0) as on_ice,
      exists (select 1 from public.reported_sessions rs where rs.user_id = p_uid and rs.session_id = s.id) as reported,
      coalesce(l.practiced, 0) as practiced, coalesce(l.targets, 0) as targets, coalesce(b.pbs, 0) as pbs,
      coalesce(b.solids, 0) as solids, coalesce(f.firsts, 0) as firsts, coalesce(l.landed, 0) as landed, coalesce(l.tries, 0) as tries
    from sess s left join lines l on l.session_id = s.id left join bests b on b.session_id = s.id left join firsts f on f.session_id = s.id
  ),
  jx as (
    -- (second look, 2026-12-05)
    select r.id, (coalesce(r.filmed_at, r.first_synced_at, r.saved_at) at time zone 'America/Los_Angeles')::date as day, r.first_synced_at,
      exists (select 1 from public.late_jumps lj where lj.user_id = p_uid and lj.jump_id = r.id) as late,
      exists (select 1 from first_landings f where f.src = 1 and f.ref = r.id) as first
    from public.jump_results r where r.user_id = p_uid
  )
  select (sx.date, 'session', sx.id,
    round((20 + sx.mins + 5 * sx.practiced + 10 * sx.targets + 10 * sx.pbs + 25 * sx.solids + 50 * sx.firsts) * (case when sx.checked_in then 1.5 else 1 end))::integer
      + (case when sx.reported then 5 else 0 end),
    jsonb_build_object('minutes', sx.mins, 'on_ice', sx.on_ice, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
      'firsts', sx.firsts, 'landed', sx.landed, 'tries', sx.tries, 'checked_in', sx.checked_in, 'reported', sx.reported),
    sx.eligible)::public.xp_item
  from sx
  union all
  select (jx.day, 'jump', jx.id, 5 + (case when jx.first then 50 else 0 end), jsonb_build_object('first_landed', jx.first),
    jx.day >= (select start_day from prof) and jx.first_synced_at is not null
      and jx.first_synced_at < public.window_end(jx.day)
      and jx.day <= (jx.first_synced_at at time zone 'America/Los_Angeles')::date + 1
      and not jx.late)::public.xp_item -- (second look, 2026-12-05)
  from jx
  union all
  select (t.first_visit, 'stamp', t.rink_id, 40, '{}'::jsonb, t.first_visit >= (select start_day from prof))::public.xp_item
  from public.rink_stamps t where t.user_id = p_uid
  union all
  select (e.day, 'event', e.what || ':' || e.ref, 40, jsonb_build_object('fund', e.fund, 'comp', e.comp), true)::public.xp_item
  from public.paid_visits(p_uid) e
  union all
  select (f.day, 'finish', f.year || ':' || f.term, 150, '{}'::jsonb, true)::public.xp_item
  from public.paid_finishes(p_uid) f
  union all
  select (o.day, 'page', o.page, 10, '{}'::jsonb, true)::public.xp_item
  from public.pages_opened o where o.user_id = p_uid;
$$;

create or replace function public.homework_met(p_student uuid, p_skip text)
returns TABLE(id bigint, done_day date) language sql stable security definer set search_path = '' as $$
  select h.id, min(i.day)
  from public.homework h
  join public.xp_items(p_student) i on i.kind = 'session' and i.eligible and i.day between h.week and h.week + 6
    and i.ref is distinct from p_skip
  join (select e.session_id, e.skill_id, e.stars::integer as stars, coalesce(e.landed, 0)::integer as landed,
          (coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0)
            + coalesce(e.popped, 0) + coalesce(e.fell, 0))::integer as tries
        from public.practice_entries e where e.user_id = p_student and not e.late) e on e.session_id = i.ref and e.skill_id = h.skill_id
  where h.student = p_student
    and (e.tries > 0 or e.stars > 0)
    and (h.target_landed is null or (e.tries > 0 and e.landed >= h.target_landed and e.landed * h.target_of >= h.target_landed * e.tries))
    and (h.target_stars is null or e.stars >= h.target_stars)
  group by h.id;
$$;

-- ---------- 3 and 4. the time to sharpen ----------
-- When a session was first saved: an edit moves saved_at, and one logged with no signal reaches the account hours later. Set here and
-- never by a skater. Sessions already here have none until their next change, which keeps the time from before it.
alter table public.practice_sessions add column if not exists first_saved_at timestamptz;

create or replace function public.stamp_row_facts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  here boolean := false;
begin
  if tg_table_name = 'practice_sessions' then
    here := new.rink_id is not null and exists (
      select 1 from public.checkins c join public.rinks k on k.id = c.rink_id
      where c.user_id = new.user_id and c.rink_id = new.rink_id and public.rink_day(c.at, k.time_zone) = new.date
        and c.at >= now() - interval '4 hours'); -- (second look, 2026-12-05)
  end if;
  if tg_op = 'INSERT' then
    new.first_synced_at := now();
    if tg_table_name = 'practice_sessions' then
      new.checked_in := here;
      new.first_saved_at := least(new.saved_at, now());
    end if;
  else
    new.first_synced_at := old.first_synced_at;
    if tg_table_name = 'practice_sessions' then
      new.first_saved_at := coalesce(old.first_saved_at, least(old.first_synced_at, old.saved_at));
      -- Worked out again only when the rink or the day changes; a session sent again unchanged keeps its flag.
      new.checked_in := case when (new.rink_id, new.date) is distinct from (old.rink_id, old.date) then here else old.checked_in end;
      -- A change to what earns, after the window: the session earns nothing from now on.
      if (new.minutes, new.date, new.rink_id) is distinct from (old.minutes, old.date, old.rink_id) and now() >= public.window_end(least(old.date, new.date)) then -- the earlier of the two days (sweep 08-a)
        insert into public.late_sessions (user_id, session_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
    -- A change to what a Jump Lab result earns, after its day's window: it earns nothing from now on (second look, 2026-12-05).
    if tg_table_name = 'jump_results' then
      if (new.jump, new.level, new.outcome, new.filmed_at) is distinct from (old.jump, old.level, old.outcome, old.filmed_at)
         and now() >= public.window_end(least(
               (coalesce(old.filmed_at, old.first_synced_at, old.saved_at) at time zone 'America/Los_Angeles')::date,
               (coalesce(new.filmed_at, new.first_synced_at, new.saved_at) at time zone 'America/Los_Angeles')::date)) then -- (sweep 08-d)
        insert into public.late_jumps (user_id, jump_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- As in 0030. A session with no end time counts from when it was first saved.
create or replace function public.blade_minutes(u uuid, p jsonb, sharps jsonb)
returns integer language sql stable security definer set search_path = '' as $$
  with c as (select public.blade_cut(p, sharps) as cut)
  select ((c.cut ->> 'base')::integer + coalesce((
    select sum(ps.minutes) from public.practice_sessions ps
    where ps.user_id = u and ps.skates_id = p ->> 'id' and ps.minutes > 0
      and (ps.date > (c.cut ->> 'day')::date
        or (ps.date = (c.cut ->> 'day')::date and coalesce(ps.ended_at, ps.first_saved_at, least(ps.first_synced_at, ps.saved_at)) > (c.cut ->> 'at')::timestamptz))), 0))::integer
  from c;
$$;

create or replace trigger sharpen_after_session after insert or update of minutes, date, skates_id, saved_at, ended_at on public.practice_sessions
  for each row execute function public.sharpen_after_session();

-- The most skated past a limit so far on this sharpening: only a limit above that rings again, so raising it to a number already
-- passed is quiet, as on the page.
alter table public.sharpen_alerts add column if not exists seen integer;
-- As in 0030, and a limit raised above what has been skated so far rings once more when it's reached.
create or replace function public.sharpen_check(u uuid, only_pair text DEFAULT NULL::text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  rec public.skates;
  p jsonb;
  m integer;
begin
  select * into rec from public.skates k where k.user_id = u;
  if not found then
    return;
  end if;
  for p in select x from jsonb_array_elements(rec.pairs) x where only_pair is null or x ->> 'id' = only_pair loop
    m := public.blade_minutes(u, p, rec.sharpenings);
    if m >= (p ->> 'limitMin')::integer then
      insert into public.sharpen_alerts as a (user_id, pair_id, cut_at, minutes)
        values (u, p ->> 'id', (public.blade_cut(p, rec.sharpenings) ->> 'at')::timestamptz, least(m, 100000))
        on conflict (user_id, pair_id, cut_at) do update set seen = greatest(a.seen, a.minutes, excluded.minutes),
          minutes = case when (p ->> 'limitMin')::integer > coalesce(a.seen, a.minutes) then excluded.minutes else a.minutes end,
          at = case when (p ->> 'limitMin')::integer > coalesce(a.seen, a.minutes) then now() else a.at end,
          pushed_at = case when (p ->> 'limitMin')::integer > coalesce(a.seen, a.minutes) then null else a.pushed_at end
          where excluded.minutes > coalesce(a.seen, a.minutes);
    end if;
  end loop;
  -- At most 30 kept for each skater: the oldest go.
  delete from public.sharpen_alerts a where a.user_id = u and a.id not in (
    select b.id from public.sharpen_alerts b where b.user_id = u order by b.at desc, b.id desc limit 30);
exception when others then
  raise warning 'sharpen_check skipped: %', sqlstate;
  return;
end;
$$;

-- ---------- 5. off ice work before you joined ----------
create or replace function public.log_off_ice(p_day date, p_kind text, p_minutes integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  start_day date;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('office:' || uid::text, 0));
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = uid;
  if coalesce(p_kind, '') not in ('stretching', 'strength', 'jumps', 'balance', 'cardio', 'rest') then
    return jsonb_build_object('ok', false, 'why', 'Choose what kind of work it was.');
  end if;
  if p_day is null or p_day < today - 2 or p_day > today + 1 then
    return jsonb_build_object('ok', false, 'why', 'Off ice work can be logged for today or the 2 days before.');
  end if;
  if p_day < start_day then
    return jsonb_build_object('ok', false, 'why', 'Off ice work counts from the day you joined.');
  end if;
  if p_minutes is null or p_minutes > 300 or p_minutes < (case when p_kind = 'rest' then 0 else 1 end) then
    return jsonb_build_object('ok', false, 'why', 'Minutes are 1 to 300.');
  end if;
  if (select count(*) from public.office_logs o where o.user_id = uid and o.day = p_day) >= 6 then
    return jsonb_build_object('ok', false, 'why', 'You can log off ice work up to 6 times a day.');
  end if;
  if p_kind = 'rest' and exists (select 1 from public.office_logs o where o.user_id = uid and o.day = p_day and o.kind = 'rest') then
    return jsonb_build_object('ok', false, 'why', 'That day is already a rest day.');
  end if;
  insert into public.office_logs (user_id, day, kind, minutes) values (uid, p_day, p_kind, case when p_kind = 'rest' then 0 else p_minutes end);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- 6. who came to a fundraiser ----------
create or replace function public.club_fundraisers_list(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_run', public.is_board(p_club), 'list', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'place', f.place, 'day', f.day, 'from', f.starts, 'until', f.ends, 'each', f.each,
      'my_from', (select min(f.starts + make_interval(mins => f.each * p.slot)) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid()),
      'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', f.day < today,
      'mine', (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid()),
      'came', exists (select 1 from public.club_hours h where h.fundraiser_id = f.id and h.user_id = auth.uid() and h.state = 'yes'),
      'times', case when f.day >= today then (select jsonb_agg(jsonb_build_object('n', s, 'from', f.starts + make_interval(mins => f.each * s), 'started', public.slot_from(f, s) <= now(),
          'open', greatest(0, f.people - (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s)),
          'mine', exists (select 1 from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s and p.user_id = auth.uid())) order by s)
        from generate_series(0, public.slots_in(f) - 1) s) end) order by f.day, f.starts, f.id)
    from public.club_fundraisers f where f.club_id = p_club and f.day >= today - 60), '[]'::jsonb));
end;
$$;
