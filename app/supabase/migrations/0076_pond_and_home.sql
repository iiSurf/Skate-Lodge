-- Your pond in the new look, and the two tops of Home (the owner, 2026-12-24, design/pond-new.jpg and design/home-pond.jpg).
--
-- 1. How your skater stands on your pond and at the top of Home: one of eight, kept in the look (0072), so the same people
--    who see a skater's clothes see it and nobody else does. "stands" tells the page it can be saved here.
-- 2. Which top Home shows, your pond or the night rink: one of two, kept with your other settings (0028, own row only). The
--    phone sends it only once it's been picked (account/records.js), so the settings still sync before this is in.
--
-- 3. Which of the ten small things in Learn the app a skater has tried (design/tour-try.jpg): names from a fixed list, kept in
--    the same row, so a new phone knows.
--
-- Nothing typed is kept, and nobody else can read which top someone picked or what they've tried. Safe to run twice.

create or replace function public.look_ok(l jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(l) = 'object' and l <> '{}'::jsonb then coalesce((
    select bool_and(jsonb_typeof(e.v) = 'string' and coalesce(e.v #>> '{}' = any (case e.k
      when 'hair' then array['loose', 'waves', 'curls', 'braids', 'french', 'twists', 'buns', 'messy', 'topknot', 'pony', 'bun', 'sweep', 'crop', 'quiff', 'shag', 'curly', 'coils', 'buzz']
      when 'hat' then array['off']
      when 'eyes' then array['#3a2618', '#8a6a2b', '#5a9e5c', '#4f95d6', '#8fa3b5', '#2f7f86', '#7c5bc0']
      when 'lids' then array['soft']
      when 'lashes' then array['on']
      when 'liner' then array['on']
      when 'brows' then array['on']
      when 'shadow' then array['#8d5bd6', '#e8b04a', '#6fb8ff', '#e58aa8', '#8a6a58']
      when 'lips' then array['#cf7a78', '#b3264a', '#c2202f', '#8e2c3e', '#d8607a']
      when 'cheeks' then array['#ee8f8f', '#e8607a', '#c9705a', '#d98a5c', '#b05a7a']
      when 'gems' then array['on']
      when 'beard' then array['stubble', 'short', 'full', 'goatee', 'mustache']
      when 'freckles' then array['on']
      when 'glasses' then array['on']
      when 'hoops' then array['on']
      when 'pose' then array['wave', 'cheer', 'spin', 'back', 'land', 'lay', 'snow']
      when 'behind' then array['#cfe0ff', '#ffd3e2', '#c9efdf', '#ffe4ad', '#ddd3ff', '#ffd0c2', '#c6ecfb', '#1b2060']
      when 'stand' then array['wave', 'hips', 'cheer', 'star', 'glide', 'spiral', 'layback', 'land']
    end), false)) from jsonb_each(l) e(k, v)), false) else false end;
$$;

create or replace function public.my_outfit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select jsonb_build_object('outfit', p.outfit, 'name', p.skater_name, 'wearing', p.wearing, 'sets_from', public.sets_from(p.id), 'looks', true, 'stands', true) from public.profiles p where p.id = auth.uid());
end;
$$;

alter table public.phone_settings add column if not exists home_top text;
alter table public.phone_settings drop constraint if exists phone_settings_home_top;
alter table public.phone_settings add constraint phone_settings_home_top check (home_top in ('pond', 'rink'));

alter table public.phone_settings add column if not exists learned text[];
alter table public.phone_settings drop constraint if exists phone_settings_learned;
alter table public.phone_settings add constraint phone_settings_learned check (
  learned <@ array['landed', 'star', 'takeoff', 'friend', 'bake', 'dress', 'session', 'move', 'stamp', 'here'] and cardinality(learned) <= 10 and array_position(learned, null) is null);
