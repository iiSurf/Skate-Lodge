-- One small request could fill the database's memory (found by the review of 0066, 2026-12-23). A record a skater saves may
-- hold numbers, and the database keeps a number exactly as it was sent. "0e-16000" is eight letters long, and written out it
-- is a nought with 16,000 more behind the point. The size checks write a record out to measure it, so a small record full of
-- those became hundreds of megabytes before it was refused. The page never sends one, but any signed-in account could have.
--
-- Now every record's numbers are looked at first, without writing them out. Anything a phone or a computer can really work
-- out passes (they stop at about 340 places); anything longer is refused. Nothing already saved changes.

create function public.calm_json(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or not exists (select 1 from jsonb_path_query(p, 'strict $.**') x(v)
    where case when jsonb_typeof(x.v) = 'number' then scale((x.v)::numeric) > 400 or abs((x.v)::numeric) >= 1e310 else false end);
$$;

-- Before the row's own size checks, which is why its name starts with "a": triggers run in the order of their names.
create function public.on_json_calm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.calm_json(to_jsonb(new)) then
    raise exception 'a number in this is too long' using errcode = '22003';
  end if;
  return new;
end;
$$;
revoke execute on function public.calm_json(jsonb), public.on_json_calm() from public, anon, authenticated;

create trigger a_json_calm before insert or update on public.aches for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.journal_pages for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.jump_results for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.practice_plans for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.programs for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.punch_cards for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.skates for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.warmups for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.week_picks for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.coach_clips for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.coach_clip_notes for each row execute function public.on_json_calm();
create trigger a_json_calm before insert or update on public.profiles for each row execute function public.on_json_calm();

-- The same look for a skeleton sent to a coach (0044), which is measured before it reaches its table.
-- A skeleton as Jump Lab keeps it, rebuilt from numbers only: { w, h, fps, from, frames: [ null or [[x, y, seen?] ...]
-- up to 33 ] up to 480 }. Anything else in it is dropped, so nothing hides in it; null for something that isn't one.
create or replace function public.clean_points(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  fr jsonb;
  out jsonb;
begin
  if not public.calm_json(p) then
    return null;
  end if;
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
