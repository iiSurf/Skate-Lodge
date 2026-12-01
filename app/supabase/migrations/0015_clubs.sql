-- Clubs and coaches (the owner's choices and approved drawing, 2026-11-30, design/clubs.html). A club starts only with
-- the owner's approval. People join only by a single-use invite (7 days) in the role it names; a coach's skater invite
-- links the student to that coach. A coach sees only the lines a student turned on, day by day, from the next day,
-- never a rink, start time or session. Homework is skills and targets from the list; cue cards are the coach's own words
-- (3 of 80 characters at most, word-checked, reportable). Everything an admin or coach does is kept in the club's
-- history. Blocks apply everywhere; paused accounts disappear.

-- ---------- tables ----------

create table public.clubs (
  id bigint generated always as identity primary key,
  name text not null check (name ~ '^[A-Za-z0-9][A-Za-z0-9 ''&.-]{1,59}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  asked_by uuid references auth.users on delete set null,
  asked_at timestamptz not null default now()
);

create table public.club_members (
  club_id bigint not null references public.clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'coach', 'skater')),
  since timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_members_user on public.club_members (user_id);

create table public.club_invites (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  club_id bigint not null references public.clubs on delete cascade,
  role text not null check (role in ('admin', 'coach', 'skater')),
  made_by uuid not null references auth.users on delete cascade,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users on delete set null
);

create table public.coach_links (
  coach uuid not null references auth.users on delete cascade,
  student uuid not null references auth.users on delete cascade,
  club_id bigint not null references public.clubs on delete cascade,
  since timestamptz not null default now(),
  primary key (coach, student),
  check (coach <> student)
);
create index coach_links_student on public.coach_links (student);

-- What a student turned on for one coach. All off at first.
create table public.coach_shares (
  student uuid not null references auth.users on delete cascade,
  coach uuid not null references auth.users on delete cascade,
  sessions boolean not null default false,
  skills boolean not null default false,
  landed boolean not null default false,
  homework boolean not null default false,
  notes boolean not null default false,
  primary key (student, coach)
);

create table public.homework (
  id bigint generated always as identity primary key,
  coach uuid not null references auth.users on delete cascade,
  student uuid not null references auth.users on delete cascade,
  skill_id text not null check (char_length(skill_id) between 1 and 120),
  target_landed smallint check (target_landed between 1 and 99),
  target_of smallint check (target_of between 1 and 99),
  target_stars smallint check (target_stars between 1 and 5),
  week date not null,
  made_at timestamptz not null default now(),
  check ((target_landed is null) = (target_of is null) and (target_landed is null or target_landed <= target_of)),
  check (target_landed is null or target_stars is null)
);
create index homework_student on public.homework (student, week);

create table public.cue_cards (
  id bigint generated always as identity primary key,
  coach uuid not null references auth.users on delete cascade,
  student uuid not null references auth.users on delete cascade,
  cues text[] not null check (cardinality(cues) between 1 and 3),
  at timestamptz not null default now()
);
create index cue_cards_student on public.cue_cards (student, at desc);

create table public.club_history (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs on delete cascade,
  at timestamptz not null default clock_timestamp(),
  actor text not null,
  action text not null check (char_length(action) <= 200)
);
create index club_history_club on public.club_history (club_id, at desc);

alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.club_invites enable row level security;
alter table public.coach_links enable row level security;
alter table public.coach_shares enable row level security;
alter table public.homework enable row level security;
alter table public.cue_cards enable row level security;
alter table public.club_history enable row level security;
revoke all on public.clubs, public.club_members, public.club_invites, public.coach_links, public.coach_shares,
  public.homework, public.cue_cards, public.club_history from public, anon, authenticated;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check
  check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework'));

-- ---------- helpers (server functions only) ----------

create function public.my_role(p_club bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.club_members m join public.clubs c on c.id = m.club_id
  where m.club_id = p_club and m.user_id = auth.uid() and c.status = 'approved';
$$;

create function public.name_of(p_uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.username from public.profiles p where p.id = p_uid), 'someone');
$$;

create function public.club_log(p_club bigint, p_action text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.club_history (club_id, actor, action) values (p_club, public.name_of(auth.uid()), left(p_action, 200));
  delete from public.club_history h where h.club_id = p_club and h.id not in
    (select k.id from public.club_history k where k.club_id = p_club order by k.at desc limit 500);
$$;

create function public.linked_coach(p_coach uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.coach_links l
      join public.club_members a on a.club_id = l.club_id and a.user_id = l.coach and a.role in ('coach', 'admin')
      join public.club_members b on b.club_id = l.club_id and b.user_id = l.student
      join public.profiles pc on pc.id = l.coach and pc.closed_at is null
      join public.profiles ps on ps.id = l.student and ps.closed_at is null
    where l.coach = p_coach and l.student = p_student)
    and not public.is_blocked_between(p_coach, p_student);
$$;

-- Ends every link between two people in one club (leaving, removal, a block).
create function public.unlink_in_club(p_club bigint, p_uid uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.coach_shares s using public.coach_links l
    where l.club_id = p_club and (l.coach = p_uid or l.student = p_uid) and s.student = l.student and s.coach = l.coach;
  delete from public.coach_links l where l.club_id = p_club and (l.coach = p_uid or l.student = p_uid);
$$;

-- A block ends coaching both ways too (the friend rule's trigger already ends friendships).
create function public.on_block_coaching()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.coach_shares s where (s.student = new.user_id and s.coach = new.blocked) or (s.student = new.blocked and s.coach = new.user_id);
  delete from public.coach_links l where (l.student = new.user_id and l.coach = new.blocked) or (l.student = new.blocked and l.coach = new.user_id);
  return new;
end;
$$;
create trigger on_block_coaching after insert on public.blocks for each row execute function public.on_block_coaching();

-- A line of text from a coach: control characters out, trimmed, 1 to max characters, and no blocked word.
create function public.clean_line(p_text text, p_max integer)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t text := trim(regexp_replace(left(coalesce(p_text, ''), p_max * 2), '[[:cntrl:]]+', ' ', 'g'));
begin
  if char_length(t) not between 1 and p_max then
    return null;
  end if;
  if exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in public.plain_key(t)) > 0) then
    return null;
  end if;
  return t;
end;
$$;

-- When each of a student's homework lines was first met: in an eligible session in its week.
create function public.homework_done(p_student uuid)
returns table (id bigint, done_day date)
language sql
stable
security definer
set search_path = ''
as $$
  select h.id, min(i.day)
  from public.homework h
  join public.xp_items(p_student) i on i.kind = 'session' and i.eligible and i.day between h.week and h.week + 6
  join public.practice_entries e on e.user_id = p_student and e.session_id = i.ref and e.skill_id = h.skill_id
  where h.student = p_student
    and (h.target_landed is null or coalesce(e.landed, 0) >= h.target_landed)
    and (h.target_stars is null or e.stars >= h.target_stars)
  group by h.id;
$$;

-- Homework met is worth 15 XP on the day it was met, through the same replay and daily limit as everything else.
create function public.homework_items(p_uid uuid)
returns setof public.xp_item
language sql
stable
security definer
set search_path = ''
as $$
  select (d.done_day, 'homework', d.id::text, 15, jsonb_build_object('skill', h.skill_id), true)::public.xp_item
  from public.homework_done(p_uid) d join public.homework h on h.id = d.id;
$$;

create or replace function public.all_items(p_uid uuid)
returns public.xp_item[]
language sql
stable
set search_path = ''
as $$
  select array(select x from public.xp_items(p_uid) x) || array(select x from public.challenge_items(p_uid) x)
    || array(select x from public.homework_items(p_uid) x);
$$;

-- ---------- starting a club (the owner approves) ----------

create function public.ask_for_club(p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  perform public.ready_or_stop();
  if v_name !~ '^[A-Za-z0-9][A-Za-z0-9 ''&.-]{1,59}$' or public.clean_line(v_name, 60) is null then
    return jsonb_build_object('ok', false, 'why', 'Club names are 2 to 60 letters, numbers, spaces and . & '' -');
  end if;
  if exists (select 1 from public.clubs c where c.asked_by = auth.uid() and c.status = 'pending') then
    return jsonb_build_object('ok', false, 'why', 'You already asked for a club. Skate Lodge will look at it soon.');
  end if;
  if not public.safety_try('club', 3) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for today.');
  end if;
  insert into public.clubs (name, asked_by) values (v_name, auth.uid());
  return jsonb_build_object('ok', true);
end;
$$;

create function public.club_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'by', public.name_of(c.asked_by), 'at', c.asked_at) order by c.asked_at)
                   from public.clubs c where c.status = 'pending'), '[]'::jsonb);
