-- A second look (2026-12-05): the database's part of the fixes from a second reviewer's audit (AUDIT-2026-12-04). As in
-- 0021, each function is copied from the migration that last defined it, with only the marked lines changed, and
-- replaced with the same name and arguments so its grants stay. Two small new tables and three new functions; no data changes.
-- The ids are the audit's.
--
-- Friends
--   07-a  "You asked" lists what you asked for, whatever the name turned out to be: it no longer tells whether a name
--         exists, takes requests from you, or blocked you. The other skater still sees a request only when may_ask says yes.
--   07-b  A paused account isn't the friend in the middle of "friends of friends".
-- Usernames
--   05-a  "_" is dropped before "rn" reads as "m" (and "vv" as "w"), for new names: adr_nin looks like admin, bar_n like bam.
-- Clubs and coaching
--   Last admin  The last admin can't leave while others are in the club.
--   08-b  Homework names a skill from the lists, never 120 typed characters.
--   08-d  With only notes shared, the coach sees only days with a note.
--   08-e  Invite (and friend) codes no longer take a letter from the UUID's fixed version bits.
-- XP
--   06-a  A Jump Lab result changed after its window earns nothing, as a session.
--   06-c  A lower weekly goal always starts next week.
--   06-e  Only a check-in from the last 4 hours gives a session x 1.5.
--   06-f  A Jump Lab result's day is its filming time or the server's first sync, never the phone's saved_at.
-- Shared schedules and alerts
--   10-b  Undoing a change as wrong takes back its Fresh Ice token only if it isn't spent.
--   11-b  The daily push count stops at its cap instead of failing push_due for everyone.
--   09-a  An empty outfit {} isn't saved.
-- The schedule refresh
--   New   claim_job: the refresh job's turn claimed in one statement, so two servers never both run it.

-- ---------- friends ----------

