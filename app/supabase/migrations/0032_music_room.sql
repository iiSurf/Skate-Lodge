-- The music room (the owner, 2026-12-11: the drawing design/music-room.html approved, "Approve, build it"; the plan in
-- LOG.md the same day).
--
-- The music file itself never comes here: it stays on the skater's phone (the owner, 2026-11-20: it "is never uploaded
-- to our server, never passed to another skater, and never hosted by us"). What the skater makes with it is kept with
-- the program, like everything else a skater records (the owner, 2026-12-06), so a lost phone loses none of it:
--   music: the countdown and speed chosen, saved sections (from one element or music moment to another), and the file's
--          name and length, so the music room can ask for it again by name on a new phone;
--   runs:  run-throughs counted by day, [day, clean, mostly, stopped]. A day only: never a time and never a rink.
-- The element times the skater marks are the program's own elements' "at" (0028), so nothing new is needed for them.
-- Both are the skater's own, under the programs table's rules (0028): only they read or change them.

-- Exactly as the music room keeps it (js/music/clean.js, cleanMusic).
create function public.program_music_ok(m jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb;
  f jsonb;
  n integer := 0;
begin
  if m is null or jsonb_typeof(m) <> 'object' then
    return false;
  end if;
  if exists (select 1 from jsonb_object_keys(m) k where k not in ('countdown', 'speed', 'sections', 'file')) then
    return false;
  end if;
  if m ? 'countdown' and (jsonb_typeof(m -> 'countdown') <> 'number' or (m ->> 'countdown') not in ('0', '5', '10', '15')) then
    return false;
  end if;
  if m ? 'speed' and (jsonb_typeof(m -> 'speed') <> 'number' or (m ->> 'speed') not in ('100', '90', '80', '75')) then
    return false;
  end if;
  if m ? 'sections' then
    if jsonb_typeof(m -> 'sections') <> 'array' or jsonb_array_length(m -> 'sections') > 10 then
      return false;
    end if;
    for s in select v from jsonb_array_elements(m -> 'sections') v loop
      if jsonb_typeof(s) <> 'object' then
        return false;
      end if;
      if exists (select 1 from jsonb_object_keys(s) k where k not in ('id', 'a', 'b', 'lead', 'repeat', 'speed')) then
        return false;
      end if;
      if jsonb_typeof(s -> 'id') is distinct from 'string' or (s ->> 'id') !~ '^[A-Za-z0-9-]{1,64}$'
         or jsonb_typeof(s -> 'a') is distinct from 'string' or (s ->> 'a') !~ '^[em]:[A-Za-z0-9-]{1,64}$'
         or jsonb_typeof(s -> 'b') is distinct from 'string' or (s ->> 'b') !~ '^[em]:[A-Za-z0-9-]{1,64}$'
         or jsonb_typeof(s -> 'lead') is distinct from 'number' or (s ->> 'lead') not in ('0', '3', '5')
         or jsonb_typeof(s -> 'repeat') is distinct from 'number' or (s ->> 'repeat') not in ('0', '1', '3')
         or jsonb_typeof(s -> 'speed') is distinct from 'number' or (s ->> 'speed') not in ('100', '90', '80', '75') then
        return false;
      end if;
      n := n + 1;
    end loop;
    if n <> (select count(distinct v ->> 'id') from jsonb_array_elements(m -> 'sections') v) then
      return false;
    end if;
  end if;
  if m ? 'file' and jsonb_typeof(m -> 'file') <> 'null' then
    f := m -> 'file';
    if jsonb_typeof(f) <> 'object' or exists (select 1 from jsonb_object_keys(f) k where k not in ('name', 'sec')) then
      return false;
    end if;
    if not public.json_words(f -> 'name', 120) then
      return false;
    end if;
    if jsonb_typeof(f -> 'sec') is distinct from 'number' or (f ->> 'sec') !~ '^[0-9]{1,3}$' or (f ->> 'sec')::integer not between 1 and 600 then
      return false;
    end if;
  end if;
  return true;
end;
$$;

-- At most 400 days, newest first or not, one entry a day, each [day, clean, mostly, stopped] with counts of 0 to 100
-- (js/music/clean.js, cleanRuns).
create function public.program_runs_ok(r jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
  i integer;
begin
  if r is null or jsonb_typeof(r) <> 'array' or jsonb_array_length(r) > 400 then
    return false;
  end if;
  for x in select v from jsonb_array_elements(r) v loop
    if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) <> 4 then
      return false;
    end if;
    if jsonb_typeof(x -> 0) <> 'string' or (x ->> 0) !~ '^\d{4}-\d{2}-\d{2}$' then
      return false;
    end if;
    begin
      if (x ->> 0)::date not between '2000-01-01' and '2100-01-01' then
        return false;
      end if;
    exception when others then
      return false;
    end;
    for i in 1..3 loop
      if jsonb_typeof(x -> i) <> 'number' or (x ->> i) !~ '^[0-9]{1,3}$' or (x ->> i)::integer > 100 then
        return false;
      end if;
    end loop;
  end loop;
  if (select count(distinct v ->> 0) from jsonb_array_elements(r) v) <> jsonb_array_length(r) then
    return false;
  end if;
  return true;
end;
$$;

alter table public.programs
  add column music jsonb not null default '{}'::jsonb check (public.program_music_ok(music)),
  add column runs jsonb not null default '[]'::jsonb check (public.program_runs_ok(runs)),
  add constraint programs_music_size check (octet_length(music::text) + octet_length(runs::text) <= 32768);
-- The shape checks have no extra powers and read nothing: the table checks run them as whoever writes the row.