end;
$$;

create function public.decide_club(p_id bigint, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c record;
begin
  perform public.owner_check();
  select * into c from public.clubs where id = p_id and status = 'pending' for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) and c.asked_by is not null then
    update public.clubs set status = 'approved' where id = p_id;
    insert into public.club_members (club_id, user_id, role) values (p_id, c.asked_by, 'admin');
    insert into public.club_history (club_id, actor, action) values (p_id, 'Skate Lodge', 'approved the club, with ' || public.name_of(c.asked_by) || ' as its admin');
  else
    update public.clubs set status = 'declined' where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- invites ----------

create function public.make_club_invite(p_club bigint, p_role text)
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
    v_code := v_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  insert into public.club_invites (code, club_id, role, made_by, expires_at) values (v_code, p_club, p_role, auth.uid(), v_until);
  perform public.club_log(p_club, 'made an invite as ' || p_role);
  return jsonb_build_object('ok', true, 'code', v_code, 'expires_at', v_until);
end;
$$;

-- Joining: once, before it runs out, in the invite's role. A coach's skater invite links the student to that coach.
-- A wrong, used, old or blocked code all answer the same.
create function public.use_club_invite(p_code text)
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
  update public.club_invites set used_at = now(), used_by = me where code = inv.code;
  insert into public.club_members (club_id, user_id, role) values (inv.club_id, me, inv.role)
    on conflict (club_id, user_id) do update set role = case
      when (rank_of ->> excluded.role)::int > (rank_of ->> public.club_members.role)::int then excluded.role else public.club_members.role end;
  select m.role into maker_role from public.club_members m where m.club_id = inv.club_id and m.user_id = inv.made_by;
  -- Only a coach's skater invite links a student; an admin's invite just adds a member.
  if inv.role = 'skater' and maker_role = 'coach' then
    insert into public.coach_links (coach, student, club_id) values (inv.made_by, me, inv.club_id) on conflict do nothing;
    insert into public.coach_shares (student, coach) values (me, inv.made_by) on conflict do nothing;
  end if;
  insert into public.club_history (club_id, actor, action)
    values (inv.club_id, public.name_of(me), 'joined as ' || inv.role || ', invited by ' || public.name_of(inv.made_by));
  return jsonb_build_object('ok', true, 'club', inv.name, 'role', inv.role,
    'coach', case when inv.role = 'skater' and maker_role = 'coach' then public.name_of(inv.made_by) end);
