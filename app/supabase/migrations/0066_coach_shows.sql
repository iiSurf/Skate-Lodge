-- A coach films a skill for their own students (the owner, 2026-12-01 and 2026-12-23; drawing design/coach-shows.jpg,
-- "Yes, build it"). The plan, and "What could a stranger do with this?", are in LOG.md under 2026-12-23. The rules are
-- SECURITY.md section 7.
--
-- Only the coach's own linked students, and of those only the ones the coach ticked, can ever watch one. The file is in the
-- same private bucket as clips sent to a coach (0044), which no policy opens: api/coach-clip.js hands out a link for one
-- path that works for minutes, and only after these functions say yes. It is deleted when the coach deletes it; a student
-- who unlinks or blocks the coach, or leaves the club, loses it in the same step. One a student reported is held for the
-- owner to look at, for 30 days at most. The 3-D skater made from it is numbers only, never a picture.
-- To switch it all off: update public.kill_switches set enabled = false where name = 'coach_shows';

insert into public.kill_switches (name, enabled) values ('coach_shows', true) on conflict (name) do nothing;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode', 'clipstart', 'life', 'fundraiser', 'date', 'order', 'orderpic', 'hours', 'approve', 'show', 'showstart', 'showwatch', 'showopen'));

alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of', 'opened the reported messages of', 'opened a reported photo of', 'kept a reported photo of', 'made a new-password code for',
    'opened a reported video of', 'kept a reported video of', 'deleted a reported video of', 'found nothing wrong with a video of'));

-- ---------- tables ----------

create table public.coach_shows (
  id uuid primary key default gen_random_uuid(),
  coach uuid not null references auth.users on delete cascade,
  skill text not null check (char_length(skill) between 1 and 80),
  status text not null default 'uploading' check (status in ('uploading', 'ready')),
  -- Read from the stored file itself by the server before the video is ready; the coach's own claim until then.
  bytes integer not null check (bytes between 1 and 31457280),
  seconds numeric(5, 2) not null check (seconds > 0 and seconds <= 20.5),
  fps numeric(5, 2) not null check (fps between 20 and 240),
  -- Taps from our own list (show_cues), never typed words.
  cues text[] not null default '{}' check (cardinality(cues) <= 3),
  -- A small still picture for the lists: a JPEG the server built again from only the parts a picture needs, in base64.
  still text check (still ~ '^[A-Za-z0-9+/]+={0,2}$' and char_length(still) <= 60000),
  -- The coach's movement for the 3-D skater, numbers only (clean_moves), or null when the tracker didn't find enough.
  moves jsonb,
  at timestamptz not null default now()
);
create index coach_shows_coach on public.coach_shows (coach, at desc);

-- Who a coach ticked. Unticked, the row stays with "chosen" off, so a student who took the video off their card doesn't get
-- it back when the coach ticks them again.
create table public.coach_show_people (
  show_id uuid not null references public.coach_shows on delete cascade,
  student uuid not null references auth.users on delete cascade,
  chosen boolean not null default true,
  hidden boolean not null default false,
  primary key (show_id, student)
);
create index coach_show_people_student on public.coach_show_people (student);

create table public.coach_show_reports (
  id bigint generated always as identity primary key,
  show_id uuid not null references public.coach_shows on delete cascade,
  -- Empty once the reporter's account is deleted: the report, and the video held for it, still count.
  reporter uuid references auth.users on delete set null,
  coach_name text not null,
  at timestamptz not null default now(),
  unique (show_id, reporter)
);

-- Every link to upload with that has been given out, for as long as it might still work (tidy_shows). A coach who starts one
-- and deletes it could still send a file with the link, so each counts as a full file until then (show_room).
create table public.coach_show_links (
  id uuid primary key,
  coach uuid not null references auth.users on delete cascade,
  at timestamptz not null default now()
);

