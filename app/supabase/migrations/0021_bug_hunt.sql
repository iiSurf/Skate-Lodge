-- Bug hunt, second pass (2026-12-04): the database's part of the fixes. Each function is copied from the migration that
-- last defined it, with only the marked lines changed, so everything else stays as the tests already check it. The ids
-- (SOC-1 and so on) are the bug hunt's tally in LOG.md.
--
-- Clubs and coaching
--   SOC-1   A club invite works only while its maker could still make it: a member, not paused, in a role that may invite
--           that way. Leaving or being removed deletes the member's unused invites.
--   SOC-11  Clubmates may ask a skater of 13 to 17 to be friends; an adult's "friends of friends" means only that.
--   SOC-12  The Club page shows the newest club request, and nothing once it is approved.
--   SOC-17  Homework and cue cards from a coach the student has blocked aren't shown.
--   SOC-19  The owner's review list is sorted before it is cut to 200.
-- Homework
--   PR-4    Homework counts as done only by a line with tries or stars, and "land 6 of 10" by the same rule as the plan.
--   PR-5    A jump takes "land some of some", any other skill takes stars: give_homework refuses the other way round.
-- XP, badges and the inbox
--   GAME-2, GAME-3, PR-3  The kiss and cry's "added" is the total with the session minus the total without it, worked out
--           by the same replay: so a Fresh Ice day, a goal ring closed on another day, and homework the session met all
--           count as the total counts them. The ring "closed" only when this session took the week to its goal.
--   GAME-4  Time badges and the week's time on the ice count the whole session (XP still counts up to 120 minutes).
--   GAME-5  Streak badges show weeks so far against 2 or 4.
--   GAME-7  Two new rinks on one day get no number in the inbox (the order isn't kept).
--   GAME-8  Past level 20 the inbox doesn't send the skater to rewards that don't exist.
--   GAME-9  Changing the title doesn't fail on a colour that wasn't touched.
--   New     XP stopped for a skater with a large try count on a line with a target: two small numbers multiplied past
--           the smallest number type's limit. Now counted as ordinary integers.
-- The account download
--   AC-12   "Download everything" holds the reports this skater sent that are still open, as the privacy page says: the
--           accounts reported and the schedule changes marked "This is wrong". Session reports were in it already.
-- Shared schedules
--   ICE-4   Undo is refused while schedule changes are switched off, as every other change is.
--   SRV-3   A session that has passed can't be moved, as it can't be cancelled.
--   SRV-4   A move into a slot another change filled while it waited is turned down, as an add already is.

-- ---------- clubs ----------

-- SOC-1 (and SOC-14: the answer names the club's id, so the page opens the club just joined).
create or replace function public.use_club_invite(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  inv record;
  maker_role text;
  rank_of jsonb := '{"skater": 1, "coach": 2, "admin": 3}';
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select i.*, c.name into inv from public.club_invites i join public.clubs c on c.id = i.club_id
    where i.code = upper(trim(coalesce(p_code, ''))) and i.used_at is null and i.expires_at > now() and c.status = 'approved'
    for update of i;
  if not found or inv.made_by = me or public.is_blocked_between(me, inv.made_by) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  -- The maker's role now, not when the invite was made: removed, left or paused, and the invite is no good.
  select m.role into maker_role from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
    where m.club_id = inv.club_id and m.user_id = inv.made_by;
  if maker_role is null or maker_role = 'skater' or (maker_role = 'coach' and inv.role <> 'skater') then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  update public.club_invites set used_at = now(), used_by = me where code = inv.code;
  insert into public.club_members (club_id, user_id, role) values (inv.club_id, me, inv.role)
    on conflict (club_id, user_id) do update set role = case
      when (rank_of ->> excluded.role)::int > (rank_of ->> public.club_members.role)::int then excluded.role else public.club_members.role end;
  -- Only a coach's skater invite links a student; an admin's invite just adds a member.
  if inv.role = 'skater' and maker_role = 'coach' then
    insert into public.coach_links (coach, student, club_id) values (inv.made_by, me, inv.club_id) on conflict do nothing;
    insert into public.coach_shares (student, coach) values (me, inv.made_by) on conflict do nothing;
  end if;
  insert into public.club_history (club_id, actor, action)
    values (inv.club_id, public.name_of(me), 'joined as ' || inv.role || ', invited by ' || public.name_of(inv.made_by));
  return jsonb_build_object('ok', true, 'club', inv.name, 'id', inv.club_id, 'role', inv.role,
    'coach', case when inv.role = 'skater' and maker_role = 'coach' then public.name_of(inv.made_by) end);
end;
$$;

-- Unused invites go with a member who leaves or is removed (SOC-1).
create or replace function public.leave_club(p_club bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if public.my_role(p_club) is null then
    return jsonb_build_object('ok', false);
  end if;
  perform public.club_log(p_club, 'left the club');
  perform public.unlink_in_club(p_club, auth.uid());
  -- Unused invites go with their maker (bug hunt SOC-1).
  delete from public.club_invites i where i.club_id = p_club and i.made_by = auth.uid() and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.remove_member(p_club bigint, p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
begin
  perform public.ready_or_stop();
  if public.my_role(p_club) is distinct from 'admin' or other is null or other = auth.uid()
     or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = other) then
    return jsonb_build_object('ok', false);
  end if;
  perform public.unlink_in_club(p_club, other);
  delete from public.club_invites i where i.club_id = p_club and i.made_by = other and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = other;
  perform public.club_log(p_club, 'removed ' || public.name_of(other));
  return jsonb_build_object('ok', true);
end;
$$;

-- SOC-12
create or replace function public.my_clubs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role) order by c.name)
      from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid() and c.status = 'approved'), '[]'::jsonb),
    'asked', (select case when c.status in ('pending', 'declined') then jsonb_build_object('name', c.name, 'status', c.status) end
      from public.clubs c where c.asked_by = auth.uid() order by c.asked_at desc limit 1));