end;
$$;

create function public.leave_club(p_club bigint)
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
  delete from public.club_members m where m.club_id = p_club and m.user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create function public.remove_member(p_club bigint, p_username text)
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
  delete from public.club_members m where m.club_id = p_club and m.user_id = other;
  perform public.club_log(p_club, 'removed ' || public.name_of(other));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- seeing clubs ----------

create function public.my_clubs()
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
    'asked', (select jsonb_build_object('name', c.name, 'status', c.status) from public.clubs c
      where c.asked_by = auth.uid() and c.status in ('pending', 'declined') order by c.asked_at desc limit 1));
end;
$$;

-- Members only: usernames, roles and colours, never emails, ages or rinks. Blocked either way and paused don't show.
create function public.club_roster(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := public.my_role(p_club);
begin
  perform public.ready_or_stop();
  if me is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'role', me,
    'name', (select c.name from public.clubs c where c.id = p_club),
    'members', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'role', m.role,
        'me', m.user_id = auth.uid(), 'my_coach', exists (select 1 from public.coach_links l where l.coach = m.user_id and l.student = auth.uid()))
        order by (m.role = 'skater'), p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      where m.club_id = p_club and p.closed_at is null and (m.user_id = auth.uid() or not public.is_blocked_between(auth.uid(), m.user_id))), '[]'::jsonb),
    'history', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc)
        from (select * from public.club_history h where h.club_id = p_club order by h.at desc limit 50) h), '[]'::jsonb) end);