-- A reported video whose own row is gone (the coach deleted it, or their account), for the owner to look at: 30 days, or a
-- year when the owner keeps it because the law asks.
create table public.coach_shows_held (
  id uuid primary key,
  path text not null,
  until timestamptz not null,
  kept boolean not null default false,
  item jsonb not null
);

alter table public.coach_shows enable row level security;
alter table public.coach_show_people enable row level security;
alter table public.coach_show_reports enable row level security;
alter table public.coach_shows_held enable row level security;
alter table public.coach_show_links enable row level security;
revoke all on public.coach_shows, public.coach_show_people, public.coach_show_reports, public.coach_shows_held, public.coach_show_links from public, anon, authenticated;

-- ---------- helpers (server functions only) ----------

create function public.shows_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'coach_shows'), false);
$$;

-- The cues a coach can tap: the page's list (js/coachclip/cues.js), and a test holds the two together.
create function public.show_cues()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['Knees bent on landing', 'Arms in fast', 'Look up', 'Check the free leg', 'Stay on the edge', 'Hold the landing', 'Push from the knee', 'Breathe and relax'];
$$;

-- The coach's movement: { fps, air: [from, to] or null, frames: [ [57 whole numbers] or null, ... ] }. Each frame is 19
-- points of the body, across, up and toward the camera, in millimetres from the hips. Anything else is null. The numbers
-- are checked before their text is ever written out, so neither a huge number nor a nought with 16,000 places after the
-- point (which "0e-16000" is) can fill the memory (the review, 2026-12-23).
create function public.clean_moves(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  n integer;
  v_air jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or coalesce(jsonb_typeof(p -> 'frames'), '') <> 'array' or coalesce(jsonb_typeof(p -> 'fps'), '') <> 'number' then
    return null;
  end if;
  n := jsonb_array_length(p -> 'frames');
  if n not between 10 and 640 or (p -> 'fps')::numeric not between 10 and 60 then
    return null;
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'frames') f(v) where not (case jsonb_typeof(f.v) when 'null' then true
      when 'array' then jsonb_array_length(f.v) = 57 and not exists (select 1 from jsonb_array_elements(f.v) x(v)
        where case when jsonb_typeof(x.v) = 'number' then (x.v)::numeric not between -3000 and 3000 or scale((x.v)::numeric) > 0 else true end)
      else false end)) then
    return null;
  end if;
  if (select count(*) from jsonb_array_elements(p -> 'frames') f(v) where jsonb_typeof(f.v) = 'array') < 10 or octet_length((p -> 'frames')::text) > 400000 then
    return null;
  end if;
  v_air := p -> 'air';
  if v_air is not null and jsonb_typeof(v_air) <> 'null' then
    if jsonb_typeof(v_air) <> 'array' or jsonb_array_length(v_air) <> 2 or coalesce(jsonb_typeof(v_air -> 0), '') <> 'number' or coalesce(jsonb_typeof(v_air -> 1), '') <> 'number' then
      return null;
    end if;
    if (v_air -> 0)::numeric not between 0 and n or (v_air -> 1)::numeric not between 0 and n or (v_air -> 0)::numeric >= (v_air -> 1)::numeric then
      return null;
    end if;
    v_air := jsonb_build_array(round((v_air -> 0)::numeric), round((v_air -> 1)::numeric));
  else
    v_air := 'null'::jsonb;
  end if;
  return jsonb_build_object('fps', round((p -> 'fps')::numeric, 2), 'air', v_air, 'frames', p -> 'frames');
end;
$$;