end;
$$;

-- SOC-11
create or replace function public.may_ask(asker uuid, target uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  near boolean;
begin
  select p.who_may_ask, p.age_band, p.closed_at into t from public.profiles p where p.id = target;
  if not found or t.closed_at is not null or public.is_blocked_between(asker, target) then
    return false;
  end if;
  if t.who_may_ask = 'nobody' then
    return false;
  end if;
  if t.who_may_ask = 'fof' or t.age_band = '13-17' then
    near := public.friends_of_friends(asker, target) or (t.age_band = '13-17' and exists (
      select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id
        join public.clubs c on c.id = a.club_id and c.status = 'approved'
      where a.user_id = asker and b.user_id = target));
    return near;
  end if;
  return true;
end;
$$;

-- SOC-17
create or replace function public.my_coaching()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
    'homework', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'coach', public.name_of(h.coach), 'skill', h.skill_id,
        'target_landed', h.target_landed, 'target_of', h.target_of, 'target_stars', h.target_stars, 'week', h.week, 'done', d.done_day) order by h.week desc, h.id)
      from public.homework h left join public.homework_done(me) d on d.id = h.id
      where h.student = me and not public.is_blocked_between(me, h.coach) and h.week >= date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date - 28), '[]'::jsonb),
    'cues', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'coach', public.name_of(c.coach), 'cues', to_jsonb(c.cues), 'at', c.at) order by c.at desc)
      from (select * from public.cue_cards c where c.student = me and not public.is_blocked_between(me, c.coach) order by c.at desc limit 5) c), '[]'::jsonb));
end;
$$;

-- SOC-19
create or replace function public.review_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return jsonb_build_object(
    'accounts', coalesce((
      select jsonb_agg(a order by (a ->> 'skaters')::int >= 3 desc, a ->> 'newest' desc nulls last)
      from (
        select jsonb_build_object(
          -- Times, not dates: the page shows them on the phone's own calendar (a date here would be UTC's).
          'username', p.username, 'age_band', p.age_band, 'since', p.created_at, 'colour', p.avatar_colour,
          'paused', p.closed_at, 'deleted_on', p.closed_at + interval '30 days',
          'skaters', (select count(*) from public.account_reports r where r.reported = p.id),
          'reasons', coalesce((select jsonb_object_agg(x.reason, x.n) from (select r.reason, count(*) n from public.account_reports r where r.reported = p.id group by r.reason) x), '{}'::jsonb),
          'notes', coalesce((select jsonb_agg(r.note order by r.at desc) from public.account_reports r where r.reported = p.id and r.note is not null), '[]'::jsonb),
          'first', (select min(r.at) from public.account_reports r where r.reported = p.id),
          'newest', (select max(r.at) from public.account_reports r where r.reported = p.id)) a
        from public.profiles p
        where p.closed_at is not null or exists (select 1 from public.account_reports r where r.reported = p.id)
        order by (select count(*) from public.account_reports r where r.reported = p.id) >= 3 desc,
          (select max(r.at) from public.account_reports r where r.reported = p.id) desc nulls last, p.closed_at desc nulls last
        limit 200) s), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(jsonb_build_object('at', o.at, 'action', o.action, 'username', o.username) order by o.at desc)
                      from (select * from public.owner_actions order by at desc limit 50) o), '[]'::jsonb));
end;
$$;

-- ---------- homework ----------

