-- Send a jump to your coach (the owner, 2026-11-20 and 2026-12-01; drawing design/coach-clip.html approved 2026-12-13 with
-- "Typed replies too"). The plan, and "What could a stranger do with this?", are in LOG.md under 2026-12-13. The rules are
-- SECURITY.md section 7.
--
-- A skater sends one Jump Lab clip, with its skeleton or the skeleton alone, to one coach linked to them through a club
-- invite. Only that skater and that coach can ever watch it. The video lives in a private Storage bucket that has no
-- policy at all: nobody reads or writes it directly. Our server functions (api/coach-clip.js) hand out a link for one
-- path that works for minutes, and only after these functions say yes, with the caller's own sign-in (two-step, a
-- profile, not paused). The coach answers with a drawing on one paused frame and up to 3 cues (the cue-card rules); the
-- skater answers with Got it, Add to tonight's plan, or a typed reply to that coach about that clip (280 characters, the
-- blocked-word check, reportable, deleted with the clip). Nothing here ever goes between two skaters.
--
-- Deleted after 30 days (tidy_logs, the job's four-times-a-day run), and at once when the skater deletes it, the coach
-- hides it, the link ends (unlink, a block either way, leaving or being removed from the club), or either account is
-- deleted: the row goes in the same step, so no new link can be handed out, and its file's path goes on a list the
-- server empties through the Storage API (at once from the page, and by the job as a second net).

-- ---------- the bucket: private, 50 MB, video only, and no policy ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coach-clips', 'coach-clips', false, 52428800, array['video/mp4', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['video/mp4', 'video/quicktime'];

-- ---------- tables ----------

create table public.coach_clips (
  id uuid primary key default gen_random_uuid(),
  student uuid not null references auth.users on delete cascade,
  coach uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('video', 'skeleton')),
  status text not null default 'uploading' check (status in ('uploading', 'ready')),
  -- Read from the stored file itself by the server before the clip is ready (clip_ready); the skater's own claim until then.
  bytes integer check (bytes between 1 and 52428800),
  seconds numeric(5, 2) check (seconds > 0 and seconds <= 20.5),
  fps numeric(5, 2) check (fps between 1 and 240),
  -- What Jump Lab measured, copied when sent. Never the rink, the note, or when it was filmed.
  jump_ref text check (char_length(jump_ref) <= 80),
  jump text not null check (jump in ('waltz', 'toe-loop', 'salchow', 'loop', 'flip', 'lutz', 'axel', 'other')),
  level smallint not null check (level between 1 and 4),
  outcome text check (outcome in ('landed', 'two-footed', 'stepped-out', 'under-rotated', 'popped', 'fell')),
  turns_low numeric(3, 1) check (turns_low between 0 and 9),
  turns_high numeric(3, 1) check (turns_high between 0 and 9),
  clear boolean,
  rough boolean,
  body_pct smallint check (body_pct between 0 and 100),
  -- The skeleton, as Jump Lab keeps it: { w, h, fps, from, frames: [ [[x, y, seen] x 33] or null, ... ] }, numbers only.
  points jsonb check (points is null or (jsonb_typeof(points) = 'object' and jsonb_typeof(points -> 'frames') = 'array'
    and jsonb_array_length(points -> 'frames') <= 480 and octet_length(points::text) <= 1048576)),
  sent_at timestamptz not null default now(),
  -- How many times the coach has sent a note on it: the first and two changes at most.
  notes_sent smallint not null default 0,
  deletes_at timestamptz not null default now() + interval '30 days',
  check (kind = 'video' or points is not null),
  check (coach <> student)
);
create index coach_clips_student on public.coach_clips (student, sent_at desc);
create index coach_clips_coach on public.coach_clips (coach, sent_at desc);
create index coach_clips_deletes on public.coach_clips (deletes_at);

-- The coach's answer. It stays with the skater after the clip is gone (like a cue card after an unlink), with the one
-- frame of skeleton it was drawn on; the video does not. Its cues also go to the cue cards, so they show under From your
-- coach, can be reported there, and are kept in the club's history.
create table public.coach_clip_notes (
  id bigint generated always as identity primary key,
  clip_id uuid references public.coach_clips on delete set null,
  coach uuid not null references auth.users on delete cascade,
  student uuid not null references auth.users on delete cascade,
  jump text not null check (jump in ('waltz', 'toe-loop', 'salchow', 'loop', 'flip', 'lutz', 'axel', 'other')),
  level smallint not null check (level between 1 and 4),
  frame integer not null check (frame between 0 and 20000),
  pose jsonb check (pose is null or (jsonb_typeof(pose) = 'array' and jsonb_array_length(pose) <= 33 and octet_length(pose::text) <= 4096)),
  drawing jsonb not null check (jsonb_typeof(drawing) = 'array' and octet_length(drawing::text) <= 65536),
  cues text[] not null default '{}' check (cardinality(cues) <= 3),
  answer text check (answer in ('got-it', 'plan')),
  answered_at timestamptz,
  at timestamptz not null default now()
);
create unique index coach_clip_notes_clip on public.coach_clip_notes (clip_id) where clip_id is not null;
create index coach_clip_notes_student on public.coach_clip_notes (student, at desc);