-- Whether there's room for one more file of this size: null, or why not. 600 MB for everyone together and 200 MB for one
-- coach, with the ones held for the owner, so the store can never fill and stop clips and photos too. A link that may still
-- work counts as the biggest file the store takes (50 MB), and a coach has 6 of those at most. One at a time, everyone.
create function public.show_room(p_coach uuid, p_id uuid, p_bytes integer)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_all bigint;
  v_mine bigint;
  v_links integer;
  v_my_links integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('coach_show_room', 0));
  select coalesce(sum(x.bytes), 0), coalesce(sum(x.bytes) filter (where x.coach = p_coach), 0) into v_all, v_mine from (
    select s.coach, s.bytes::bigint as bytes from public.coach_shows s where s.status = 'ready'
    union all
    select (h.item ->> 'uid')::uuid, (h.item ->> 'bytes')::bigint from public.coach_shows_held h where not exists (select 1 from public.coach_shows s where s.id = h.id)) x;
  select count(*), count(*) filter (where l.coach = p_coach) into v_links, v_my_links from public.coach_show_links l
    where l.id <> p_id and l.at > now() - interval '3 hours' and not exists (select 1 from public.coach_shows s where s.id = l.id and s.status = 'ready');
  if v_mine + p_bytes > 209715200 then
    return 'fullmine';
  elsif v_my_links >= 6 then
    return 'waiting';
  elsif v_all + v_links * 52428800::bigint + p_bytes > 629145600 then
    return 'full';
  end if;
  return null;
end;
$$;

-- The one a caller may watch: their own, or one they were ticked for, still have, and whose coach is still theirs.
create function public.show_for_me(p_id uuid)
returns public.coach_shows
language sql
stable
security definer
set search_path = ''
as $$
  select s.* from public.coach_shows s
    where s.id = p_id and s.status = 'ready' and public.shows_on()
      and (s.coach = auth.uid() or (public.clip_pair(s.coach, auth.uid())
        and exists (select 1 from public.coach_show_people p where p.show_id = s.id and p.student = auth.uid() and p.chosen and not p.hidden)));
$$;

-- The accounts behind these usernames, or null if one of them isn't this coach's own student now.
create function public.show_students(p_students text[])
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v uuid[];
begin
  if coalesce(cardinality(p_students), 0) > 300 then
    return null;
  end if;
  select coalesce(array_agg(distinct a.id), '{}') into v from unnest(coalesce(p_students, '{}')) n(name) cross join lateral (select public.account_of(n.name) as id) a;
  if exists (select 1 from unnest(v) u(id) where u.id is null or not public.clip_pair(auth.uid(), u.id)) then
    return null;
  end if;
  return v;
end;
$$;

-- Whatever ended a video (the coach, their account, a send that never finished), its file goes on the list to delete, unless
-- a student reported it: then it's held for the owner. Before the row goes, while its reports are still there.
create function public.on_show_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
  v_name text;
begin
  if exists (select 1 from public.coach_shows_held h where h.id = old.id) then
    return old;
  end if;
  select count(*), max(r.coach_name) into n, v_name from public.coach_show_reports r where r.show_id = old.id;
  if n > 0 and old.status = 'ready' then
    insert into public.coach_shows_held (id, path, until, item) values (old.id, public.clip_path(old.coach, old.id), now() + interval '30 days',
      jsonb_build_object('coach', v_name, 'uid', old.coach, 'skill', old.skill, 'seconds', old.seconds, 'at', old.at, 'reports', n, 'bytes', old.bytes, 'still', old.still));
  else
    insert into public.coach_clip_trash (path, keep_until) values (public.clip_path(old.coach, old.id), greatest(now(), old.at + interval '3 hours'))
      on conflict (path) do update set keep_until = greatest(public.coach_clip_trash.keep_until, excluded.keep_until);
  end if;
  -- One that never arrived gives its try back, on the day it was sent (as 0059 does for clips).
  if old.status = 'uploading' then
    update public.safety_tries t set n = greatest(t.n - 1, 0) where t.user_id = old.coach and t.kind = 'show'
      and t.day = (old.at at time zone 'America/Los_Angeles')::date;
  end if;
  return old;
end;
$$;
create trigger on_show_gone before delete on public.coach_shows for each row execute function public.on_show_gone();