-- The jumps on the skill lists (public/data/skills, cat "jumps"). tests/sql-lists.test.js checks this list against them.
create function public.is_jump_skill(p_skill text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_skill = any (array[
    'basic-1.two-foot-hop',
    'basic-5.side-toe-hop',
    'basic-6.bunny-hop',
    'pre-free-skate.waltz-jump',
    'free-skate-1.half-flip',
    'free-skate-1.toe-loop',
    'free-skate-1.bonus-jump-options',
    'free-skate-2.half-lutz',
    'free-skate-2.salchow',
    'free-skate-3.loop-jump',
    'free-skate-3.waltz-toe-or-sal-toe',
    'free-skate-4.half-loop',
    'free-skate-4.flip',
    'free-skate-4.split-stag-leaf',
    'free-skate-5.waltz-loop-combo',
    'free-skate-5.lutz',
    'free-skate-5.loop-loop',
    'free-skate-6.waltz-half-loop-sal-sequence',
    'free-skate-6.beginning-axel']);
$$;

-- When each of a student's homework lines was first met, leaving out one session (or none). my_progress asks what the
-- total would be without the session just saved; homework_done is this with none left out. PR-4: a line met it only with
-- tries or stars in it (a note alone isn't practice), and "land 6 of 10" only by the plan's rule: at least 6 landed and at
-- least 6 in every 10 tries.
create function public.homework_met(p_student uuid, p_skip text)
returns table (id bigint, done_day date)
language sql
stable
security definer
set search_path = ''
as $$
  select h.id, min(i.day)
  from public.homework h
  join public.xp_items(p_student) i on i.kind = 'session' and i.eligible and i.day between h.week and h.week + 6
    and i.ref is distinct from p_skip
  join (select e.session_id, e.skill_id, e.stars::integer as stars, coalesce(e.landed, 0)::integer as landed,
          (coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0)
            + coalesce(e.popped, 0) + coalesce(e.fell, 0))::integer as tries
        from public.practice_entries e where e.user_id = p_student) e on e.session_id = i.ref and e.skill_id = h.skill_id
  where h.student = p_student
    and (e.tries > 0 or e.stars > 0)
    and (h.target_landed is null or (e.tries > 0 and e.landed >= h.target_landed and e.landed * h.target_of >= h.target_landed * e.tries))
    and (h.target_stars is null or e.stars >= h.target_stars)
  group by h.id;
$$;

create or replace function public.homework_done(p_student uuid)
returns table (id bigint, done_day date)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.done_day from public.homework_met(p_student, null) m;
$$;

-- PR-5
create or replace function public.give_homework(p_student text, p_skill text, p_target_landed integer, p_target_of integer, p_target_stars integer, p_week date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  st uuid := public.account_of(p_student);
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  v_club bigint;
begin
  perform public.ready_or_stop();
  if st is null or not public.linked_coach(me, st) then
    return jsonb_build_object('ok', false, 'why', 'Not your student.');
  end if;
  if p_week is null or p_week not in (this_week, this_week + 7) or char_length(coalesce(p_skill, '')) not between 1 and 120
     or (p_target_landed is null) <> (p_target_of is null) or (p_target_landed is not null and p_target_stars is not null)
     or p_target_landed not between 1 and 99 or p_target_of not between 1 and 99 or p_target_landed > p_target_of
     or p_target_stars not between 1 and 5 then
    return jsonb_build_object('ok', false, 'why', 'That homework isn''t complete.');
  end if;
  -- A jump's log line has tries and no stars, any other skill's has stars and no tries (bug hunt PR-5).
  if (p_target_landed is not null and not public.is_jump_skill(p_skill)) or (p_target_stars is not null and public.is_jump_skill(p_skill)) then
    return jsonb_build_object('ok', false, 'why', 'That target can''t be logged for this skill. Jumps take "land some of some", other skills take stars.');
  end if;
  if (select count(*) from public.homework h where h.student = st and h.coach = me and h.week >= this_week) >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s 10 lines already for these two weeks.');
  end if;
  if not public.safety_try('homework', 60) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for today.');
  end if;
  insert into public.homework (coach, student, skill_id, target_landed, target_of, target_stars, week)
    values (me, st, p_skill, p_target_landed, p_target_of, p_target_stars, p_week);
  select l.club_id into v_club from public.coach_links l where l.coach = me and l.student = st;
  perform public.club_log(v_club, 'gave homework to ' || public.name_of(st));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- XP, badges and the inbox ----------

-- GAME-4: each session's whole time on the ice as parts.on_ice (parts.minutes stays the XP's, up to 120). New: the counts
-- in ent are integers, so a large try count on a line with a target can't overflow.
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
    select e.session_id, e.skill_id, e.stars::integer as stars, coalesce(e.landed, 0)::integer as landed,
      (coalesce(e.landed, 0) + coalesce(e.two_footed, 0) + coalesce(e.stepped_out, 0) + coalesce(e.under_rotated, 0) + coalesce(e.popped, 0) + coalesce(e.fell, 0))::integer as tries,
      e.target_landed::integer as target_landed, e.target_of::integer as target_of, e.target_stars::integer as target_stars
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
    select s.id, s.date, s.eligible, s.checked_in, least(greatest(s.minutes, 0), 120) as mins, greatest(s.minutes, 0) as on_ice,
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
    jsonb_build_object('minutes', sx.mins, 'on_ice', sx.on_ice, 'practiced', sx.practiced, 'targets', sx.targets, 'pbs', sx.pbs, 'solids', sx.solids,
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

-- GAME-4: the week's time on the ice is the whole time.
create or replace function public.progress_state(p_uid uuid, p_items public.xp_item[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  cap constant integer := 300;
  start_day date;
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  w record;
  d record;
  goal_now integer;
  ring_days date[] := '{}';
  closers text[] := '{}';
  streak integer := 0;
  best integer := 0;
  marks jsonb := '{}'::jsonb;
  freezes integer := 2;
  met_run integer := 0;
  total integer := 0;
  today_xp integer := 0;
  lvl integer := 1;
  rest integer;
  cost integer;
  weeks jsonb := '{}'::jsonb;
  days jsonb := '[]'::jsonb;
  counts jsonb := '{}'::jsonb;
  fresh date[];
begin
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = p_uid;
  if start_day is null then
    return null;
  end if;
  -- Fresh Ice days (0017): that day's practice counts twice, up to 600.
  fresh := array(select f.day from public.fresh_ice_days f where f.user_id = p_uid);

  for w in
    with wk as (select w0::date as wk,
                       coalesce((select g.goal from public.weekly_goals g where g.user_id = p_uid and g.from_week <= w0::date order by g.from_week desc limit 1), 3) as goal
                from generate_series(date_trunc('week', start_day)::date, this_week, interval '7 days') w0),
         ice_days as (select distinct i.day from unnest(p_items) i where i.kind = 'session' and i.eligible),
         office as (
           select o.day, bool_and(o.kind = 'rest') as rest_only
           from public.office_logs o where o.user_id = p_uid and o.day >= start_day group by o.day
         ),
         office_units as (
           -- One a day. A rest day on a day with an ice session adds nothing. Rest days count only up to one less than the
           -- week's goal, and at most two, so the ring never closes on rest alone (the review of 2026-11-30).
           select x.day, 'office:' || to_char(x.day, 'YYYY-MM-DD') as ref from (
             select o.*, row_number() over (partition by date_trunc('week', o.day), o.rest_only order by o.day) as rn
             from office o where not (o.rest_only and o.day in (select k.day from ice_days k))) x
           join wk on wk.wk = date_trunc('week', x.day)::date
           where not x.rest_only or x.rn <= least(2, wk.goal - 1)
         ),
         units as (
           select i.day, 'session:' || i.ref as ref, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer as minutes, 1 as ice from unnest(p_items) i where i.kind = 'session' and i.eligible
           union all select u.day, u.ref, 0, 0 from office_units u
         ),
         c as (select date_trunc('week', u.day)::date as wk, array_agg(u.day order by u.day, u.ref) as days, array_agg(u.ref order by u.day, u.ref) as refs,
                      sum(u.minutes) as minutes, sum(u.ice) as ice
               from units u group by 1)
    select wk.wk, coalesce(cardinality(c.days), 0) as n, coalesce(c.ice, 0) as ice, coalesce(c.minutes, 0) as minutes, c.days, c.refs, wk.goal
    from wk left join c on c.wk = wk.wk order by wk.wk
  loop
    if w.n >= w.goal then
      streak := streak + 1;
      met_run := met_run + 1;
      ring_days := ring_days || w.days[w.goal];
      closers := closers || w.refs[w.goal];
      if met_run % 4 = 0 and freezes < 2 then freezes := freezes + 1; end if;
      if streak > best then
        best := streak;
        if best in (2, 4, 8) and not marks ? best::text then marks := marks || jsonb_build_object(best::text, w.days[w.goal]); end if;
      end if;
    elsif w.wk < this_week then
      if streak > 0 and freezes > 0 then
        freezes := freezes - 1;
      else
        streak := 0;
      end if;
      met_run := 0;
    end if;
    if w.wk = this_week then goal_now := w.goal; end if;
    counts := counts || jsonb_build_object(w.wk::text, jsonb_build_array(w.n, w.goal));
    if w.wk >= this_week - 7 then
      weeks := weeks || jsonb_build_object(case when w.wk = this_week then 'week' else 'last_week' end,
        jsonb_build_object('start', w.wk, 'sessions', w.ice, 'off_ice', w.n - w.ice, 'minutes', w.minutes, 'goal', w.goal, 'met', w.n >= w.goal, 'xp', 0));
    end if;
  end loop;

  for d in
    select x.day, (case when x.day = any(fresh) then least(2 * cap, 2 * sum(x.xp)) else least(cap, sum(x.xp)) end)::integer as xp
    from (select i.day, i.xp from unnest(p_items) i where i.eligible
          union all select r, 30 from unnest(ring_days) r) x
    group by x.day order by x.day
  loop
    total := total + d.xp;
    days := days || jsonb_build_array(jsonb_build_object('day', d.day, 'xp', d.xp));
    if d.day = today then today_xp := d.xp; end if;
    if weeks ? 'week' and d.day >= this_week then
      weeks := jsonb_set(weeks, '{week,xp}', to_jsonb((weeks #>> '{week,xp}')::integer + d.xp));
    elsif weeks ? 'last_week' and d.day >= this_week - 7 and d.day < this_week then
      weeks := jsonb_set(weeks, '{last_week,xp}', to_jsonb((weeks #>> '{last_week,xp}')::integer + d.xp));
    end if;
  end loop;

  rest := total;
  loop
    cost := 100 + 50 * (lvl - 1);
    exit when rest < cost;
    rest := rest - cost;
    lvl := lvl + 1;
  end loop;

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1), 'today', today_xp, 'cap', case when today = any(fresh) then 2 * cap else cap end, 'fresh_today', today = any(fresh),
    'goal', coalesce(goal_now, 3), 'streak', streak, 'best', best, 'marks', marks, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week',
    'ring_days', to_jsonb(ring_days), 'closers', to_jsonb(closers), 'days', days, 'counts', counts);
end;
$$;

-- GAME-2, GAME-3, PR-3. What it returns is as before, with four more things about the session: cap (that day's limit),
-- today (whether the session is today's), fresh (a Fresh Ice day) and homework (lines this session met, 15 XP each).
create or replace function public.my_progress(p_session text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cap constant integer := 300;
  items public.xp_item[];
  without_items public.xp_item[];
  st jsonb;
  st0 jsonb;
  s public.xp_item;
  wk text;
  day_cap integer;
  raw integer;
  hw integer;
  sess jsonb := null;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  items := public.all_items(uid);
  st := public.progress_state(uid, items);
  if p_session is not null then
    select i.* into s from unnest(items) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      -- Everything as it would be without this session: its own item gone, and the homework worked out without it.
      without_items := array(select i from unnest(items) i where i.kind not in ('session', 'homework') or (i.kind = 'session' and i.ref <> s.ref))
        || array(select (d.done_day, 'homework', d.id::text, 15, jsonb_build_object('skill', h.skill_id), true)::public.xp_item
                 from public.homework_met(uid, s.ref) d join public.homework h on h.id = d.id);
      st0 := public.progress_state(uid, without_items);
      hw := (select count(*) from unnest(items) i where i.kind = 'homework') - (select count(*) from unnest(without_items) i where i.kind = 'homework');
      wk := date_trunc('week', s.day)::date::text;
      day_cap := case when exists (select 1 from public.fresh_ice_days f where f.user_id = uid and f.day = s.day) then 2 * cap else cap end;
      select coalesce(sum(x.xp), 0)::integer * (day_cap / cap) into raw
      from (select i.xp from unnest(items) i where i.eligible and i.day = s.day
            union all select 30 from jsonb_array_elements_text(st -> 'ring_days') r(v) where r.v::date = s.day) x;
      sess := jsonb_build_object('xp', s.xp, 'eligible', s.eligible, 'parts', s.parts, 'day', s.day,
        'added', case when s.eligible then greatest(0, (st ->> 'total')::integer - coalesce((st0 ->> 'total')::integer, 0)) else 0 end,
        'capped', s.eligible and raw > day_cap,
        'cap', day_cap, 'today', s.day = (now() at time zone 'America/Los_Angeles')::date, 'fresh', day_cap > cap,
        'homework', case when s.eligible then greatest(0, hw) else 0 end,
        'ring_closed', s.eligible
          and coalesce((st -> 'counts' -> wk ->> 0)::integer >= (st -> 'counts' -> wk ->> 1)::integer, false)
          and coalesce((st0 -> 'counts' -> wk ->> 0)::integer < (st0 -> 'counts' -> wk ->> 1)::integer, false));
    end if;
  end if;
  return (st - 'ring_days' - 'closers' - 'days' - 'marks' - 'best' - 'counts') || jsonb_build_object('session', sess);
end;
$$;

-- GAME-4, GAME-5
create or replace function public.badges_for(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with start as (select (p.created_at at time zone 'America/Los_Angeles')::date as d from public.profiles p where p.id = p_uid),
  ev(metric, day, amount) as (
    select 'sessions', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'minutes', i.day, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'long90', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer >= 90
    union all select 'landed', i.day, (i.parts ->> 'landed')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, (i.parts ->> 'firsts')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible and (i.parts ->> 'first_landed')::boolean
    union all select 'solids', i.day, (i.parts ->> 'solids')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'pbs', i.day, (i.parts ->> 'pbs')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'jumplab', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible
    union all select 'stamps', i.day, 1 from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'reports', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce((i.parts ->> 'reported')::boolean, false)
    union all select 'challenges', i.day, 1 from unnest(p_items) i where i.kind = 'challenge'
    union all select 'office', o.day, 1 from public.office_logs o, start where o.user_id = p_uid and o.kind <> 'rest' and o.day >= start.d
    union all select 'keeper', (c.live_at at time zone 'America/Los_Angeles')::date, 1 from public.session_changes c
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong' and c.how in ('skaters', 'coach')
    union all select 'streak' || m.key, m.value::date, m.key::integer from jsonb_each_text(coalesce(p_state -> 'marks', '{}'::jsonb)) m
  ),
  daily as (select e.metric, e.day, sum(e.amount) as amount from ev e where e.amount > 0 group by e.metric, e.day),
  cum as (select d.metric, d.day, sum(d.amount) over (partition by d.metric order by d.day rows unbounded preceding) as total from daily d),
  defs(n, id, grp, name, text, metric, goal) as (values
    (1, 'first-session', 'On the ice', 'First session', 'Save your first session.', 'sessions', 1),
    (2, 'sessions-5', 'On the ice', 'Getting regular', 'Save 5 sessions.', 'sessions', 5),
    (3, 'sessions-10', 'On the ice', 'Ten sessions', 'Save 10 sessions.', 'sessions', 10),
    (4, 'sessions-25', 'On the ice', 'Twenty-five sessions', 'Save 25 sessions.', 'sessions', 25),
    (5, 'hour-1', 'On the ice', 'First hour', 'Spend an hour on the ice, all sessions together.', 'minutes', 60),
    (6, 'hours-10', 'On the ice', 'Ten hours', 'Spend 10 hours on the ice.', 'minutes', 600),
    (7, 'marathon', 'On the ice', 'Marathon', 'Spend 26.2 hours on the ice, a marathon''s worth.', 'minutes', 1572),
    (8, 'long-90', 'On the ice', 'Long haul', 'Spend 90 minutes on the ice in one session.', 'long90', 1),
    (9, 'first-landed', 'Jumps and skills', 'First landed', 'Land a jump for the first time.', 'firsts', 1),
    (10, 'landed-10', 'Jumps and skills', 'Ten landed', 'Land 10 jumps.', 'landed', 10),
    (11, 'landed-100', 'Jumps and skills', 'Hundred landed', 'Land 100 jumps.', 'landed', 100),
    (12, 'solid-1', 'Jumps and skills', 'Now Solid', 'Rate a skill Solid (4 stars) for the first time.', 'solids', 1),
    (13, 'solid-5', 'Jumps and skills', 'Five Solid', 'Get 5 different skills to Solid.', 'solids', 5),
    (14, 'pb-10', 'Jumps and skills', 'Climber', 'Beat your best rating 10 times.', 'pbs', 10),
    (15, 'lab-1', 'Jumps and skills', 'In the lab', 'Save a jump in Jump Lab.', 'jumplab', 1),
    (16, 'lab-10', 'Jumps and skills', 'Lab regular', 'Save 10 jumps in Jump Lab.', 'jumplab', 10),
    (17, 'stamp-1', 'Rinks and habits', 'First stamp', 'Check in at a rink.', 'stamps', 1),
    (18, 'rinks-5', 'Rinks and habits', 'Rink hopper', 'Skate at 5 different rinks.', 'stamps', 5),
    (19, 'report-5', 'Rinks and habits', 'Helping hand', 'Report on 5 sessions for other skaters.', 'reports', 5),
    (20, 'office-1', 'Rinks and habits', 'Off-ice', 'Log off-ice work.', 'office', 1),
    (21, 'office-10', 'Rinks and habits', 'Off-ice regular', 'Log off-ice work 10 times.', 'office', 10),
    (22, 'streak-2', 'Rinks and habits', 'Two weeks running', 'Close your goal ring 2 weeks in a row.', 'streak2', 2),
    (23, 'streak-4', 'Rinks and habits', 'A month of habit', 'Close your goal ring 4 weeks in a row.', 'streak4', 4),
    (24, 'challenge-5', 'Rinks and habits', 'Challenge accepted', 'Finish 5 weekly challenges.', 'challenges', 5),
    (25, 'keeper-1', 'Rinks and habits', 'Rink Keeper', 'A schedule change of yours went live.', 'keeper', 1),
    (26, 'keeper-10', 'Rinks and habits', 'Rink Keeper 10', '10 schedule changes of yours went live.', 'keeper', 10),
    (27, 'keeper-50', 'Rinks and habits', 'Rink Keeper 50', '50 schedule changes of yours went live.', 'keeper', 50))
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'group', f.grp, 'name', f.name, 'text', f.text, 'goal', f.goal,
      'progress', least(f.goal, case when f.metric in ('streak2', 'streak4') then coalesce((p_state ->> 'best')::integer, 0)
        else coalesce((select max(c.total) from cum c where c.metric = f.metric), 0) end),
      'earned', (select min(c.day) from cum c where c.metric = f.metric and c.total >= f.goal)) order by f.n), '[]'::jsonb)
  from defs f;
$$;

-- GAME-7, GAME-8
create or replace function public.inbox_items(p_uid uuid)
returns table (key text, kind text, title text, detail text, day date)
language plpgsql
stable
set search_path = ''
as $$
declare
  items public.xp_item[] := public.all_items(p_uid);
  st jsonb := public.progress_state(p_uid, items);
begin
  if st is null then
    return;
  end if;
  return query
  with lv as (
    -- The day each level was reached, from each day's XP.
    select (d ->> 'day')::date as day, sum((d ->> 'xp')::integer) over (order by (d ->> 'day')::date) as total
    from jsonb_array_elements(st -> 'days') d
  ),
  levels as (
    -- XP to reach level n: 100 (n - 1) + 25 (n - 1)(n - 2), the sum of the approved level costs.
    select g.n as level, min(lv.day) as day
    from generate_series(2, 200) g(n) join lv on lv.total >= 100 * (g.n - 1) + 25 * (g.n - 1) * (g.n - 2)
    group by g.n
  ),
  stamps as (
    select t.rink_id, k.name, t.first_visit, row_number() over (order by t.first_visit, t.rink_id) as nth,
      count(*) over (partition by t.first_visit) as same_day
    from public.rink_stamps t join public.rinks k on k.id = t.rink_id where t.user_id = p_uid
  ),
  everything as (
    select 'stamp:' || s.rink_id as key, 'stamp' as kind, 'New stamp: ' || s.name as title,
           -- Two new rinks on one day have no order kept, so neither gets a number (bug hunt GAME-7).
           case when s.same_day > 1 then 'A new rink on your passport'
                else 'Your ' || s.nth || (case when s.nth % 100 between 11 and 13 then 'th' when s.nth % 10 = 1 then 'st' when s.nth % 10 = 2 then 'nd' when s.nth % 10 = 3 then 'rd' else 'th' end) || ' rink' end as detail,
           s.first_visit as day
    from stamps s
    union all select 'level:' || l.level, 'level', 'Level ' || l.level,
      case when l.level <= (select max(r.level) from public.level_rewards r) then 'See what it unlocks on the level road' else 'More rewards are coming' end, l.day from levels l
    union all select 'badge:' || (b ->> 'id'), 'badge', 'Badge: ' || (b ->> 'name'), b ->> 'text', (b ->> 'earned')::date
      from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null
    union all select 'ring:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD'), 'ring', 'Goal ring closed', 'Week of ' || to_char(date_trunc('week', r.v::date), 'FMMonth FMDD'), r.v::date
      from jsonb_array_elements_text(st -> 'ring_days') as r(v)
    union all select 'challenge:' || i.ref, 'challenge', 'Challenge done: ' || (i.parts ->> 'title'), '25 XP', i.day
      from unnest(items) i where i.kind = 'challenge'
    -- A session you picked changed (0017): what, and where the change came from, never who.
    union all select 'ice:' || a.what || ':' || c.id, 'ice',
      case when a.what = 'undone' and c.action = 'add' then 'Removed: ' || public.kind_words(c.kind)
           when a.what = 'undone' then 'Back as it was: ' || public.kind_words(c.kind)
           when c.action = 'cancel' then 'Cancelled: ' || public.kind_words(c.kind)
           when c.action = 'move' then 'Your ' || public.kind_words(c.kind) || ' changed'
           else 'New: ' || public.kind_words(c.kind) end,
      k.name || ' · ' || case when a.what = 'undone' and c.before is not null
                                then public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time)
                              when a.what = 'undone' or c.action = 'cancel' then public.when_words(c.day, c.start_time, c.end_time)
                              else 'now ' || public.when_words(c.day, c.start_time, c.end_time)
                                   || coalesce(' (was ' || public.when_words((c.before ->> 'day')::date, (c.before ->> 'start')::time, (c.before ->> 'end')::time) || ')', '') end
        || ' · ' || case when a.what = 'undone' then 'A change was undone'
                         when c.how = 'skaters' then 'Confirmed by 2 skaters'
                         when c.how = 'coach' then 'Confirmed by a coach'
                         else 'Changed by a coach' end,
      (a.at at time zone 'America/Los_Angeles')::date
      from public.schedule_alerts a join public.session_changes c on c.id = a.change_id join public.rinks k on k.id = c.rink_id
      where a.user_id = p_uid
    -- Your own change went live: how many it reached, and the token.
    union all select 'kept:' || c.id, 'kept', 'Your change went live',
      k.name || ' · ' || concat_ws(' ',
        case when c.reach >= 3 then 'It reached ' || c.reach || ' skaters who count themselves.' end,
        case when exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'You earned a Fresh Ice token.' end,
        case when c.reach < 3 and not exists (select 1 from public.fresh_ice_earned e where e.change_id = c.id) then 'Thanks for keeping it right.' end),
      (c.live_at at time zone 'America/Los_Angeles')::date
      from public.session_changes c join public.rinks k on k.id = c.rink_id
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong'
  )
  select e.key, e.kind, e.title, e.detail, e.day from everything e order by e.day desc, e.key limit 50;
end;
$$;

-- GAME-9: only a value that changes is checked. A level can go down (a session deleted), and the colour kept from before
-- made every title change fail with "That colour isn't unlocked yet."
create or replace function public.set_look(p_colour text, p_title text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lvl integer;
  cur record;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  select p.avatar_colour, p.title into cur from public.profiles p where p.id = uid;
  lvl := (public.progress_state(uid, public.all_items(uid)) ->> 'level')::integer;
  if p_colour is not null and p_colour is distinct from cur.avatar_colour
     and not exists (select 1 from public.level_rewards r where r.kind = 'colour' and r.value = p_colour and r.level <= lvl) then
    return jsonb_build_object('ok', false, 'why', 'That colour isn''t unlocked yet.');
  end if;
  if p_title is not null and p_title is distinct from cur.title
     and not exists (select 1 from public.level_rewards r where r.kind = 'title' and r.value = p_title and r.level <= lvl) then
    return jsonb_build_object('ok', false, 'why', 'That title isn''t unlocked yet.');
  end if;
  update public.profiles set avatar_colour = p_colour, title = p_title where id = uid;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- shared schedules ----------

-- ICE-4
create or replace function public.undo_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  if not public.is_trusted(auth.uid()) then
    return jsonb_build_object('ok', false, 'why', 'Only a coach or club admin can undo a change.');
  end if;
  if (select count(*) from public.session_changes e where e.ended_by = auth.uid() and e.ended_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'Twenty in a day is the most. Try again tomorrow.');
  end if;
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'live' then
    return jsonb_build_object('ok', false, 'why', 'That change isn''t live.');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  perform public.revert_change(p_id, 'undone', auth.uid());
  return jsonb_build_object('ok', true);
end;
$$;

-- SRV-3
create or replace function public.suggest_change(p_action text, p_rink text default null, p_session uuid default null, p_kind text default null,
  p_day date default null, p_start text default null, p_end text default null, p_price integer default null, p_note text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.shared_sessions;
  rink text;
  st time;
  en time;
  mins integer;
  trusted boolean;
  today date := public.la_today();
  new_id bigint;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  if p_action not in ('add', 'move', 'cancel') then
    return jsonb_build_object('ok', false, 'why', 'That isn''t a change we know.');
  end if;
  if p_action = 'add' then
    rink := p_rink;
    if not exists (select 1 from public.rinks r where r.id = rink) then
      return jsonb_build_object('ok', false, 'why', 'That rink isn''t on our list.');
    end if;
  else
    select * into s from public.shared_sessions where id = p_session and not removed;
    if s.id is null then
      return jsonb_build_object('ok', false, 'why', 'That session isn''t on the list any more.');
    end if;
    rink := s.rink_id;
  end if;
  if not public.may_change(me, rink) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can suggest a change here.');
  end if;
  trusted := public.is_trusted(me);
  perform public.expire_waiting();
  if (select count(*) from public.session_changes c where c.by_user = me and c.created_at > now() - interval '1 day') >= (case when trusted then 40 else 10 end) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most suggestions for one day. Try again tomorrow.');
  end if;

  if p_action = 'cancel' then
    if s.cancelled then
      return jsonb_build_object('ok', false, 'why', 'That session is already cancelled.');
    end if;
    if not trusted and (select count(*) from public.session_changes c where c.by_user = me and c.rink_id = rink and c.action = 'cancel'
                        and c.created_at > now() - interval '1 day') >= 3 then
      return jsonb_build_object('ok', false, 'why', 'Cancelling more than 3 sessions at one rink in a day needs a coach or club admin.');
    end if;
    if trusted and (select count(*) from public.session_changes c where c.by_user = me and c.action = 'cancel'
                    and c.created_at > now() - interval '1 day') >= 10 then
      return jsonb_build_object('ok', false, 'why', 'Ten cancellations in a day is the most, even for a coach or club admin.');
    end if;
    if not trusted and (select count(*) from public.session_changes c where c.rink_id = rink and c.action = 'cancel'
                        and c.status in ('waiting', 'live') and c.how is distinct from 'coach-own' and c.created_at > now() - interval '1 day') >= 6 then
      return jsonb_build_object('ok', false, 'why', 'This rink has had a lot of cancellations today. A coach or club admin can make more.');
    end if;
    if s.day < today then
      return jsonb_build_object('ok', false, 'why', 'That session has already passed.');
    end if;
    p_kind := s.kind; p_day := s.day; st := s.start_time; en := s.end_time; p_price := s.price_cents;
    if p_note is null then p_note := 'cancelled'; end if;
  else
    if p_action = 'move' and s.day < today then
      return jsonb_build_object('ok', false, 'why', 'That session has already passed.');
    end if;
    if p_kind is null or p_kind not in ('freestyle', 'public', 'stick', 'learn', 'adult', 'other') then
      return jsonb_build_object('ok', false, 'why', 'Choose the kind of session.');
    end if;
    if p_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      return jsonb_build_object('ok', false, 'why', 'Choose a start and an end time.');
    end if;
    st := p_start::time; en := p_end::time;
    mins := extract(epoch from (en - st))::integer / 60;
    if en <= st or mins < 30 or mins > 240 then
      return jsonb_build_object('ok', false, 'why', 'A session is between 30 minutes and 4 hours, and ends after it starts.');
    end if;
    if p_day is null or p_day < today or p_day > today + 35 then
      return jsonb_build_object('ok', false, 'why', 'Choose a day from today up to 5 weeks ahead.');
    end if;
    if p_price is not null and (p_price < 0 or p_price > 20000) then
      return jsonb_build_object('ok', false, 'why', 'Choose a price from $0 to $200, or leave it out.');
    end if;
    if exists (select 1 from public.shared_sessions o where o.rink_id = rink and o.day = p_day and o.start_time = st and o.kind = p_kind
               and not o.removed and not o.cancelled and o.id is distinct from p_session) then
      return jsonb_build_object('ok', false, 'why', 'That session is already on the list.');
    end if;
    if p_action = 'move' and s.day = p_day and s.start_time = st and s.end_time = en and s.kind = p_kind
       and s.price_cents is not distinct from p_price and not s.cancelled then
      return jsonb_build_object('ok', false, 'why', 'That''s how the session is already.');
    end if;
  end if;
  if p_note is not null and p_note not in ('holiday', 'moved', 'cancelled') then
    return jsonb_build_object('ok', false, 'why', 'Choose a reason from the list, or none.');
  end if;
  if p_action <> 'add' and exists (select 1 from public.session_changes c where c.session_id = s.id and c.status = 'waiting') then
    return jsonb_build_object('ok', false, 'why', 'A change to this session is already waiting to be confirmed.');
  end if;
  if p_action = 'add' and not trusted and (select count(*) from public.session_changes c where c.rink_id = rink and c.action = 'add'
      and c.status in ('waiting', 'live') and c.how is distinct from 'coach-own' and c.created_at > now() - interval '1 day') >= 6 then
    return jsonb_build_object('ok', false, 'why', 'This rink has had a lot of new sessions today. A coach or club admin can add more.');
  end if;
  if p_action = 'add' and exists (select 1 from public.session_changes c where c.rink_id = rink and c.action = 'add' and c.status = 'waiting'
                                  and c.day = p_day and c.start_time = st and c.kind = p_kind) then
    return jsonb_build_object('ok', false, 'why', 'That session is already waiting to be confirmed.');
  end if;

  insert into public.session_changes (rink_id, session_id, action, kind, day, start_time, end_time, price_cents, note, before, by_user)
  values (rink, case when p_action = 'add' then null else s.id end, p_action, p_kind, p_day, st, en, p_price, p_note,
          case when p_action = 'add' then null else public.session_json(s) end, me)
  returning id into new_id;
  if trusted then
    if not public.apply_change(new_id, me, 'coach-own') then
      return jsonb_build_object('ok', false, 'why', 'That session changed a moment ago. Look again and try once more.');
    end if;
    return jsonb_build_object('ok', true, 'live', true);
  end if;
  return jsonb_build_object('ok', true, 'live', false);
end;
$$;

-- SRV-3, SRV-4
create or replace function public.apply_change(p_id bigint, p_confirmer uuid, p_how text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
  s public.shared_sessions;
  sid uuid;
  wk date := date_trunc('week', public.la_today())::date;
  held integer;
  this_week integer;
  flip boolean;
begin
  select * into c from public.session_changes where id = p_id for update;
  if c.action = 'add' then
    if exists (select 1 from public.shared_sessions o where o.rink_id = c.rink_id and o.day = c.day and o.start_time = c.start_time
               and o.kind = c.kind and not o.removed and not o.cancelled) then
      update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
      return false;
    end if;
    insert into public.shared_sessions (rink_id, kind, day, start_time, end_time, price_cents, note)
    values (c.rink_id, c.kind, c.day, c.start_time, c.end_time, c.price_cents, c.note) returning id into sid;
  else
    sid := c.session_id;
    select * into s from public.shared_sessions where id = sid for update;
    -- Still as it was when suggested? If it was removed or changed since (an undo, another change), turn it down.
    if s.id is null or s.removed or s.day < public.la_today() or public.session_json(s) is distinct from c.before then
      update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
      return false;
    end if;
    -- Another change may have filled the new slot while this one waited (bug hunt SRV-4).
    if c.action = 'move' and exists (select 1 from public.shared_sessions o where o.rink_id = c.rink_id and o.day = c.day and o.start_time = c.start_time
               and o.kind = c.kind and not o.removed and not o.cancelled and o.id <> sid) then
      update public.session_changes set status = 'declined', ended_at = now() where id = p_id;
      return false;
    end if;
    if c.action = 'move' then
      update public.shared_sessions set kind = c.kind, day = c.day, start_time = c.start_time, end_time = c.end_time,
        price_cents = c.price_cents, note = c.note, cancelled = false where id = sid;
    else
      update public.shared_sessions set cancelled = true, note = coalesce(c.note, 'cancelled') where id = sid;
    end if;
  end if;
  update public.session_changes set session_id = sid, status = 'live', confirmed_by = p_confirmer, how = p_how, live_at = now(),
    reach = (select count(*) from public.shared_picks k join public.profiles p on p.id = k.user_id
             where k.session_id = sid and k.user_id is distinct from c.by_user and p.count_me and p.closed_at is null)
  where id = p_id;
  insert into public.schedule_alerts (user_id, change_id, what)
  select k.user_id, p_id, 'live' from public.shared_picks k
  where k.session_id = sid and k.user_id is distinct from c.by_user and k.user_id is distinct from p_confirmer
  on conflict do nothing;
  -- A token only through someone else's confirmation, at most 2 a week, hold 3, and none for putting a session back the
  -- way it was a few days ago (changing something back and forth).
  if p_how = 'skaters' or (p_how = 'coach' and p_confirmer is distinct from c.by_user) then
    flip := c.action = 'move' and exists (select 1 from public.session_changes o where o.session_id = sid and o.id <> p_id
      and o.live_at > now() - interval '7 days' and o.before is not null
      and o.before ->> 'day' = c.day::text and o.before ->> 'start' = to_char(c.start_time, 'HH24:MI') and o.before ->> 'end' = to_char(c.end_time, 'HH24:MI'));
    perform 1 from public.profiles where id = c.by_user for update;
    select count(*) filter (where (e.at at time zone 'America/Los_Angeles')::date >= wk) into this_week from public.fresh_ice_earned e where e.user_id = c.by_user;
    held := (select count(*) from public.fresh_ice_earned e where e.user_id = c.by_user) - (select count(*) from public.fresh_ice_days d where d.user_id = c.by_user);
    if c.by_user is not null and not flip and this_week < 2 and held < 3 then
      insert into public.fresh_ice_earned (user_id, change_id) values (c.by_user, p_id) on conflict do nothing;
    end if;
  end if;
  return true;
end;
$$;

-- ---------- the account download ----------

-- AC-12: the reports this skater sent and that are still open. Only their own: the account each one is about (by its
-- username now), the reason and note they gave, and when; and the schedule changes they marked "This is wrong". Never
-- who else reported the same account.
create function public.my_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'reason', r.reason, 'note', r.note, 'at', r.at) order by r.at), '[]'::jsonb)
      from public.account_reports r join public.profiles p on p.id = r.reported where r.reporter = me),
    'schedule_changes', (select coalesce(jsonb_agg(jsonb_build_object('change', x.change_id, 'at', x.at) order by x.at), '[]'::jsonb)
      from public.change_reports x where x.user_id = me));
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.my_reports() from public, anon;
grant execute on function public.my_reports() to authenticated;
revoke execute on function public.is_jump_skill(text), public.homework_met(uuid, text) from public, anon, authenticated;