-- 07-a: what each skater asked for, kept as their own record whatever the name turned out to be (no such name, someone
-- who doesn't take requests from them, or someone who blocked them). Only "You asked" reads it; the other skater never
-- sees it, and a real request is still made only when may_ask says yes (second look, 2026-12-05).
create table public.friend_asks (
  from_id uuid not null references auth.users on delete cascade,
  username text not null check (username ~ '^[a-z0-9_]{3,20}$'),
  at timestamptz not null default now(),
  primary key (from_id, username)
);
alter table public.friend_asks enable row level security;
revoke all on public.friend_asks from public, anon, authenticated;
-- The requests already waiting become their askers' records, so nothing on anyone's list changes today.
insert into public.friend_asks (from_id, username, at)
  select r.from_id, p.username, r.at from public.friend_requests r join public.profiles p on p.id = r.to_id
  on conflict do nothing;

-- 07-b: a paused account is nobody's friend in the middle.
create or replace function public.friends_of_friends(x uuid, y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friends f1 join public.friends f2
      on (case when f1.a = x then f1.b else f1.a end) = (case when f2.a = y then f2.b else f2.a end)
    -- The friend in the middle must not be paused (second look, 2026-12-05).
    join public.profiles m on m.id = (case when f1.a = x then f1.b else f1.a end) and m.closed_at is null
    where (f1.a = x or f1.b = x) and (f2.a = y or f2.b = y));
$$;

-- Becoming friends ends the asks between the two, as it ends their requests.
create or replace function public.make_friends(x uuid, y uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.friends (a, b) values (least(x, y), greatest(x, y)) on conflict do nothing;
  delete from public.friend_requests r where (r.from_id = x and r.to_id = y) or (r.from_id = y and r.to_id = x);
  -- And the asks each kept (second look, 2026-12-05).
  delete from public.friend_asks k
    where (k.from_id = x and k.username = (select p.username from public.profiles p where p.id = y))
       or (k.from_id = y and k.username = (select p.username from public.profiles p where p.id = x));
$$;

-- 07-a: the asker's own record is kept for any well-formed name but their own, before anything about the other skater is
-- looked at. At most 100 are kept: the oldest go, with any real request behind them.
create or replace function public.ask_friend(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target uuid;
  v_name text := lower(trim(left(coalesce(p_username, ''), 40)));
begin
  perform public.ready_or_stop();
  if not public.safety_try('ask', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  -- Kept whatever the name is, so "You asked" looks the same for every name (second look, 2026-12-05).
  if v_name ~ '^[a-z0-9_]{3,20}$' and target is distinct from me then
    insert into public.friend_asks (from_id, username) values (me, v_name)
      on conflict (from_id, username) do update set at = now();
    with gone as (
      delete from public.friend_asks k where k.from_id = me and k.username in (
        select o.username from public.friend_asks o where o.from_id = me order by o.at desc, o.username offset 100)
      returning k.username)
    delete from public.friend_requests r where r.from_id = me and r.to_id in (
      select p.id from public.profiles p join gone g on g.username = p.username);
  end if;
  if target is not null and target <> me and not public.are_friends(me, target) and public.may_ask(me, target) then
    if exists (select 1 from public.friend_requests r where r.from_id = target and r.to_id = me) then
      perform public.make_friends(me, target);
    else
      insert into public.friend_requests (from_id, to_id) values (me, target) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.cancel_request(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.friend_requests r where r.from_id = auth.uid() and r.to_id = public.account_of(p_username);
  -- And the asker's own record (second look, 2026-12-05).
  delete from public.friend_asks k where k.from_id = auth.uid() and k.username = lower(trim(left(coalesce(p_username, ''), 40)));
  return jsonb_build_object('ok', true);
end;
$$;

-- 07-a: "You asked" is the asker's own records: the name as asked, nothing else (no colour, which only a real account
-- has), and never a name that is already a friend on the list above.
create or replace function public.my_friends()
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
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'title', p.title, 'since', f.since) order by p.username)
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      where (f.a = me or f.b = me) and p.closed_at is null), '[]'::jsonb),
    'asked_me', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'title', p.title) order by r.at desc)
      from public.friend_requests r join public.profiles p on p.id = r.from_id
      where r.to_id = me and p.closed_at is null), '[]'::jsonb),
    -- The asker's own records, the same for every name (second look, 2026-12-05).
    'i_asked', coalesce((
      select jsonb_agg(jsonb_build_object('username', k.username) order by k.at desc, k.username)
      from public.friend_asks k
      where k.from_id = me and not exists (
        select 1 from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
        where (f.a = me or f.b = me) and p.closed_at is null and p.username = k.username)), '[]'::jsonb),
    'who_may_ask', (select p.who_may_ask from public.profiles p where p.id = me),
    'adult', (select p.age_band = '18+' from public.profiles p where p.id = me));
end;
$$;

-- 08-e (the same for friend codes): the 7th letter came from the UUID's version byte, so only 16 of 32 letters.
create or replace function public.make_friend_code()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
  v_until timestamptz := now() + interval '10 minutes';
begin
  perform public.ready_or_stop();
  for i in 0..9 loop
    -- Byte 6 holds the UUID's fixed version bits: skipped (second look, 2026-12-05).
    v_code := v_code || substr(alphabet, (get_byte(bytes, case when i < 6 then i else i + 1 end) % 32) + 1, 1);
  end loop;
  delete from public.friend_codes c where c.user_id = auth.uid() or c.expires_at < now();
  insert into public.friend_codes (code, user_id, expires_at) values (v_code, auth.uid(), v_until);
  return jsonb_build_object('code', v_code, 'expires_at', v_until);
end;
$$;

-- ---------- usernames ----------

