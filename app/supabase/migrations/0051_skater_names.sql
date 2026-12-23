-- Naming your skater (the owner, 2026-12-22: "the user will choose the name of their skater", and who sees it: "Friends
-- too"; the plan and "What could a stranger do with this?" are in LOG.md the same day). Run after 0050.
--
-- It is typed text another skater reads, so: letters, single spaces, hyphens and apostrophes only, 16 at most (no phone
-- number, link or @ fits); the blocked words and the names kept for Skate Lodge, as with usernames, read through accents;
-- 10 changes a day; seen only by friends; and a friend can report it, which shows the owner the
-- name and any other from the last day. One the owner takes down can't be used again by that skater.

-- ---------- the name ----------

-- The shape of a name, whoever writes it: plain and accented Latin letters, with single joins inside.
create function public.skater_name_ok(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select char_length(p_name) between 1 and 16
    and p_name ~ '^[A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e]+([ ''-][A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e]+)*$';
$$;

alter table public.profiles add column skater_name text check (skater_name is null or public.skater_name_ok(skater_name));

-- A name's letters alone, as a person would read them: accents off, and the letters that have no accent to take off made
-- plain by hand (the separate review, 2026-12-22: a word spelt with one of them passed). For server functions only.
create function public.skater_name_plain(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(
    replace(replace(replace(replace(replace(replace(replace(regexp_replace(normalize(coalesce(p_name, ''), NFKD), '[\u0300-\u036f]', '', 'g'),
      E'\u00df', 'ss'), E'\u00e6', 'ae'), E'\u00c6', 'AE'), E'\u0153', 'oe'), E'\u0152', 'OE'), E'\u00fe', 'th'), E'\u00de', 'Th'),
    E'\u00f8\u00d8\u0142\u0141\u0111\u0110\u0131\u0127\u0126\u0167\u0166\u0138\u014b\u014a\u00f0\u00d0', 'oOlLdDihHtTknNdD');
$$;

-- Names a skater had: for a day, so changing a name doesn't hide it from a report; and for good when the owner took it
-- down, so it can't go straight back. Nobody reads this through the API.
create table public.skater_names_past (
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (public.skater_name_ok(name)),
  ended_at timestamptz not null default now(),
  taken_down boolean not null default false,
  primary key (user_id, name)
);
alter table public.skater_names_past enable row level security;
revoke all on public.skater_names_past from public, anon, authenticated;

create function public.forget_old_skater_names()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.skater_names_past n where not n.taken_down and n.ended_at < now() - interval '1 day';
$$;

-- Your own past names still kept, for "Download everything".
create function public.my_skater_names()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select coalesce(jsonb_agg(jsonb_build_object('name', n.name, 'until', n.ended_at, 'taken_down', n.taken_down) order by n.ended_at), '[]'::jsonb)
    from public.skater_names_past n where n.user_id = auth.uid());
end;
$$;
revoke execute on function public.my_skater_names() from public, anon;
grant execute on function public.my_skater_names() to authenticated;

-- Why a skater can't be called this, or null if they can. For server functions only.
create function public.skater_name_problem(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  plain text := public.skater_name_plain(p_name);
  letters text := regexp_replace(plain, '[^A-Za-z]', '', 'g');
begin
  if p_name is null or not public.skater_name_ok(p_name) then
    return 'A name is up to 16 letters. Spaces, hyphens and apostrophes are fine inside it. No numbers.';
  end if;
  if exists (select 1 from public.reserved_names r where position(public.name_key(r.word) in public.name_key(letters)) > 0) then
    return 'That name is kept for Skate Lodge itself. Choose another.';
  end if;
  if public.has_blocked_word(p_name) or public.has_blocked_word(plain)
     -- With a piece of one or two letters ("fu ck"), the pieces are read as one word. Whole words stay apart: "Miss Lutz" is fine.
     or plain ~ '(^|[^A-Za-z])[A-Za-z]{1,2}($|[^A-Za-z])'
        and exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in public.plain_key(letters)) > 0) then
    return 'That name isn''t allowed. Choose another.';
  end if;
  return null;
end;
$$;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check
  check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater'));

-- Names your skater; nothing (or only spaces) takes the name away, which is always allowed.
create function public.set_skater_name(p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text := nullif(trim(regexp_replace(replace(normalize(left(coalesce(p_name, ''), 60), NFC), E'\u2019', ''''), '[[:space:]]+', ' ', 'g')), '');
  why text;
begin
  perform public.ready_or_stop();
  if v is not null then
    if not public.safety_try('skater', 10) then
      return jsonb_build_object('ok', false, 'why', 'That''s the most name changes for today. Try again tomorrow.');
    end if;
    why := public.skater_name_problem(v);
    if why is not null then
      return jsonb_build_object('ok', false, 'why', why);
    end if;
    if exists (select 1 from public.skater_names_past n where n.user_id = auth.uid() and n.taken_down
               and public.name_key(regexp_replace(public.skater_name_plain(n.name), '[^A-Za-z]', '', 'g'))
                 = public.name_key(regexp_replace(public.skater_name_plain(v), '[^A-Za-z]', '', 'g'))) then
      return jsonb_build_object('ok', false, 'why', 'Skate Lodge took that name down. Choose another.');
    end if;
  end if;
  -- The name before stays a day, for a report. Everyone's older ones go now, and every hour (below).
  perform public.forget_old_skater_names();
  insert into public.skater_names_past (user_id, name)
    select p.id, p.skater_name from public.profiles p where p.id = auth.uid() and p.skater_name is not null and p.skater_name is distinct from v
    on conflict (user_id, name) do update set ended_at = now();
  update public.profiles set skater_name = v where id = auth.uid();
  return jsonb_build_object('ok', true, 'name', v);
end;
$$;

-- Your own outfit, now with your skater's name (0016's, with one line more).
create or replace function public.my_outfit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select jsonb_build_object('outfit', p.outfit, 'name', p.skater_name) from public.profiles p where p.id = auth.uid());
end;
$$;

-- ---------- who sees it ----------

create or replace function public.friend_profile(p_username text)
returns jsonb
language plpgsql
volatile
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
  -- Each look works through the friend's whole record, so 25 a day (sweep 18).
  if not public.safety_try('look', 25) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  st := public.look_state(other);
  return jsonb_build_object('ok', true,
    -- Friends only, not clubmates (the owner, 2026-12-22: "Friends too").
    'skater_name', case when public.are_friends(me, other) then p.skater_name end,
    'username', p.username, 'colour', p.avatar_colour, 'title', p.title,
    'picture', p.picture, 'ring', p.ring_colour, 'charm', p.charm, 'outfit', p.outfit,
    'level', st -> 'level', 'badge_count', jsonb_array_length(st -> 'badges'),
    'badges', coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements_text(st -> 'badges') x limit 4) y), '[]'::jsonb),
    'stamps', (select count(*) from public.rink_stamps s where s.user_id = other),
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

-- ---------- reporting it, and taking it down ----------

alter table public.account_reports drop constraint account_reports_reason_check;
alter table public.account_reports add constraint account_reports_reason_check
  check (reason in ('under-13', 'unkind', 'pretending', 'name', 'other'));
alter table public.account_reports add column about text[] check (cardinality(about) between 1 and 40);

create or replace function public.report_account(p_username text, p_reason text, p_note text default null, p_block boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  v_about text[];
  v_note text := nullif(trim(regexp_replace(left(coalesce(p_note, ''), 400), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if coalesce(p_reason, '') not in ('under-13', 'unkind', 'pretending', 'name', 'other') then
    return jsonb_build_object('ok', false, 'why', 'reason');
  end if;
  if char_length(coalesce(v_note, '')) > 200 then
    return jsonb_build_object('ok', false, 'why', 'note');
  end if;
  if not public.safety_try('report', 10) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  if target is not null and target <> auth.uid() then
    -- The skater's name now, and any it had in the last day, so a quick change doesn't hide it. Only friends see the name,
    -- so only a friend's report carries it.
    if p_reason = 'name' and public.are_friends(auth.uid(), target) then
      select array_agg(x.name order by x.name) into v_about from (
        select p.skater_name as name from public.profiles p where p.id = target and p.skater_name is not null
        union
        select n.name from public.skater_names_past n where n.user_id = target and n.ended_at > now() - interval '1 day') x;
    end if;
    insert into public.account_reports (reporter, reported, reason, note, about) values (auth.uid(), target, p_reason, v_note, v_about)
    on conflict (reporter, reported) do update set reason = excluded.reason, note = excluded.note, at = now(),
      -- A second report never loses the names the first one saved.
      about = (select array_agg(y.name order by y.name) from (select distinct z.name from unnest(public.account_reports.about || excluded.about) z(name) limit 40) y);
    if coalesce(p_block, true) then
      insert into public.blocks (user_id, blocked) values (auth.uid(), target) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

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
          -- Skater names reported, as they were when reported, and the one there now if any was.
          'skater_names', coalesce((select jsonb_agg(distinct x.name) from public.account_reports r, unnest(r.about) x(name) where r.reported = p.id), '[]'::jsonb),
          'skater_name', case when exists (select 1 from public.account_reports r where r.reported = p.id and r.about is not null) then p.skater_name end,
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

alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of'));

-- The owner takes a skater's name down. The reports stay until dismissed, or the account is paused.
create function public.take_down_skater_name(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  insert into public.skater_names_past (user_id, name, taken_down)
    select p.id, p.skater_name, true from public.profiles p where p.id = target and p.skater_name is not null
    on conflict (user_id, name) do update set taken_down = true, ended_at = now();
  update public.profiles set skater_name = null where id = target and skater_name is not null;
  if found then
    insert into public.owner_actions (action, username) select 'took down the skater name of', p.username from public.profiles p where p.id = target;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- starting fresh takes the name too ----------

create or replace function public.start_fresh()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  done timestamptz;
begin
  if uid is null or not public.account_ready() or not public.code_given_recently(300) then
    raise exception 'Type your code again first.' using errcode = '42501';
  end if;
  -- One at a time, and never beside a check-in (check_in takes the same lock).
  perform pg_advisory_xact_lock(hashtextextended('check_in:' || uid::text, 0));
  if exists (select 1 from public.fresh_starts f where f.user_id = uid and f.at > now() - interval '1 hour') then
    return jsonb_build_object('ok', false, 'why', 'You started fresh less than an hour ago. Try again a little later.');
  end if;
  -- Waits for rows already on their way in (the trigger holds the same lock, shared), then holds back any others.
  perform pg_advisory_xact_lock(hashtextextended('start_fresh:' || uid::text, 0));
  insert into public.fresh_starts (user_id, at) values (uid, now()) on conflict (user_id) do update set at = excluded.at returning at into done;
  delete from public.coach_clip_notes where student = uid;
  delete from public.coach_clips where student = uid;
  delete from public.journal_pages where user_id = uid;
  delete from public.programs where user_id = uid;
  delete from public.practice_sessions where user_id = uid;
  delete from public.practice_plans where user_id = uid;
  delete from public.jump_results where user_id = uid;
  delete from public.rink_presence where user_id = uid;
  delete from public.checkins where user_id = uid;
  delete from public.rink_stamps where user_id = uid;
  delete from public.office_logs where user_id = uid;
  delete from public.weekly_goals where user_id = uid;
  delete from public.fresh_ice_days where user_id = uid;
  delete from public.fresh_ice_earned where user_id = uid;
  delete from public.inbox_read where user_id = uid;
  delete from public.schedule_alerts where user_id = uid;
  delete from public.shared_picks where user_id = uid;
  delete from public.sharpen_alerts where user_id = uid;
  delete from public.ice_picks where user_id = uid;
  delete from public.my_ice_choices where user_id = uid;
  delete from public.skill_drills where user_id = uid;
  delete from public.skates where user_id = uid;
  delete from public.aches where user_id = uid;
  delete from public.punch_cards where user_id = uid;
  delete from public.warmups where user_id = uid;
  delete from public.first_day where user_id = uid;
  delete from public.week_picks where user_id = uid;
  delete from public.crowd_now where user_id = uid;
  delete from public.checkin_shares where user_id = uid;
  delete from public.skater_names_past where user_id = uid and not taken_down;
  -- What a level or badge had unlocked, the outfit, and the skater's name.
  update public.profiles set avatar_colour = null, title = null, ring_colour = null, charm = null, outfit = null, skater_name = null where id = uid;
  return jsonb_build_object('ok', true, 'at', done);
end;
$$;

-- ---------- who may call what ----------

-- skater_name_ok stays callable: it only looks at letters, and the check on profiles runs it on every change to a row.
revoke execute on function public.skater_name_problem(text), public.skater_name_plain(text), public.forget_old_skater_names() from public, anon, authenticated;
revoke execute on function public.set_skater_name(text), public.take_down_skater_name(text) from public, anon;
grant execute on function public.set_skater_name(text), public.take_down_skater_name(text) to authenticated;

-- Every hour, by Supabase's scheduler. CI's plain Postgres has none, so this does nothing there.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-old-skater-names', '23 * * * *', 'select public.forget_old_skater_names()')$cron$;
    exception when others then
      raise warning 'The clean-up could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