-- Every way a coach link ends deletes that link's row (0044), and that student is unticked on all of the coach's videos. The
-- row stays: a video they took off their card doesn't come back if they link again, and they can still report it.
create function public.on_link_gone_shows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.coach_show_people p set chosen = false from public.coach_shows s where s.id = p.show_id and s.coach = old.coach and p.student = old.student and p.chosen;
  return old;
end;
$$;
create trigger on_link_gone_shows after delete on public.coach_links for each row execute function public.on_link_gone_shows();

-- ---------- the coach ----------

-- Starts one: every rule is checked, then the page gets a link to upload to this path (server/clips.js). Ten a day that
-- arrive, 20 kept, and room in the store (show_room), looked at again when the file's real size is known (show_ready).
create function public.show_start(p_skill text, p_bytes integer, p_seconds numeric, p_fps numeric, p_cues text[], p_students text[], p_moves jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_people uuid[];
  v_moves jsonb;
  v_id uuid := gen_random_uuid();
  v_why text;
begin
  perform public.ready_or_stop();
  if not public.shows_on() or not public.is_adult(me) then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coach_show:' || me::text, 0));
  v_people := public.show_students(p_students);
  if v_people is null or cardinality(v_people) = 0 then
    return jsonb_build_object('ok', false, 'why', 'student');
  end if;
  if not public.is_skill(p_skill) then
    return jsonb_build_object('ok', false, 'why', 'skill');
  end if;
  if p_bytes is null or p_bytes not between 1 and 31457280 then
    return jsonb_build_object('ok', false, 'why', 'size');
  end if;
  if p_seconds is null or round(p_seconds, 2) <= 0 or p_seconds > 20.5 then
    return jsonb_build_object('ok', false, 'why', 'length');
  end if;
  if p_fps is null or p_fps < 20 or p_fps > 240 then
    return jsonb_build_object('ok', false, 'why', 'fps');
  end if;
  if coalesce(cardinality(p_cues), 0) > 3 or not coalesce(p_cues, '{}') <@ public.show_cues() or array_position(p_cues, null) is not null
     or (select count(distinct c) from unnest(p_cues) c) <> coalesce(cardinality(p_cues), 0) then
    return jsonb_build_object('ok', false, 'why', 'cues');
  end if;
  v_moves := public.clean_moves(p_moves);
  if p_moves is not null and jsonb_typeof(p_moves) <> 'null' and v_moves is null then
    return jsonb_build_object('ok', false, 'why', 'moves');
  end if;
  if (select count(*) from public.coach_shows s where s.coach = me) >= 20 then
    return jsonb_build_object('ok', false, 'why', 'keptshows');
  end if;
  v_why := public.show_room(me, v_id, p_bytes);
  if v_why is not null then
    return jsonb_build_object('ok', false, 'why', v_why);
  end if;
  if not public.safety_try('show', 10) then
    update public.safety_tries t set n = 10 where t.user_id = me and t.kind = 'show' and t.day = public.la_today() and t.n > 10;
    return jsonb_build_object('ok', false, 'why', 'showtoday');
  end if;
  if not public.safety_try('showstart', 16) then
    return jsonb_build_object('ok', false, 'why', 'showtoday');
  end if;
  insert into public.coach_shows (id, coach, skill, bytes, seconds, fps, cues, moves)
    values (v_id, me, p_skill, p_bytes, p_seconds, round(p_fps, 2), coalesce(p_cues, '{}'), v_moves);
  insert into public.coach_show_links (id, coach) values (v_id, me);
  insert into public.coach_show_people (show_id, student) select v_id, u from unnest(v_people) u;
  return jsonb_build_object('ok', true, 'id', v_id, 'path', public.clip_path(me, v_id));
end;
$$;

create function public.show_pending(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_build_object('ok', true, 'path', public.clip_path(s.coach, s.id))
    from public.coach_shows s where s.id = p_id and s.coach = auth.uid() and s.status = 'uploading' and s.at > now() - interval '2 hours' and public.shows_on()),
    jsonb_build_object('ok', false));