-- 05-a: the look-alike key with separators dropped first, so "r_n" reads as "m" too. name_key itself stays as it is:
-- the unique index on profiles is built on it, and existing names are never checked again (second look, 2026-12-05).
create function public.look_key(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select public.plain_key(replace(replace(replace(lower(name), '_', ''), 'rn', 'm'), 'vv', 'w'));
$$;

create or replace function public.username_problem(name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text;
  lk text;
begin
  -- The shape first, so a long string never reaches the key or the lookups.
  if name is null or char_length(name) > 20 or name !~ '^[a-z0-9_]{3,20}$' then
    return 'A username is 3 to 20 lower-case letters, numbers or _.';
  end if;
  k := public.name_key(name);
  lk := public.look_key(name); -- (second look, 2026-12-05)
  if exists (select 1 from public.reserved_names r where position(public.name_key(r.word) in k) > 0
               or position(public.look_key(r.word) in lk) > 0) then -- (second look, 2026-12-05)
    return 'That name is kept for Skate Lodge itself. Choose another.';
  end if;
  if exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in public.plain_key(name)) > 0) then
    return 'That name isn''t allowed. Choose another.';
  end if;
  if exists (select 1 from public.profiles p where public.name_key(p.username) = k)
     or exists (select 1 from public.profiles p where public.look_key(p.username) = lk) then -- (second look, 2026-12-05)
    return 'That name, or one that looks just like it, is taken.';
  end if;
  return null;
end;
$$;

-- ---------- clubs and coaching ----------

-- The last admin can't leave while anyone else is still in the club: nobody would be left to invite or manage. Alone,
-- they may (second look, 2026-12-05).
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
  -- (second look, 2026-12-05)
  if public.my_role(p_club) = 'admin'
     and exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id <> auth.uid())
     and not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
                     where m.club_id = p_club and m.user_id <> auth.uid() and m.role = 'admin') then
    return jsonb_build_object('ok', false, 'why', 'You''re the last admin of this club. Invite someone as an admin first (a member can use that invite too), or remove the other members, then leave.');
  end if;
  perform public.club_log(p_club, 'left the club');
  perform public.unlink_in_club(p_club, auth.uid());
  -- Unused invites go with their maker (bug hunt SOC-1).
  delete from public.club_invites i where i.club_id = p_club and i.made_by = auth.uid() and i.used_at is null;
  delete from public.club_members m where m.club_id = p_club and m.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- 08-e: the 7th letter of an invite came from the UUID's version byte, so only 16 of 32 letters.
create or replace function public.make_club_invite(p_club bigint, p_role text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me text := public.my_role(p_club);
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
  v_until timestamptz := now() + interval '7 days';
begin
  perform public.ready_or_stop();
  if me is null or coalesce(p_role, '') not in ('admin', 'coach', 'skater') or (me = 'coach' and p_role <> 'skater') or me = 'skater' then
    return jsonb_build_object('ok', false, 'why', 'You can''t invite that way in this club.');
  end if;
  if not public.safety_try('invite', 30) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most invites for today.');
  end if;
  for i in 0..9 loop
    -- Byte 6 holds the UUID's fixed version bits: skipped (second look, 2026-12-05).
    v_code := v_code || substr(alphabet, (get_byte(bytes, case when i < 6 then i else i + 1 end) % 32) + 1, 1);
  end loop;
  insert into public.club_invites (code, club_id, role, made_by, expires_at) values (v_code, p_club, p_role, auth.uid(), v_until);
  perform public.club_log(p_club, 'made an invite as ' || p_role);
  return jsonb_build_object('ok', true, 'code', v_code, 'expires_at', v_until);
end;
$$;

-- 08-d: a day is listed only for what is shared about it. With only notes on, only days with a note.
create or replace function public.coach_view(p_student text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  st uuid := public.account_of(p_student);
  sh record;
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  perform public.ready_or_stop();
  if st is null or not public.linked_coach(me, st) then
    return jsonb_build_object('ok', false);
  end if;
  select * into sh from public.coach_shares s where s.student = st and s.coach = me;
  return jsonb_build_object('ok', true, 'username', p_student,
    'shares', jsonb_build_object('sessions', sh.sessions, 'skills', sh.skills, 'landed', sh.landed, 'homework', sh.homework, 'notes', sh.notes),
    'days', case when sh.sessions or sh.skills or sh.landed or sh.notes then coalesce((
      select jsonb_agg(d order by d ->> 'date' desc) from (
        select jsonb_build_object('date', s.date,
          'minutes', case when sh.sessions then sum(s.minutes) end,
          'sessions', case when sh.sessions then count(*) end,
          'notes', case when sh.notes then coalesce((select jsonb_agg(s2.note) from public.practice_sessions s2 where s2.user_id = st and s2.date = s.date and s2.note <> ''), '[]'::jsonb) end,
          'skills', case when sh.skills or sh.landed then coalesce((select jsonb_agg(jsonb_build_object('skill', e.skill_id,
              'stars', case when sh.skills then e.stars end, 'landed', case when sh.landed then e.landed end,
              'tries', case when sh.landed then coalesce(e.landed,0) + coalesce(e.two_footed,0) + coalesce(e.stepped_out,0) + coalesce(e.under_rotated,0) + coalesce(e.popped,0) + coalesce(e.fell,0) end))
            from public.practice_entries e join public.practice_sessions s3 on s3.user_id = e.user_id and s3.id = e.session_id
            where e.user_id = st and s3.date = s.date), '[]'::jsonb) end) d
        from public.practice_sessions s
        where s.user_id = st and s.date < today and s.date >= today - 28 and not s.before_account
          -- (second look, 2026-12-05)
          and (sh.sessions or (sh.notes and s.note <> '') or ((sh.skills or sh.landed) and exists (
            select 1 from public.practice_entries e2 where e2.user_id = st and e2.session_id = s.id)))
        group by s.date) x), '[]'::jsonb) end,
    'homework', case when sh.homework then coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'skill', h.skill_id,
        'target_landed', h.target_landed, 'target_of', h.target_of, 'target_stars', h.target_stars, 'week', h.week, 'done', d.done_day) order by h.week desc, h.id)
      from public.homework h left join public.homework_done(st) d on d.id = h.id
      where h.student = st and h.coach = me and h.week >= date_trunc('week', today)::date - 28), '[]'::jsonb) end);