-- A skater's typed reply: only to their own linked coach, only about that clip, and deleted with it.
create table public.coach_clip_replies (
  id bigint generated always as identity primary key,
  clip_id uuid not null references public.coach_clips on delete cascade,
  student uuid not null references auth.users on delete cascade,
  coach uuid not null references auth.users on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  at timestamptz not null default now()
);
create index coach_clip_replies_clip on public.coach_clip_replies (clip_id, at);

-- Files to delete from Storage. Only paths of our own shape; no name, no account. An entry stays until the upload link
-- handed out for that path can no longer be used (Supabase's signed upload links last 2 hours; 3 are allowed here), so a
-- late upload to a deleted clip's path is deleted too.
create table public.coach_clip_trash (
  path text primary key check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.mp4$'),
  keep_until timestamptz not null,
  -- When the server last deleted it from Storage: paths never deleted yet come first (security review, 2026-12-13).
  deleted_at timestamptz,
  at timestamptz not null default now()
);

alter table public.coach_clips enable row level security;
alter table public.coach_clip_notes enable row level security;
alter table public.coach_clip_replies enable row level security;
alter table public.coach_clip_trash enable row level security;
revoke all on public.coach_clips, public.coach_clip_notes, public.coach_clip_replies, public.coach_clip_trash from public, anon, authenticated;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check
  check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply'));

-- ---------- helpers (server functions only) ----------

create function public.clip_path(p_student uuid, p_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select p_student::text || '/' || p_id::text || '.mp4';
$$;

-- A clip's file goes on the list to delete, whatever ended it: the skater, the coach, the 30 days, an unlink, a block,
-- leaving the club, or an account deleted (the rows go by cascade, and this runs for each).
create function public.on_clip_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.kind = 'video' then
    insert into public.coach_clip_trash (path, keep_until)
      values (public.clip_path(old.student, old.id), greatest(now(), old.sent_at + interval '3 hours'))
    on conflict (path) do update set keep_until = greatest(public.coach_clip_trash.keep_until, excluded.keep_until);
  end if;
  return old;
end;
$$;
create trigger on_clip_gone after delete on public.coach_clips for each row execute function public.on_clip_gone();

-- Every way a coach link ends (unlink_coach, unlink_in_club for leaving or removal, a block, an account deleted) deletes
-- that link's row, so the clips between those two go in the same step.
create function public.on_link_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.coach_clips c where c.student = old.student and c.coach = old.coach;
  return old;
end;
$$;
create trigger on_link_gone after delete on public.coach_links for each row execute function public.on_link_gone();

-- A block also takes away the notes the two had between them, which otherwise outlive their clip (security review,
-- 2026-12-13). The block's own trigger (0015) ends the link, and the link's ends the clips.
create function public.on_block_clip_notes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.coach_clip_notes n
    where (n.student = new.user_id and n.coach = new.blocked) or (n.student = new.blocked and n.coach = new.user_id);
  return new;
end;
$$;
create trigger on_block_clip_notes after insert on public.blocks for each row execute function public.on_block_clip_notes();

-- A coach's drawing: up to 20 strokes in three pens, 2 to 400 points each and 2,000 in all, every point inside the frame
-- (0 to 1 across and down). Anything else is null. Kept rounded, as points, never as a picture.
create function public.clean_drawing(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb;
  pt jsonb;
  pts jsonb;
  out jsonb := '[]'::jsonb;
  total integer := 0;
  x numeric;
  y numeric;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 20 then
    return null;
  end if;
  for s in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(s) <> 'object' or coalesce(s ->> 'pen', '') not in ('blue', 'coral', 'gold') or jsonb_typeof(s -> 'pts') <> 'array'
       or jsonb_array_length(s -> 'pts') not between 2 and 400 then
      return null;
    end if;
    total := total + jsonb_array_length(s -> 'pts');
    if total > 2000 then
      return null;
    end if;
    pts := '[]'::jsonb;
    for pt in select * from jsonb_array_elements(s -> 'pts') loop
      if jsonb_typeof(pt) <> 'array' or jsonb_array_length(pt) <> 2 or jsonb_typeof(pt -> 0) <> 'number' or jsonb_typeof(pt -> 1) <> 'number' then
        return null;
      end if;
      x := (pt ->> 0)::numeric;
      y := (pt ->> 1)::numeric;
      if x < 0 or x > 1 or y < 0 or y > 1 then
        return null;
      end if;
      pts := pts || jsonb_build_array(jsonb_build_array(round(x, 4), round(y, 4)));
    end loop;
    out := out || jsonb_build_array(jsonb_build_object('pen', s ->> 'pen', 'pts', pts));
  end loop;
  return out;
end;
$$;

-- One frame of skeleton (up to 33 points of [x, y, seen], numbers only), or null.
create function public.clean_pose(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  pt jsonb;
  out jsonb := '[]'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 33 then
    return null;
  end if;
  for pt in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(pt) <> 'array' or jsonb_array_length(pt) not between 2 and 3
       or exists (select 1 from jsonb_array_elements(pt) v where jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between -1 and 2) then
      return null;
    end if;
    out := out || jsonb_build_array((select jsonb_agg(round((v #>> '{}')::numeric, 4)) from jsonb_array_elements(pt) v));
  end loop;
  return out;
end;
$$;

-- A coach and student a clip may pass between: linked through a club (linked_coach: both accounts open, neither blocked
-- the other), and the coach is an adult. A club admin can make anyone a coach, but a clip, a note and a typed reply are
-- never between two skaters of 13 to 17 (security review, 2026-12-13).
create function public.clip_pair(p_coach uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.linked_coach(p_coach, p_student)
    and exists (select 1 from public.profiles p where p.id = p_coach and p.age_band = '18+');
$$;

-- A skeleton as Jump Lab keeps it, rebuilt from numbers only: { w, h, fps, from, frames: [ null or [[x, y, seen?] ...]
-- up to 33 ] up to 480 }. Anything else in it is dropped, so nothing hides in it; null for something that isn't one.
create function public.clean_points(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  fr jsonb;
  out jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'frames') <> 'array' or jsonb_array_length(p -> 'frames') > 480
     or octet_length(p::text) > 1048576 then
    return null;
  end if;
  fr := p -> 'frames';
  -- jsonb_array_length and jsonb_array_elements stop on anything but an array, so each step looks only at arrays.
  if exists (select 1 from jsonb_array_elements(fr) f where jsonb_typeof(f) not in ('null', 'array')) then
    return null;
  end if;
  if exists (select 1 from jsonb_array_elements(fr) f
               cross join lateral jsonb_array_elements(case when jsonb_typeof(f) = 'array' then f else '[]'::jsonb end) pt
             where jsonb_typeof(pt) <> 'array')
     or exists (select 1 from jsonb_array_elements(fr) f where jsonb_array_length(case when jsonb_typeof(f) = 'array' then f else '[]'::jsonb end) > 33) then
    return null;
  end if;
  if exists (select 1 from jsonb_array_elements(fr) f
               cross join lateral jsonb_array_elements(case when jsonb_typeof(f) = 'array' then f else '[]'::jsonb end) pt
             where jsonb_array_length(pt) not between 2 and 3)
     or exists (select 1 from jsonb_array_elements(fr) f
               cross join lateral jsonb_array_elements(case when jsonb_typeof(f) = 'array' then f else '[]'::jsonb end) pt
               cross join lateral jsonb_array_elements(pt) v
             where jsonb_typeof(v) <> 'number' or (case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end) not between -1 and 2) then
    return null;
  end if;
  select jsonb_build_object(
      'w', case when jsonb_typeof(p -> 'w') = 'number' then least(10000, greatest(0, round((p ->> 'w')::numeric))) end,
      'h', case when jsonb_typeof(p -> 'h') = 'number' then least(10000, greatest(0, round((p ->> 'h')::numeric))) end,
      'fps', case when jsonb_typeof(p -> 'fps') = 'number' then least(240, greatest(0, round((p ->> 'fps')::numeric, 2))) end,
      'from', case when jsonb_typeof(p -> 'from') = 'number' then least(100000, greatest(0, round((p ->> 'from')::numeric))) end,
      'frames', coalesce(jsonb_agg(case when jsonb_typeof(f) = 'null' then 'null'::jsonb else
          (select coalesce(jsonb_agg((select jsonb_agg(round((v #>> '{}')::numeric, 4) order by j) from jsonb_array_elements(pt) with ordinality w(v, j)) order by k), '[]'::jsonb)
            from jsonb_array_elements(f) with ordinality q(pt, k)) end order by i), '[]'::jsonb))
    into out
    from jsonb_array_elements(fr) with ordinality e(f, i);
  return out;
end;
$$;

-- The clip as one of its two people sees it, or null for anyone else, or once it's past its 30 days. Checked on every
-- call: the link must still stand (linked_coach also checks both accounts are open and neither blocked the other).
create function public.clip_for_me(p_id uuid)
returns public.coach_clips
language sql
stable
security definer
set search_path = ''
as $$
  select c.* from public.coach_clips c
  where c.id = p_id and c.status = 'ready' and c.deletes_at > now()
    and auth.uid() in (c.student, c.coach)
    and public.clip_pair(c.coach, c.student);
$$;

create function public.clip_json(c public.coach_clips, p_points boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'student', public.name_of(c.student), 'coach', public.name_of(c.coach),
    'mine', c.student = auth.uid(), 'jump', c.jump, 'level', c.level, 'outcome', c.outcome, 'jump_ref', case when c.student = auth.uid() then c.jump_ref end,
    'turns_low', c.turns_low, 'turns_high', c.turns_high, 'clear', c.clear, 'rough', c.rough, 'body_pct', c.body_pct,
    'fps', c.fps, 'seconds', c.seconds, 'sent_at', c.sent_at, 'deletes_at', c.deletes_at)
    || case when p_points then jsonb_build_object('points', c.points) else '{}'::jsonb end
    || jsonb_build_object('note', (select jsonb_build_object('id', n.id, 'frame', n.frame, 'cues', to_jsonb(n.cues), 'answer', n.answer, 'at', n.at)
          || case when p_points then jsonb_build_object('drawing', n.drawing, 'pose', n.pose) else '{}'::jsonb end
        from public.coach_clip_notes n where n.clip_id = c.id),
      'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'at', r.at) order by r.at)
        from public.coach_clip_replies r where r.clip_id = c.id), '[]'::jsonb));
$$;

-- ---------- the skater ----------

-- The coaches a clip may go to: linked through a club, neither blocked, both accounts open.
create function public.clip_coaches()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour,
      'club', (select c.name from public.clubs c where c.id = l.club_id)) order by p.username)
    from public.coach_links l join public.profiles p on p.id = l.coach
    where l.student = auth.uid() and public.clip_pair(l.coach, auth.uid())), '[]'::jsonb);
end;
$$;

-- Starts a send. The server asks this with the skater's own sign-in, then hands out an upload link for the path given,
-- and only for it. A skeleton-only send needs no upload and is ready at once. Limits: 5 sends a day, 20 kept at once;
-- a video is at most 50 MB and 20 seconds at 60 frames a second or more (the server checks the file itself afterwards).
create function public.clip_start(p_coach text, p_kind text, p_bytes integer, p_seconds numeric, p_fps numeric, p_facts jsonb, p_points jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c uuid := public.account_of(p_coach);
  f jsonb := coalesce(p_facts, '{}'::jsonb);
  v_id uuid;
  v_level integer;
  v_points jsonb := public.clean_points(p_points);
begin
  perform public.ready_or_stop();
  if c is null or c = me or not public.clip_pair(c, me) then
    return jsonb_build_object('ok', false, 'why', 'coach');
  end if;
  if coalesce(p_kind, '') not in ('video', 'skeleton') then
    return jsonb_build_object('ok', false, 'why', 'kind');
  end if;
  if p_kind = 'video' and (p_bytes is null or p_bytes not between 1 and 52428800) then
    return jsonb_build_object('ok', false, 'why', 'size');
  end if;
  if p_kind = 'video' and (p_seconds is null or p_seconds <= 0 or p_seconds > 20.5) then
    return jsonb_build_object('ok', false, 'why', 'length');
  end if;
  if p_kind = 'video' and (p_fps is null or p_fps < 55 or p_fps > 240) then
    return jsonb_build_object('ok', false, 'why', 'fps');
  end if;
  if p_points is not null and v_points is null then
    return jsonb_build_object('ok', false, 'why', 'points');
  end if;
  -- A skeleton-only send is a jump: at least 10 frames with a body found, never an empty "clip" to hang replies on.
  if p_kind = 'skeleton' and (v_points is null
      or (select count(*) from jsonb_array_elements(v_points -> 'frames') x(fr) where (case when jsonb_typeof(x.fr) = 'array' then jsonb_array_length(x.fr) else 0 end) > 0) < 10) then
    return jsonb_build_object('ok', false, 'why', 'points');
  end if;
  if coalesce(f ->> 'jump', '') not in ('waltz', 'toe-loop', 'salchow', 'loop', 'flip', 'lutz', 'axel', 'other')
     or coalesce(f ->> 'level', '') !~ '^[1-4]$'
     or (f ? 'outcome' and f ->> 'outcome' is not null and f ->> 'outcome' not in ('landed', 'two-footed', 'stepped-out', 'under-rotated', 'popped', 'fell'))
     or (f ->> 'turns_low' is not null and (f ->> 'turns_low') !~ '^[0-9](\.[0-9]+)?$')
     or (f ->> 'turns_high' is not null and (f ->> 'turns_high') !~ '^[0-9](\.[0-9]+)?$')
     or (f ->> 'body_pct' is not null and (f ->> 'body_pct') !~ '^[0-9]{1,3}$')
     or (f ->> 'jump_ref' is not null and char_length(f ->> 'jump_ref') > 80) then
    return jsonb_build_object('ok', false, 'why', 'facts');
  end if;
  v_level := case when f ->> 'jump' = 'waltz' then 1 else (f ->> 'level')::integer end;
  if (select count(*) from public.coach_clips k where k.student = me) >= 20 then
    return jsonb_build_object('ok', false, 'why', 'kept');
  end if;
  if not public.safety_try('clip', 5) then
    return jsonb_build_object('ok', false, 'why', 'today');
  end if;
  insert into public.coach_clips (student, coach, kind, status, bytes, seconds, fps, jump_ref, jump, level, outcome,
      turns_low, turns_high, clear, rough, body_pct, points)
    values (me, c, p_kind, case when p_kind = 'skeleton' then 'ready' else 'uploading' end,
      case when p_kind = 'video' then p_bytes end, case when p_kind = 'video' then p_seconds end,
      case when p_fps between 1 and 240 then round(p_fps, 2) end,
      f ->> 'jump_ref', f ->> 'jump', v_level, f ->> 'outcome',
      case when f ->> 'turns_low' is not null then least(9, (f ->> 'turns_low')::numeric) end,
      case when f ->> 'turns_high' is not null then least(9, (f ->> 'turns_high')::numeric) end,
      case when jsonb_typeof(f -> 'clear') = 'boolean' then (f ->> 'clear')::boolean end,
      case when jsonb_typeof(f -> 'rough') = 'boolean' then (f ->> 'rough')::boolean end,
      case when f ->> 'body_pct' is not null then least(100, (f ->> 'body_pct')::integer) end, v_points)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'path', case when p_kind = 'video' then public.clip_path(me, v_id) end);
end;
$$;

-- What this skater sent, newest first, with each coach's note and the replies. Not the skeleton (clip_detail has it).
create function public.my_clips()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'clips', coalesce((select jsonb_agg(public.clip_json(c, false) || jsonb_build_object('linked', public.clip_pair(c.coach, c.student)) order by c.sent_at desc)
      from public.coach_clips c where c.student = auth.uid() and c.status = 'ready' and c.deletes_at > now()), '[]'::jsonb),
    -- Notes whose clip is gone stay with the skater.
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'coach', public.name_of(n.coach), 'jump', n.jump, 'level', n.level,
        'frame', n.frame, 'cues', to_jsonb(n.cues), 'drawing', n.drawing, 'pose', n.pose, 'answer', n.answer, 'at', n.at) order by n.at desc)
      from (select * from public.coach_clip_notes k where k.student = auth.uid() and k.clip_id is null order by k.at desc limit 20) n), '[]'::jsonb));
end;
$$;

-- One clip with its skeleton, for its skater or its coach.
create function public.clip_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.coach_clips;
begin
  perform public.ready_or_stop();
  c := public.clip_for_me(p_id);
  if c.id is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'clip', public.clip_json(c, true));
end;
$$;

-- The file's path, for the server to make a watch link from, only for the clip's skater or coach, while it stands.
create function public.clip_access(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.coach_clips;
begin
  perform public.ready_or_stop();
  c := public.clip_for_me(p_id);
  if c.id is null or c.kind <> 'video' then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'path', public.clip_path(c.student, c.id));
end;
$$;

-- The skater deletes a clip (Delete from coach), or the coach hides it. Either way it's gone for both, with its replies.
-- A send that never finished can be deleted by its skater too.
create function public.clip_delete(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.coach_clips c where c.id = p_id and (c.student = auth.uid() or (c.coach = auth.uid() and c.status = 'ready'));
  return jsonb_build_object('ok', found);
end;
$$;

create function public.clip_answer(p_note bigint, p_answer text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if coalesce(p_answer, '') not in ('got-it', 'plan') then
    return jsonb_build_object('ok', false);
  end if;
  update public.coach_clip_notes n set answer = p_answer, answered_at = now() where n.id = p_note and n.student = auth.uid();
  return jsonb_build_object('ok', found);
end;
$$;

-- A typed reply: only from the clip's own skater, only to its coach, while the link stands. 1 to 280 characters, control
-- characters out, no blocked word. At most 5 on one clip and 20 a day.
create function public.clip_reply(p_id uuid, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.coach_clips;
  t text := public.clean_line(p_body, 280);
  v_club bigint;
begin
  perform public.ready_or_stop();
  c := public.clip_for_me(p_id);
  if c.id is null or c.student <> auth.uid() then
    return jsonb_build_object('ok', false, 'why', 'clip');
  end if;
  -- A reply answers the coach's note: there is nothing to reply to before one (security review, 2026-12-13).
  if not exists (select 1 from public.coach_clip_notes n where n.clip_id = c.id) then
    return jsonb_build_object('ok', false, 'why', 'clip');
  end if;
  if t is null then
    return jsonb_build_object('ok', false, 'why', 'words');
  end if;
  if (select count(*) from public.coach_clip_replies r where r.clip_id = c.id) >= 5 then
    return jsonb_build_object('ok', false, 'why', 'many');
  end if;
  if not public.safety_try('clipreply', 20) then
    return jsonb_build_object('ok', false, 'why', 'today');
  end if;
  insert into public.coach_clip_replies (clip_id, student, coach, body) values (c.id, c.student, c.coach, t);
  -- The club's history shows that a reply was sent, never what it says.
  select l.club_id into v_club from public.coach_links l where l.coach = c.coach and l.student = c.student;
  perform public.club_log(v_club, 'replied to ' || public.name_of(c.coach) || '''s note on a jump clip');
  return jsonb_build_object('ok', true);
end;
$$;

-- The skater reports a coach's note: it goes to the owner's review as a report on the coach, with the cues as the note.
-- Blocking is the skater's choice, from the same sheet as everywhere else.
create function public.report_clip_note(p_note bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n record;
begin
  perform public.ready_or_stop();
  select * into n from public.coach_clip_notes k where k.id = p_note and k.student = auth.uid();
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  return public.report_account(public.name_of(n.coach), 'other', left('Note on a clip: ' || coalesce(nullif(array_to_string(n.cues, ' / '), ''), '(a drawing only)'), 200), false);
end;
$$;

-- "Download everything": what this account sent and wrote here, both as a skater (clips with their skeleton, the notes
-- they got, the replies they typed) and as a coach (the notes they wrote). Never the video: it stays a file for watching.
create function public.my_coach_clips()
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
    'sent', coalesce((select jsonb_agg(jsonb_build_object('coach', public.name_of(c.coach), 'kind', c.kind, 'status', c.status, 'jump', c.jump,
        'level', c.level, 'outcome', c.outcome, 'turns_low', c.turns_low, 'turns_high', c.turns_high, 'fps', c.fps, 'seconds', c.seconds,
        'bytes', c.bytes, 'points', c.points, 'sent_at', c.sent_at, 'deletes_at', c.deletes_at) order by c.sent_at)
      from public.coach_clips c where c.student = me), '[]'::jsonb),
    'notes_got', coalesce((select jsonb_agg(jsonb_build_object('coach', public.name_of(n.coach), 'jump', n.jump, 'level', n.level, 'frame', n.frame,
        'cues', to_jsonb(n.cues), 'drawing', n.drawing, 'answer', n.answer, 'at', n.at) order by n.at)
      from public.coach_clip_notes n where n.student = me), '[]'::jsonb),
    'replies', coalesce((select jsonb_agg(jsonb_build_object('coach', public.name_of(r.coach), 'body', r.body, 'at', r.at) order by r.at)
      from public.coach_clip_replies r where r.student = me), '[]'::jsonb),
    'notes_written', coalesce((select jsonb_agg(jsonb_build_object('student', public.name_of(n.student), 'jump', n.jump, 'level', n.level,
        'cues', to_jsonb(n.cues), 'drawing', n.drawing, 'at', n.at) order by n.at)
      from public.coach_clip_notes n where n.coach = me), '[]'::jsonb));
end;
$$;

-- ---------- the coach ----------

-- Clips sent to this coach by students still linked, newest first.
create function public.clips_for_coach()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_agg(public.clip_json(c, false) order by c.sent_at desc)
    from public.coach_clips c
    where c.coach = auth.uid() and c.status = 'ready' and c.deletes_at > now() and public.clip_pair(c.coach, c.student)), '[]'::jsonb);
end;
$$;

-- The coach's answer: a drawing on one frame and up to 3 cues (picks or their own words, 80 characters, the blocked-word
-- check), at least one of the two. Sending again replaces the answer. The cues also go to the cue cards and the club's
-- history, as send_cue_card does, under the same daily limit.
create function public.clip_note(p_id uuid, p_frame integer, p_pose jsonb, p_drawing jsonb, p_cues text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.coach_clips;
  d jsonb := public.clean_drawing(coalesce(p_drawing, '[]'::jsonb));
  pose jsonb := public.clean_pose(p_pose);
  clean text[] := '{}';
  t text;
  v_club bigint;
begin
  perform public.ready_or_stop();
  c := public.clip_for_me(p_id);
  if c.id is null or c.coach <> me then
    return jsonb_build_object('ok', false, 'why', 'Not your student''s clip.');
  end if;
  if d is null or p_frame is null or p_frame not between 0 and 20000 or (p_pose is not null and pose is null) then
    return jsonb_build_object('ok', false, 'why', 'That drawing couldn''t be kept.');
  end if;
  if coalesce(cardinality(p_cues), 0) > 3 then
    return jsonb_build_object('ok', false, 'why', 'Three cues at most.');
  end if;
  foreach t in array coalesce(p_cues, '{}') loop
    if public.clean_line(t, 80) is null then
      return jsonb_build_object('ok', false, 'why', 'Each cue is 1 to 80 characters, in plain words.');
    end if;
    clean := clean || public.clean_line(t, 80);
  end loop;
  if cardinality(clean) = 0 and jsonb_array_length(d) = 0 then
    return jsonb_build_object('ok', false, 'why', 'Draw on the frame or choose a cue.');
  end if;
  -- A note, and at most two changes to it: a note is about the jump, not a running conversation (security review).
  if c.notes_sent >= 3 then
    return jsonb_build_object('ok', false, 'why', 'You''ve changed this note twice, the most for one clip.');
  end if;
  if not public.safety_try('cue', 30) then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for today.');
  end if;
  update public.coach_clips k set notes_sent = k.notes_sent + 1 where k.id = c.id;
  delete from public.coach_clip_notes n where n.clip_id = c.id;
  insert into public.coach_clip_notes (clip_id, coach, student, jump, level, frame, pose, drawing, cues)
    values (c.id, me, c.student, c.jump, c.level, p_frame, pose, d, clean);
  -- At most 20 kept for one skater, like cue cards.
  delete from public.coach_clip_notes n where n.student = c.student and n.id not in
    (select k.id from public.coach_clip_notes k where k.student = c.student order by k.at desc limit 20);
  if cardinality(clean) > 0 then
    insert into public.cue_cards (coach, student, cues) values (me, c.student, clean);
    delete from public.cue_cards k where k.student = c.student and k.id not in (select j.id from public.cue_cards j where j.student = c.student order by j.at desc limit 20);
  end if;
  select l.club_id into v_club from public.coach_links l where l.coach = me and l.student = c.student;
  perform public.club_log(v_club, 'answered a jump clip from ' || public.name_of(c.student)
    || case when cardinality(clean) > 0 then ': ' || array_to_string(clean, ' / ') else ' with a drawing' end);
  return jsonb_build_object('ok', true);
end;
$$;

-- The coach reports a skater's reply: to the owner's review as a report on the skater, with the reply as the note.
create function public.report_clip_reply(p_reply bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
begin
  perform public.ready_or_stop();
  select * into r from public.coach_clip_replies k where k.id = p_reply and k.coach = auth.uid();
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  return public.report_account(public.name_of(r.student), 'other', left('Reply on a clip: ' || r.body, 200), false);
end;
$$;

-- ---------- the server only (the secret key) ----------

-- After the server has read the stored file itself (its type from its bytes, its size, length and frame rate, and no
-- location left in it), it marks the clip ready with what it read. Anything over the limits is refused, and the clip goes.
create function public.clip_ready(p_id uuid, p_bytes integer, p_seconds numeric, p_fps numeric)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_bytes is null or p_bytes not between 1 and 52428800 or p_seconds is null or p_seconds <= 0 or p_seconds > 20.5
     or p_fps is null or p_fps < 55 or p_fps > 240 then
    delete from public.coach_clips c where c.id = p_id and c.status = 'uploading';
    return jsonb_build_object('ok', false);
  end if;
  update public.coach_clips c set status = 'ready', bytes = p_bytes, seconds = round(p_seconds, 2), fps = round(p_fps, 2), sent_at = now(),
      deletes_at = now() + interval '30 days'
    where c.id = p_id and c.status = 'uploading' and c.kind = 'video' and c.sent_at > now() - interval '2 hours'
      and public.clip_pair(c.coach, c.student);
  return jsonb_build_object('ok', found);
end;
$$;

-- The skater's own send still waiting for its upload, and its path, so the server checks the file only for the skater who
-- sent it (a stranger who guessed an id can't make the server look at, or throw away, someone else's send).
create function public.clip_pending(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return coalesce((select jsonb_build_object('ok', true, 'path', public.clip_path(c.student, c.id))
    from public.coach_clips c where c.id = p_id and c.student = auth.uid() and c.status = 'uploading' and c.kind = 'video'
      and c.sent_at > now() - interval '2 hours'),
    jsonb_build_object('ok', false));
end;
$$;

-- A send whose file failed the server's check: the row goes, and its path goes on the list.
create function public.clip_refuse(p_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.coach_clips c where c.id = p_id and c.status = 'uploading';
$$;

-- Up to 100 paths to delete from Storage now.
create function public.clip_trash_due()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(t.path), '{}') from (select path from public.coach_clip_trash order by deleted_at nulls first, at limit 100) t;
$$;

-- The server deleted these from Storage: the entries go once their upload links can no longer be used.
create function public.clip_trash_done(p_paths text[])
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.coach_clip_trash t set deleted_at = now() where t.path = any (coalesce(p_paths, '{}'));
  delete from public.coach_clip_trash t where t.path = any (coalesce(p_paths, '{}')) and t.keep_until <= now();
$$;

-- ---------- the job's clean-up: clips past their 30 days, and sends never finished ----------

create or replace function public.tidy_logs()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  out jsonb := '{}'::jsonb;
  n integer;
begin
  -- Daily-limit counts: only today's limits use them (safety_try keeps 2 days for the skater who calls it).
  delete from public.safety_tries t where t.day < today - 2;
  get diagnostics n = row_count; out := out || jsonb_build_object('safety_tries', n);
  -- Pushes per skater per day: "Only today's and yesterday's rows are kept" (0020).
  delete from public.push_sends s where s.day < today - 1;
  get diagnostics n = row_count; out := out || jsonb_build_object('push_sends', n);
  -- The map's counts: "today's count" (the privacy page). A row from an earlier day would tell the last day a skater used it.
  -- Not while its 10-minute window of map looks is still running (a look just after midnight keeps its limit).
  delete from public.rink_map_limits l where l.day < today and l.window_start < now() - interval '10 minutes';
  get diagnostics n = row_count; out := out || jsonb_build_object('rink_map_limits', n);
  -- Friend codes work for 10 minutes.
  delete from public.friend_codes c where c.expires_at < now();
  get diagnostics n = row_count; out := out || jsonb_build_object('friend_codes', n);
  -- Check-ins after about 4 hours, and ended "I am here": the scheduler clears these too (0005, 0036); this is a second net.
  -- Rows a check-in is busy with are skipped, as forget_old_checkins does (0005), so the clean-up never waits on one.
  delete from public.checkins c
    where c.ctid in (select o.ctid from public.checkins o where o.at < now() - interval '4 hours' for update skip locked);
  get diagnostics n = row_count; out := out || jsonb_build_object('checkins', n);
  delete from public.rink_presence p where p.until <= now();
  get diagnostics n = row_count; out := out || jsonb_build_object('rink_presence', n);
  -- Invites used or run out more than 30 days ago (a sign-up invite holds an email). A deleted invite answers as one that
  -- doesn't match, as a used or old one already does.
  delete from public.invites i
    where (i.used_at is not null and i.used_at < now() - interval '30 days') or (i.used_at is null and i.expires_at < now() - interval '30 days');
  get diagnostics n = row_count; out := out || jsonb_build_object('invites', n);
  delete from public.club_invites i
    where (i.used_at is not null and i.used_at < now() - interval '30 days') or (i.used_at is null and i.expires_at < now() - interval '30 days');
  get diagnostics n = row_count; out := out || jsonb_build_object('club_invites', n);
  -- The spike alerts' "sent" claims (server/spikes.js), after 30 days.
  delete from public.job_runs j where j.name like 'spike:%' and j.last_started < now() - interval '30 days';
  get diagnostics n = row_count; out := out || jsonb_build_object('spike_claims', n);
  -- The owner's record, after its stated 2 years (forget_closed does this too, 0012).
  delete from public.owner_actions a where a.at < now() - interval '2 years';
  get diagnostics n = row_count; out := out || jsonb_build_object('owner_actions', n);
  -- Clips to a coach after their 30 days, and sends whose upload never finished after 3 hours (0044). Their files go on
  -- the list the server empties right after (server/housekeeping.js).
  delete from public.coach_clips c where c.deletes_at <= now() or (c.status = 'uploading' and c.sent_at < now() - interval '3 hours');
  get diagnostics n = row_count; out := out || jsonb_build_object('coach_clips', n);
  return out;
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.clip_path(uuid, uuid), public.on_clip_gone(), public.on_link_gone(), public.on_block_clip_notes(),
  public.clip_pair(uuid, uuid), public.clean_points(jsonb), public.clean_drawing(jsonb),
  public.clean_pose(jsonb), public.clip_for_me(uuid), public.clip_json(public.coach_clips, boolean),
  public.clip_ready(uuid, integer, numeric, numeric), public.clip_refuse(uuid),
  public.clip_trash_due(), public.clip_trash_done(text[]) from public, anon, authenticated;
grant execute on function public.clip_ready(uuid, integer, numeric, numeric), public.clip_refuse(uuid),
  public.clip_trash_due(), public.clip_trash_done(text[]) to service_role;
revoke execute on function public.clip_coaches(), public.clip_start(text, text, integer, numeric, numeric, jsonb, jsonb), public.clip_pending(uuid), public.my_clips(),
  public.clip_detail(uuid), public.clip_access(uuid), public.clip_delete(uuid), public.clip_answer(bigint, text), public.clip_reply(uuid, text),
  public.report_clip_note(bigint), public.clips_for_coach(), public.clip_note(uuid, integer, jsonb, jsonb, text[]),
  public.report_clip_reply(bigint), public.my_coach_clips() from public, anon;
grant execute on function public.clip_coaches(), public.clip_start(text, text, integer, numeric, numeric, jsonb, jsonb), public.clip_pending(uuid), public.my_clips(),
  public.clip_detail(uuid), public.clip_access(uuid), public.clip_delete(uuid), public.clip_answer(bigint, text), public.clip_reply(uuid, text),
  public.report_clip_note(bigint), public.clips_for_coach(), public.clip_note(uuid, integer, jsonb, jsonb, text[]),
  public.report_clip_reply(bigint) to authenticated;
grant execute on function public.my_coach_clips() to authenticated;
-- The job's clean-up is still the job's only (0043's grant stands; create or replace keeps it).