end;
$$;

-- The server's own two steps, after it has read the stored file (server/clips.js): keep it, or not.
create function public.show_ready(p_id uuid, p_bytes integer, p_seconds numeric, p_fps numeric, p_still text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_why text;
begin
  if p_bytes is null or p_bytes not between 1 and 31457280 or p_seconds is null or round(p_seconds, 2) <= 0 or p_seconds > 20.5
     or p_fps is null or p_fps < 20 or p_fps > 240 then
    delete from public.coach_shows s where s.id = p_id and s.status = 'uploading';
    return jsonb_build_object('ok', false);
  end if;
  -- The size was only the coach's word until now.
  select public.show_room(s.coach, s.id, p_bytes) into v_why from public.coach_shows s where s.id = p_id and s.status = 'uploading';
  if v_why is not null then
    delete from public.coach_shows s where s.id = p_id and s.status = 'uploading';
    return jsonb_build_object('ok', false, 'why', v_why);
  end if;
  update public.coach_shows s set status = 'ready', bytes = p_bytes, seconds = round(p_seconds, 2), fps = round(p_fps, 2), still = p_still, at = now()
    where s.id = p_id and s.status = 'uploading' and s.at > now() - interval '2 hours' and public.shows_on()
      and exists (select 1 from public.profiles p where p.id = s.coach and p.closed_at is null and p.age_band = '18+');
  return jsonb_build_object('ok', found);
end;
$$;
create function public.show_refuse(p_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.coach_shows s where s.id = p_id and s.status = 'uploading';
$$;

-- What this coach has shown, newest first, and who sees each now. "on" is false for anyone who can't show one.
create function public.shows_by_me()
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
  if not public.shows_on() or not public.is_adult(me) then
    return '{"on": false, "shows": []}'::jsonb;
  end if;
  return jsonb_build_object('on', true, 'shows', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'skill', s.skill, 'seconds', s.seconds, 'fps', s.fps,
      'cues', to_jsonb(s.cues), 'at', s.at, 'still', s.still,
      'students', coalesce((select jsonb_agg(public.name_of(p.student) order by public.name_of(p.student)) from public.coach_show_people p
        where p.show_id = s.id and p.chosen and public.clip_pair(me, p.student)), '[]'::jsonb)) order by s.at desc)
    from public.coach_shows s where s.coach = me and s.status = 'ready'), '[]'::jsonb));
end;
$$;

-- Changes who sees one. Nobody at all is allowed: the coach keeps it for later.
create function public.show_who(p_id uuid, p_students text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_people uuid[];
begin
  perform public.ready_or_stop();
  perform 1 from public.coach_shows s where s.id = p_id and s.coach = me and s.status = 'ready' and public.shows_on() for update;
  if not found or not public.is_adult(me) then
    return jsonb_build_object('ok', false, 'why', 'show');
  end if;
  v_people := public.show_students(p_students);
  if v_people is null then
    return jsonb_build_object('ok', false, 'why', 'student');
  end if;
  update public.coach_show_people p set chosen = p.student = any (v_people) where p.show_id = p_id and p.chosen <> (p.student = any (v_people));
  insert into public.coach_show_people (show_id, student) select p_id, u from unnest(v_people) u on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.show_delete(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.coach_shows s where s.id = p_id and s.coach = auth.uid();
  return jsonb_build_object('ok', found);
end;
$$;

-- ---------- the student ----------

-- What this skater's coaches have shown them, newest first: all of it, or one skill's. The still pictures of the first 4 only.
create function public.shows_for_me(p_skill text default null)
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
  if not public.shows_on() then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'coach', public.name_of(x.coach), 'skill', x.skill, 'seconds', x.seconds, 'fps', x.fps,
      'cues', to_jsonb(x.cues), 'at', x.at, 'still', case when x.nth <= 4 then x.still end) order by x.nth)
    from (select s.*, row_number() over (order by s.at desc, s.id) as nth from public.coach_shows s join public.coach_show_people p on p.show_id = s.id
      where p.student = me and p.chosen and not p.hidden and s.status = 'ready' and (p_skill is null or s.skill = p_skill) and public.clip_pair(s.coach, me)) x
    where x.nth <= 60), '[]'::jsonb);
