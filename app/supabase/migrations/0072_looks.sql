-- A skater's look (the owner, 2026-12-24, design/skater-hair.jpg and design/skater-look.jpg): 18 hairstyles, eye colors,
-- lashes, makeup, beards, freckles, glasses, hoops, the hat on or off, and the pose and color of their profile picture
-- (design/first-faces.jpg). Every choice is free and open to everyone, and
-- nobody is asked if they are a woman or a man. It is kept inside the outfit, so everyone who already sees a skater's
-- clothes sees their look, and nobody else does. The database keeps only choices from these lists, never anything typed.
-- Safe to run twice.

-- One skater's look: only these keys, each with one of its own choices. The page has the same lists (js/skill/lookbook.js).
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
    end), false)) from jsonb_each(l) e(k, v)), false) else false end;
$$;

-- An outfit is the seven pieces (0016), and the look if there is one.
create or replace function public.outfit_ok(o jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_typeof(o) = 'object' -- (second look, 2026-12-05)
    and (select array_agg(k order by k) from jsonb_object_keys(o) k where k <> 'look') = array['gloves', 'hair', 'jacket', 'pants', 'skates', 'skin', 'toque']
    and (select bool_and(jsonb_typeof(o -> k) = 'string' and o ->> k = any (array[
          '#c8402f', '#e8833a', '#f4c04e', '#f2e3b3', '#1f7a4f', '#127a73', '#9fd3f5', '#2a7fc1',
          '#22355a', '#7b4fc8', '#c9b8ff', '#e98fb5', '#f4f4f0', '#8a939c', '#3a3f47', '#1b1d22']))
         from unnest(array['toque', 'jacket', 'pants', 'gloves', 'skates']) k)
    and o ->> 'skin' = any (array['#f6d8c4', '#f0c7a8', '#e4b08c', '#d9a37e', '#c08a63', '#a46b47', '#7c4e33', '#55342a'])
    and o ->> 'hair' = any (array['#f1dc9a', '#d7a35a', '#a0662c', '#7a3e22', '#3b2a20', '#1e1611', '#9aa3ad', '#c8402f'])
    and (not o ? 'look' or public.look_ok(o -> 'look')), false);
$$;

-- "looks" tells the page that a look can be saved here, so it never offers what the database would refuse.
create or replace function public.my_outfit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return (select jsonb_build_object('outfit', p.outfit, 'name', p.skater_name, 'wearing', p.wearing, 'sets_from', public.sets_from(p.id), 'looks', true) from public.profiles p where p.id = auth.uid());
end;
$$;