end;
$$;

-- 08-b: every skill on the lists (public/data/skills). Homework names one of these, never typed words.
-- tests/second-look-sql.test.js checks this list against the lists (second look, 2026-12-05).
create function public.is_skill(p_skill text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_skill = any (array[
    'adult-1.march', 'adult-1.two-foot-glide', 'adult-1.fwd-swizzles', 'adult-1.snowplow-stop',
    'adult-2.fwd-skating-width', 'adult-2.fwd-one-foot-glides', 'adult-2.fwd-slalom', 'adult-2.bkwd-skating',
    'adult-2.bkwd-swizzles', 'adult-3.fwd-stroking', 'adult-3.half-swizzle-pumps', 'adult-3.bkwd-to-two-foot-glide',
    'adult-3.fwd-chasses', 'adult-3.bkwd-snowplow-stop', 'adult-4.fo-edge', 'adult-4.fi-edge',
    'adult-4.fwd-crossovers', 'adult-4.bkwd-one-foot-glides', 'adult-4.hockey-stop', 'adult-5.bo-edge',
    'adult-5.bi-edge', 'adult-5.bkwd-crossovers', 'adult-5.fo-three-turn', 'adult-5.two-foot-spin',
    'adult-6.fwd-stroking-xover-ends', 'adult-6.bkwd-stroking-xover-ends', 'adult-6.fi-three-turn', 'adult-6.t-stop',
    'adult-6.lunge', 'adult-6.two-foot-to-one-foot-spin', 'basic-1.sit-stand', 'basic-1.march',
    'basic-1.two-foot-glide', 'basic-1.dip', 'basic-1.fwd-swizzles', 'basic-1.bkwd-wiggles',
    'basic-1.snowplow-stop', 'basic-1.two-foot-hop', 'basic-2.scooter-pushes', 'basic-2.fwd-one-foot-glides',
    'basic-2.bkwd-two-foot-glide', 'basic-2.rocking-horse', 'basic-2.bkwd-swizzles', 'basic-2.two-foot-turns',
    'basic-2.moving-snowplow-stop', 'basic-2.curves', 'basic-3.fwd-stroking', 'basic-3.half-swizzle-pumps',
    'basic-3.moving-two-foot-turns', 'basic-3.bkwd-one-foot-glides', 'basic-3.bkwd-snowplow-stop', 'basic-3.fwd-slalom',
    'basic-3.fwd-pivots', 'basic-4.fo-edge', 'basic-4.fi-edge', 'basic-4.fwd-crossovers',
    'basic-4.bkwd-half-swizzle-pumps', 'basic-4.bkwd-one-foot-glides', 'basic-4.two-foot-spin', 'basic-4.fwd-lunges',
    'basic-5.bo-edge', 'basic-5.bi-edge', 'basic-5.bkwd-crossovers', 'basic-5.fo-three-turn',
    'basic-5.adv-two-foot-spin', 'basic-5.hockey-stop', 'basic-5.side-toe-hop', 'basic-6.fi-three-turn',
    'basic-6.bkwd-to-fwd-two-foot-turn', 'basic-6.bkwd-stroking', 'basic-6.one-foot-spin', 'basic-6.t-stops',
    'basic-6.bunny-hop', 'basic-6.fwd-spiral', 'basic-6.shoot-the-duck', 'pre-free-skate.fi-open-mohawk',
    'pre-free-skate.bkwd-xovers-bo-glide', 'pre-free-skate.bo-to-fo-transition', 'pre-free-skate.xover-mohawk-sequence', 'pre-free-skate.mazurka',
    'pre-free-skate.bkwd-inside-pivots', 'pre-free-skate.one-foot-upright-spin', 'pre-free-skate.waltz-jump', 'free-skate-1.fwd-power-stroking',
    'free-skate-1.consecutive-edges', 'free-skate-1.bo-three-turns', 'free-skate-1.upright-spin-back-xovers', 'free-skate-1.half-flip',
    'free-skate-1.toe-loop', 'free-skate-1.bonus-jump-options', 'free-skate-2.alt-spirals', 'free-skate-2.bkwd-consecutive-edges',
    'free-skate-2.bi-three-turns', 'free-skate-2.spiral-variation', 'free-skate-2.beginning-backspin', 'free-skate-2.half-lutz',
    'free-skate-2.salchow', 'free-skate-3.alt-bkwd-xovers-bo', 'free-skate-3.mohawk-crossover-sequence', 'free-skate-3.waltz-three-turns',
    'free-skate-3.toe-step-sequence', 'free-skate-3.advanced-backspin', 'free-skate-3.loop-jump', 'free-skate-3.waltz-toe-or-sal-toe',
    'free-skate-4.fwd-power-three-turns', 'free-skate-4.waltz-eight', 'free-skate-4.fwd-to-bkwd-upright-spin', 'free-skate-4.sit-spin',
    'free-skate-4.half-loop', 'free-skate-4.flip', 'free-skate-4.split-stag-leaf', 'free-skate-5.bkwd-power-three-turns',
    'free-skate-5.five-step-mohawk', 'free-skate-5.camel-spin', 'free-skate-5.waltz-loop-combo', 'free-skate-5.lutz',
    'free-skate-5.loop-loop', 'free-skate-6.fwd-power-pulls', 'free-skate-6.creative-step-sequence', 'free-skate-6.bkwd-outside-pivot',
    'free-skate-6.camel-sit-combo', 'free-skate-6.layback-attitude-cross-foot', 'free-skate-6.waltz-half-loop-sal-sequence', 'free-skate-6.beginning-axel']), false);