end;
$$;

-- Clubmates may open each other's profiles, as friends can (the owner, 2026-11-30: "clubmates later").
create or replace function public.friend_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
  p record;
  st jsonb;
  clubmates boolean;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  if other is null or other = me or public.is_blocked_between(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  clubmates := exists (select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id
                       join public.clubs c on c.id = a.club_id and c.status = 'approved'
                       where a.user_id = me and b.user_id = other);
  if not public.are_friends(me, other) and not clubmates then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.profiles where id = other;
  if p.closed_at is not null then
    return jsonb_build_object('ok', false);
  end if;
  st := public.look_state(other);
  return jsonb_build_object('ok', true,
    'username', p.username, 'colour', p.avatar_colour, 'title', p.title,
    'picture', p.picture, 'ring', p.ring_colour, 'charm', p.charm,
    'level', st -> 'level', 'badge_count', jsonb_array_length(st -> 'badges'),
    'badges', coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements_text(st -> 'badges') x limit 4) y), '[]'::jsonb),
    'stamps', (select count(*) from public.rink_stamps s where s.user_id = other),
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

-- Clubmates may ask a skater of 13 to 17 to be friends (already decided), as well as friends of friends.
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
    near := public.friends_of_friends(asker, target) or exists (
      select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id
        join public.clubs c on c.id = a.club_id and c.status = 'approved'
      where a.user_id = asker and b.user_id = target);
    return near;
  end if;
  return true;
end;
$$;

-- ---------- the student ----------

create function public.set_coach_shares(p_coach text, p_sessions boolean, p_skills boolean, p_landed boolean, p_homework boolean, p_notes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c uuid := public.account_of(p_coach);
begin
  perform public.ready_or_stop();
  update public.coach_shares s set sessions = coalesce(p_sessions, false), skills = coalesce(p_skills, false),
    landed = coalesce(p_landed, false), homework = coalesce(p_homework, false), notes = coalesce(p_notes, false)
  where s.student = auth.uid() and s.coach = c;
  return jsonb_build_object('ok', found);
end;
$$;

-- Ends a coach's access at once. The student keeps the homework and cue cards. The coach isn't told why.
create function public.unlink_coach(p_coach text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c uuid := public.account_of(p_coach);
  v_club bigint;
begin
  perform public.ready_or_stop();
  delete from public.coach_links l where l.coach = c and l.student = auth.uid() returning l.club_id into v_club;
  delete from public.coach_shares s where s.coach = c and s.student = auth.uid();
  if v_club is not null then
    perform public.club_log(v_club, 'stopped being coached by ' || public.name_of(c));
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- A student's coaches, what each may see, the homework (with whether it's done) and the newest cue cards.
create function public.my_coaching()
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
      where h.student = me and h.week >= date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date - 28), '[]'::jsonb),
    'cues', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'coach', public.name_of(c.coach), 'cues', to_jsonb(c.cues), 'at', c.at) order by c.at desc)
      from (select * from public.cue_cards c where c.student = me order by c.at desc limit 5) c), '[]'::jsonb));
end;
$$;

-- A cue card goes to the owner's review as a report on the coach, with the cue as the note.
create function public.report_cue(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c record;
begin
  perform public.ready_or_stop();
  select * into c from public.cue_cards where id = p_id and student = auth.uid();
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  return public.report_account(public.name_of(c.coach), 'other', left('Cue card: ' || array_to_string(c.cues, ' / '), 200), false);
end;
$$;

-- ---------- the coach ----------

create function public.my_students()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'since', l.since,
      'club', (select c.name from public.clubs c where c.id = l.club_id)) order by p.username)
    from public.coach_links l join public.profiles p on p.id = l.student
    where l.coach = auth.uid() and public.linked_coach(auth.uid(), l.student)), '[]'::jsonb);
