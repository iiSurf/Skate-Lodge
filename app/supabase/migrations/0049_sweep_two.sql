-- The second sweep's fixes to "send a jump to your coach" (0044; plan in LOG.md, 2026-12-22). Four functions, replaced as
-- they are but for the lines named here; nothing is added, and who may call them stays as 0044 set it.
--
-- 1. my_clips: a paused coach's notes are hidden from the skater, as their cue cards and homework are since 0046. The clip
--    itself is still listed, so the skater can delete it.
-- 2. clip_note: the 20 notes kept for a skater are counted among notes whose clip is gone. Before, a new note could push
--    out another coach's note on a clip that was still there.
-- 3. clip_start and clip_ready: a clip that rounds to 0.00 seconds is refused with a plain answer, not an error.

create or replace function public.my_clips()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'clips', coalesce((select jsonb_agg(public.clip_json(c, false) || jsonb_build_object('linked', public.clip_pair(c.coach, c.student))
        || case when exists (select 1 from public.profiles cp where cp.id = c.coach and cp.closed_at is null) then '{}'::jsonb else '{"note": null}'::jsonb end order by c.sent_at desc)
      from public.coach_clips c where c.student = auth.uid() and c.status = 'ready' and c.deletes_at > now()), '[]'::jsonb),
    -- Notes whose clip is gone stay with the skater.
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'coach', public.name_of(n.coach), 'jump', n.jump, 'level', n.level,
        'frame', n.frame, 'cues', to_jsonb(n.cues), 'drawing', n.drawing, 'pose', n.pose, 'answer', n.answer, 'at', n.at) order by n.at desc)
      from (select * from public.coach_clip_notes k where k.student = auth.uid() and k.clip_id is null
        and exists (select 1 from public.profiles cp where cp.id = k.coach and cp.closed_at is null) order by k.at desc limit 20) n), '[]'::jsonb));
end;
$$;

create or replace function public.clip_note(p_id uuid, p_frame integer, p_pose jsonb, p_drawing jsonb, p_cues text[])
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
  -- At most 20 kept for one skater once their clips are gone, like cue cards. A note on a clip that is still here stays with
  -- it, whoever wrote a newer one (a skater has at most 20 clips, so this stays small).
  delete from public.coach_clip_notes n where n.student = c.student and n.clip_id is null and n.id not in
    (select k.id from public.coach_clip_notes k where k.student = c.student and k.clip_id is null order by k.at desc limit 20);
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

create or replace function public.clip_start(p_coach text, p_kind text, p_bytes integer, p_seconds numeric, p_fps numeric, p_facts jsonb, p_points jsonb)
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
  if p_kind = 'video' and (p_seconds is null or round(p_seconds, 2) <= 0 or p_seconds > 20.5) then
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

create or replace function public.clip_ready(p_id uuid, p_bytes integer, p_seconds numeric, p_fps numeric)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_bytes is null or p_bytes not between 1 and 52428800 or p_seconds is null or round(p_seconds, 2) <= 0 or p_seconds > 20.5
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