$$;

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
  if p_week is null or p_week not in (this_week, this_week + 7) or not public.is_skill(p_skill) -- a skill from the lists (second look, 2026-12-05)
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

-- ---------- XP ----------

-- 06-a: Jump Lab results changed after their window earn nothing from then on, as sessions (late_sessions). Kept apart
-- from the result so the phone can never write or clear it (second look, 2026-12-05).
create table public.late_jumps (
  user_id uuid not null,
  jump_id text not null,
  primary key (user_id, jump_id),
  foreign key (user_id, jump_id) references public.jump_results (user_id, id) on delete cascade
);
alter table public.late_jumps enable row level security;
revoke all on public.late_jumps from public, anon, authenticated;

-- 06-e: only a check-in from the last 4 hours counts, as it's kept for 4 hours. 06-a: a late change to a Jump Lab result.
create or replace function public.stamp_row_facts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
    if tg_table_name = 'practice_sessions' then new.checked_in := here; end if;
  else
    new.first_synced_at := old.first_synced_at;
    if tg_table_name = 'practice_sessions' then
      -- Worked out again only when the rink or the day changes; a session sent again unchanged keeps its flag.
      new.checked_in := case when (new.rink_id, new.date) is distinct from (old.rink_id, old.date) then here else old.checked_in end;
      -- A change to what earns, after the window: the session earns nothing from now on.
      if (new.minutes, new.date, new.rink_id) is distinct from (old.minutes, old.date, old.rink_id) and now() >= public.window_end(old.date) then
        insert into public.late_sessions (user_id, session_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
    -- A change to what a Jump Lab result earns, after its day's window: it earns nothing from now on (second look, 2026-12-05).
    if tg_table_name = 'jump_results' then
      if (new.jump, new.level, new.outcome, new.filmed_at) is distinct from (old.jump, old.level, old.outcome, old.filmed_at)
         and now() >= public.window_end((coalesce(old.filmed_at, old.first_synced_at, old.saved_at) at time zone 'America/Los_Angeles')::date) then
        insert into public.late_jumps (user_id, jump_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 06-a: a late result earns nothing and is never a first landing. 06-f: a result's day is its filming time, else the
-- server's first sync, never the phone's saved_at; the filming time is held to the same window as a session's date.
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
  from public.rink_stamps t where t.user_id = p_uid;
$$;

-- 06-c: a lower goal always starts next week, whatever this week holds, so emptying the week can't make it count now.
-- A higher one still starts this week if the week is empty (ROADMAP: the skater sets the ring; 0007: a change can't
-- close this week's ring) (second look, 2026-12-05).
create or replace function public.set_weekly_goal(p_goal integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  starts date;
  now_goal integer;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if p_goal is null or p_goal < 1 or p_goal > 7 then
    return jsonb_build_object('ok', false, 'why', 'Choose 1 to 7 sessions a week.');
  end if;
  now_goal := coalesce((select g.goal from public.weekly_goals g where g.user_id = uid and g.from_week <= this_week
                        order by g.from_week desc limit 1), 3);
  starts := case when p_goal < now_goal -- (second look, 2026-12-05)
                   or exists (select 1 from public.practice_sessions s where s.user_id = uid and s.date >= this_week and s.date < this_week + 7)
                   or exists (select 1 from public.office_logs o where o.user_id = uid and o.day >= this_week and o.day < this_week + 7)
                 then this_week + 7 else this_week end;
  insert into public.weekly_goals (user_id, from_week, goal) values (uid, starts, p_goal)
    on conflict (user_id, from_week) do update set goal = excluded.goal;
  return jsonb_build_object('ok', true, 'from_week', starts, 'goal', p_goal);
end;
$$;

-- ---------- shared schedules and alerts ----------

-- 10-b: a change undone as wrong takes back its Fresh Ice token only while the skater still holds one. A token already
-- spent stays earned and spent, so "held" (earned minus spent) never goes below 0 and the next token is really there
-- when the bell says so (second look, 2026-12-05).
create or replace function public.revert_change(p_id bigint, p_status text, p_by uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
begin
  select * into c from public.session_changes where id = p_id for update;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  -- Anything waiting on this session was suggested against the version being undone: turn it down.
  update public.session_changes set status = 'declined', ended_at = now() where session_id = c.session_id and status = 'waiting';
  if c.action = 'add' then
    update public.shared_sessions set removed = true where id = c.session_id;
  else
    update public.shared_sessions set kind = c.before ->> 'kind', day = (c.before ->> 'day')::date,
      start_time = (c.before ->> 'start')::time, end_time = (c.before ->> 'end')::time,
      price_cents = (c.before ->> 'price')::integer, note = c.before ->> 'note', cancelled = (c.before ->> 'cancelled')::boolean
    where id = c.session_id;
  end if;
  update public.session_changes set status = p_status, ended_at = now(), ended_by = p_by where id = p_id;
  -- Nothing earned for a change undone as wrong (a token already spent stays spent).
  if p_status = 'wrong' then
    delete from public.fresh_ice_earned e where e.change_id = p_id
      and (select count(*) from public.fresh_ice_earned x where x.user_id = e.user_id)
        > (select count(*) from public.fresh_ice_days d where d.user_id = e.user_id); -- (second look, 2026-12-05)
  end if;
  insert into public.schedule_alerts (user_id, change_id, what)
  select k.user_id, p_id, 'undone' from public.shared_picks k where k.session_id = c.session_id
    and k.user_id is distinct from p_by
  on conflict do nothing;
end;
$$;

-- 11-b: the day's count stops at 1000 (its check's top), so one busy skater can't stop pushes for everyone.
create or replace function public.push_due()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  who uuid[];
  out jsonb;
begin
  with due as (
    select a.id from public.schedule_alerts a where a.pushed_at is null order by a.id limit 100 for update skip locked
  ), marked as (
    update public.schedule_alerts a set pushed_at = now() from due where a.id = due.id
    returning a.user_id, a.at
  )
  select coalesce(array_agg(distinct m.user_id), '{}') into who from marked m where m.at > now() - interval '1 day';
  if not public.push_on() or cardinality(who) = 0 then
    return '[]'::jsonb;
  end if;
  delete from public.push_sends where day < today - 1;
  -- Count this push against each skater's day, and keep only those under the cap.
  with counted as (
    insert into public.push_sends as s (user_id, day, n)
    select u, today, 1 from unnest(who) u
    on conflict (user_id, day) do update set n = least(s.n + 1, 1000) -- (second look, 2026-12-05)
    returning s.user_id, s.n
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb) into out
  from counted c join public.push_phones p on p.user_id = c.user_id
  join public.profiles f on f.id = c.user_id and f.closed_at is null
  where c.n <= 10;
  return out;
end;
$$;

-- 09-a: an empty outfit (or any answer that comes out unknown) is not an outfit.
create or replace function public.outfit_ok(o jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_typeof(o) = 'object' -- (second look, 2026-12-05)
    and (select array_agg(k order by k) from jsonb_object_keys(o) k) = array['gloves', 'hair', 'jacket', 'pants', 'skates', 'skin', 'toque']
    and (select bool_and(jsonb_typeof(o -> k) = 'string' and o ->> k = any (array[
          '#c8402f', '#e8833a', '#f4c04e', '#f2e3b3', '#1f7a4f', '#127a73', '#9fd3f5', '#2a7fc1',
          '#22355a', '#7b4fc8', '#c9b8ff', '#e98fb5', '#f4f4f0', '#8a939c', '#3a3f47', '#1b1d22']))
         from unnest(array['toque', 'jacket', 'pants', 'gloves', 'skates']) k)
    and o ->> 'skin' = any (array['#f6d8c4', '#f0c7a8', '#e4b08c', '#d9a37e', '#c08a63', '#a46b47', '#7c4e33', '#55342a'])
    and o ->> 'hair' = any (array['#f1dc9a', '#d7a35a', '#a0662c', '#7a3e22', '#3b2a20', '#1e1611', '#9aa3ad', '#c8402f']), false);
$$;

-- ---------- the schedule refresh ----------

-- The refresh job's turn, claimed in one statement: true only for the one caller that found the last start older than
-- p_every (or none), which is then now. Two servers at the same moment never both get true. Server only (second look, 2026-12-05).
create function public.claim_job(p_name text, p_every interval)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  went boolean;
begin
  if p_name is null or char_length(p_name) not between 1 and 60 or p_every is null or p_every < interval '0' then
    return false;
  end if;
  insert into public.job_runs as j (name, last_started) values (p_name, now())
    on conflict (name) do update set last_started = now() where j.last_started <= now() - p_every
    returning true into went;
  return coalesce(went, false);
end;
$$;

-- ---------- who may call what ----------

-- New helpers: the server's functions only. Every changed function keeps its grants (same name and arguments).
revoke execute on function public.look_key(text), public.is_skill(text), public.claim_job(text, interval)
  from public, anon, authenticated;
grant execute on function public.claim_job(text, interval) to service_role;

-- 0022 ends here. supabase/checks/ready.sql row 25 checks it is in.