end;
$$;

-- Only the lines the student turned on, by day, before today (Pacific), the last 28 days. Never a rink, start time or
-- session id.
create function public.coach_view(p_student text)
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
        group by s.date) x), '[]'::jsonb) end,
    'homework', case when sh.homework then coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'skill', h.skill_id,
        'target_landed', h.target_landed, 'target_of', h.target_of, 'target_stars', h.target_stars, 'week', h.week, 'done', d.done_day) order by h.week desc, h.id)
      from public.homework h left join public.homework_done(st) d on d.id = h.id
      where h.student = st and h.coach = me and h.week >= date_trunc('week', today)::date - 28), '[]'::jsonb) end);
end;
$$;

create function public.give_homework(p_student text, p_skill text, p_target_landed integer, p_target_of integer, p_target_stars integer, p_week date)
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

create function public.send_cue_card(p_student text, p_cues text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  st uuid := public.account_of(p_student);
  clean text[] := '{}';
  t text;
  v_club bigint;
begin
  perform public.ready_or_stop();
  if st is null or not public.linked_coach(me, st) then
    return jsonb_build_object('ok', false, 'why', 'Not your student.');
  end if;
  if coalesce(cardinality(p_cues), 0) not between 1 and 3 then
    return jsonb_build_object('ok', false, 'why', 'One to three cues.');
  end if;
  foreach t in array p_cues loop
    if public.clean_line(t, 80) is null then
      return jsonb_build_object('ok', false, 'why', 'Each cue is 1 to 80 characters, in plain words.');
    end if;
    clean := clean || public.clean_line(t, 80);
  end loop;
  if not public.safety_try('cue', 30) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for today.');
  end if;
  insert into public.cue_cards (coach, student, cues) values (me, st, clean);
  delete from public.cue_cards c where c.student = st and c.id not in (select k.id from public.cue_cards k where k.student = st order by k.at desc limit 20);
  select l.club_id into v_club from public.coach_links l where l.coach = me and l.student = st;
  perform public.club_log(v_club, 'sent a cue card to ' || public.name_of(st) || ': ' || array_to_string(clean, ' / '));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.my_role(bigint), public.name_of(uuid), public.club_log(bigint, text), public.linked_coach(uuid, uuid),
  public.unlink_in_club(bigint, uuid), public.on_block_coaching(), public.clean_line(text, integer), public.homework_done(uuid),
  public.homework_items(uuid) from public, anon, authenticated;
revoke execute on function public.all_items(uuid) from public, anon, authenticated;
revoke execute on function public.ask_for_club(text), public.club_requests(), public.decide_club(bigint, boolean),
  public.make_club_invite(bigint, text), public.use_club_invite(text), public.leave_club(bigint), public.remove_member(bigint, text),
  public.my_clubs(), public.club_roster(bigint), public.set_coach_shares(text, boolean, boolean, boolean, boolean, boolean),
  public.unlink_coach(text), public.my_coaching(), public.report_cue(bigint), public.my_students(), public.coach_view(text),
  public.give_homework(text, text, integer, integer, integer, date), public.send_cue_card(text, text[]) from public, anon;
grant execute on function public.ask_for_club(text), public.club_requests(), public.decide_club(bigint, boolean),
  public.make_club_invite(bigint, text), public.use_club_invite(text), public.leave_club(bigint), public.remove_member(bigint, text),
  public.my_clubs(), public.club_roster(bigint), public.set_coach_shares(text, boolean, boolean, boolean, boolean, boolean),
  public.unlink_coach(text), public.my_coaching(), public.report_cue(bigint), public.my_students(), public.coach_view(text),
  public.give_homework(text, text, integer, integer, integer, date), public.send_cue_card(text, text[]) to authenticated;