end;
$$;

-- One of them with the movement for the 3-D skater, for its student or its coach. 300 a day: each can be 400 KB.
create function public.show_detail(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.coach_shows;
begin
  perform public.ready_or_stop();
  s := public.show_for_me(p_id);
  if s.id is null then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('showopen', 300) then
    return jsonb_build_object('ok', false, 'why', 'watched');
  end if;
  return jsonb_build_object('ok', true, 'moves', s.moves);
end;
$$;

-- The file's path, for the server to make a 2-minute link from. A day's links for one person are counted in megabytes, 240 at
-- most: about 150 looks at a usual video, or 8 at the biggest. The plan's traffic is 5 GB a month for everyone.
create function public.show_access(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.coach_shows;
  v_mb integer;
begin
  perform public.ready_or_stop();
  s := public.show_for_me(p_id);
  if s.id is null then
    return jsonb_build_object('ok', false, 'why', 'show');
  end if;
  v_mb := ceil(s.bytes / 1048576.0);
  insert into public.safety_tries as t (user_id, day, kind, n) values (auth.uid(), public.la_today(), 'showwatch', v_mb)
    on conflict (user_id, day, kind) do update set n = t.n + v_mb where t.n + v_mb <= 240;
  if not found then
    return jsonb_build_object('ok', false, 'why', 'watched');
  end if;
  return jsonb_build_object('ok', true, 'path', public.clip_path(s.coach, s.id));
end;
$$;

-- Off this student's card for good. The coach isn't told, and still sees them on the list of who it was for.
create function public.show_hide(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  update public.coach_show_people p set hidden = true where p.show_id = p_id and p.student = auth.uid();
  return jsonb_build_object('ok', found);
end;
$$;

-- Reported: it reaches the owner's review, it's off this student's card, and it's held for the owner even if the coach
-- deletes it. Any student who was ever shown it can, also after taking it off, blocking the coach or leaving them: nobody has
-- to keep seeing something to report it. The coach can't delete it in the middle of this (the lock). An earlier report's words and reason stay (as keep_report does, 0054).
create function public.report_show(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.coach_shows;
  v_name text;
  old_reason text;
  old_note text;
  r jsonb;
begin
  perform public.ready_or_stop();
  select x.* into s from public.coach_shows x where x.id = p_id and x.status = 'ready' and x.coach <> me
    and exists (select 1 from public.coach_show_people p where p.show_id = x.id and p.student = me) for key share of x;
  if s.id is null then
    return jsonb_build_object('ok', false, 'why', 'show');
  end if;
  v_name := public.name_of(s.coach);
  select a.reason, a.note into old_reason, old_note from public.account_reports a where a.reporter = me and a.reported = s.coach;
  r := public.report_account(v_name, coalesce(old_reason, 'other'), coalesce(old_note, 'A coach''s video of a skill: ' || s.skill), false);
  if not coalesce((r ->> 'ok')::boolean, false) then
    return r;
  end if;
  insert into public.coach_show_reports (show_id, reporter, coach_name) values (s.id, me, v_name) on conflict do nothing;
  update public.coach_show_people p set hidden = true where p.show_id = s.id and p.student = me;
  return jsonb_build_object('ok', true);
end;
$$;

-- "Download everything": what a coach showed, and what a student was shown. The video itself is a file to watch, not data.
create function public.my_coach_videos()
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
    'shown_by_you', coalesce((select jsonb_agg(jsonb_build_object('skill', s.skill, 'status', s.status, 'seconds', s.seconds, 'fps', s.fps, 'bytes', s.bytes,
        'cues', to_jsonb(s.cues), 'moves', s.moves, 'at', s.at,
        'students', coalesce((select jsonb_agg(public.name_of(p.student) order by public.name_of(p.student)) from public.coach_show_people p
          where p.show_id = s.id and p.chosen and public.clip_pair(me, p.student)), '[]'::jsonb)) order by s.at)
      from public.coach_shows s where s.coach = me), '[]'::jsonb),
    'shown_to_you', coalesce((select jsonb_agg(jsonb_build_object('coach', public.name_of(s.coach), 'skill', s.skill, 'seconds', s.seconds,
        'cues', to_jsonb(s.cues), 'at', s.at, 'off_your_card', p.hidden) order by s.at)
      from public.coach_shows s join public.coach_show_people p on p.show_id = s.id
      where p.student = me and p.chosen and s.status = 'ready' and public.clip_pair(s.coach, me)), '[]'::jsonb));
end;
$$;

-- ---------- the owner's review ----------

create function public.owner_shows()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_agg(x.v order by x.v ->> 'reported' desc) from (
    select jsonb_build_object('id', s.id, 'coach', public.name_of(s.coach), 'skill', s.skill, 'seconds', s.seconds, 'at', s.at, 'reports', count(*), 'reported', max(r.at),
        'gone', false, 'kept', exists (select 1 from public.coach_shows_held h where h.id = s.id and h.kept)) v
      from public.coach_shows s join public.coach_show_reports r on r.show_id = s.id group by s.id
    union all
    select h.item - 'uid' - 'email' - 'still' - 'bytes' || jsonb_build_object('id', h.id, 'reported', h.item ->> 'at', 'gone', true, 'kept', h.kept, 'until', h.until) from public.coach_shows_held h
      where not exists (select 1 from public.coach_shows s where s.id = h.id)) x), '[]'::jsonb);
end;
$$;

-- Its path, for a 2-minute link, and its small still picture, only for one that was reported. The still comes from the coach's
-- phone beside the video and is what a student sees first, so the owner looks at both. Each opening is written down first.
create function public.owner_show(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_path text;
  v_name text;
  v_still text;
begin
  perform public.owner_check();
  select public.clip_path(s.coach, s.id), public.name_of(s.coach), s.still into v_path, v_name, v_still from public.coach_shows s
    where s.id = p_id and s.status = 'ready' and exists (select 1 from public.coach_show_reports r where r.show_id = s.id);
  if v_path is null then
    select h.path, h.item ->> 'coach', h.item ->> 'still' into v_path, v_name, v_still from public.coach_shows_held h where h.id = p_id;
  end if;
  if v_path is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.owner_actions (action, username) values ('opened a reported video of', v_name);
  return jsonb_build_object('ok', true, 'path', v_path, 'still', v_still);
end;
$$;

-- Looked at: nothing wrong with it (it stays with the coach's other students), or deleted for everyone.
create function public.owner_show_done(p_id uuid, p_delete boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform public.owner_check();
  select coalesce((select max(r.coach_name) from public.coach_show_reports r where r.show_id = p_id), (select h.item ->> 'coach' from public.coach_shows_held h where h.id = p_id)) into v_name;
  if v_name is null then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.coach_show_reports r where r.show_id = p_id;
  if coalesce(p_delete, false) then
    delete from public.coach_shows s where s.id = p_id;
  end if;
  -- One held only for this look goes now; one kept because the law asks stays its year.
  with gone as (delete from public.coach_shows_held h where h.id = p_id and not h.kept returning h.path, h.item)
    insert into public.coach_clip_trash (path, keep_until) select g.path, greatest(now(), (g.item ->> 'at')::timestamptz + interval '3 hours') from gone g on conflict (path) do nothing;
  insert into public.owner_actions (action, username) values (case when coalesce(p_delete, false) then 'deleted a reported video of' else 'found nothing wrong with a video of' end, v_name);
  return jsonb_build_object('ok', true);
end;
$$;

-- Kept, locked, for a year, only for a report the law asks for (MESSAGES.md): the file can't be deleted by the coach, by an
-- account ending, or by the clean-up until then. Nobody else sees it from this moment: it's off every card and the coach's list.
create function public.owner_keep_show(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform public.owner_check();
  insert into public.coach_shows_held as h (id, path, until, kept, item)
    select s.id, public.clip_path(s.coach, s.id), now() + interval '1 year', true, jsonb_build_object('coach', public.name_of(s.coach), 'uid', s.coach,
        'email', (select u.email from auth.users u where u.id = s.coach), 'skill', s.skill, 'seconds', s.seconds, 'at', s.at,
        'reports', (select count(*) from public.coach_show_reports r where r.show_id = s.id), 'bytes', s.bytes, 'still', s.still)
      from public.coach_shows s where s.id = p_id and exists (select 1 from public.coach_show_reports r where r.show_id = s.id)
    on conflict (id) do nothing;
  update public.coach_shows_held h set kept = true, until = greatest(h.until, now() + interval '1 year'),
      item = h.item || jsonb_build_object('email', coalesce(h.item ->> 'email', (select u.email from auth.users u where u.id = (h.item ->> 'uid')::uuid)))
    where h.id = p_id returning h.item ->> 'coach' into v_name;
  if v_name is null then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.coach_shows s where s.id = p_id;
  insert into public.owner_actions (action, username) values ('kept a reported video of', v_name);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- the clean-up (the job, four times a day) ----------

create function public.tidy_shows()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.coach_shows s where s.status = 'uploading' and s.at < now() - interval '3 hours';
  delete from public.coach_show_links l where l.at < now() - interval '3 hours';
  -- A held file whose time is up, unless the coach's own row is still there and still uses it.
  with gone as (delete from public.coach_shows_held h where h.until <= now() returning h.id, h.path)
    insert into public.coach_clip_trash (path, keep_until) select g.path, now() from gone g
      where not exists (select 1 from public.coach_shows s where s.id = g.id) on conflict (path) do nothing;
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.shows_on(), public.show_cues(), public.clean_moves(jsonb), public.show_for_me(uuid), public.show_students(text[]), public.show_room(uuid, uuid, integer),
  public.on_show_gone(), public.on_link_gone_shows(), public.show_ready(uuid, integer, numeric, numeric, text), public.show_refuse(uuid), public.tidy_shows()
  from public, anon, authenticated;
grant execute on function public.show_ready(uuid, integer, numeric, numeric, text), public.show_refuse(uuid), public.tidy_shows() to service_role;
revoke execute on function public.show_start(text, integer, numeric, numeric, text[], text[], jsonb), public.show_pending(uuid), public.shows_by_me(),
  public.show_who(uuid, text[]), public.show_delete(uuid), public.shows_for_me(text), public.show_detail(uuid), public.show_access(uuid), public.show_hide(uuid),
  public.report_show(uuid), public.my_coach_videos(), public.owner_shows(), public.owner_show(uuid), public.owner_show_done(uuid, boolean), public.owner_keep_show(uuid)
  from public, anon;
grant execute on function public.show_start(text, integer, numeric, numeric, text[], text[], jsonb), public.show_pending(uuid), public.shows_by_me(),
  public.show_who(uuid, text[]), public.show_delete(uuid), public.shows_for_me(text), public.show_detail(uuid), public.show_access(uuid), public.show_hide(uuid),
  public.report_show(uuid), public.owner_shows(), public.owner_show(uuid), public.owner_show_done(uuid, boolean), public.owner_keep_show(uuid)
  to authenticated;
grant execute on function public.my_coach_videos() to authenticated;
