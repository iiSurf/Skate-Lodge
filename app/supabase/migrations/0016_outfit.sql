-- The outfit editor (the owner approved the drawing and its three suggestions, 2026-12-01, design/outfit.html): your
-- skater's colours, one for each piece, chosen from a fixed set of 16 (8 skin tones, 8 hair colours). Every colour is
-- free. Saved with the profile, so friends and clubmates see your skater, and every skill card plays in your colours on
-- any phone you sign in on. The database keeps only colours from the sets: choices, never anything typed.

create function public.outfit_ok(o jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(o) = 'object'
    and (select array_agg(k order by k) from jsonb_object_keys(o) k) = array['gloves', 'hair', 'jacket', 'pants', 'skates', 'skin', 'toque']
    and (select bool_and(jsonb_typeof(o -> k) = 'string' and o ->> k = any (array[
          '#c8402f', '#e8833a', '#f4c04e', '#f2e3b3', '#1f7a4f', '#127a73', '#9fd3f5', '#2a7fc1',
          '#22355a', '#7b4fc8', '#c9b8ff', '#e98fb5', '#f4f4f0', '#8a939c', '#3a3f47', '#1b1d22']))
         from unnest(array['toque', 'jacket', 'pants', 'gloves', 'skates']) k)
    and o ->> 'skin' = any (array['#f6d8c4', '#f0c7a8', '#e4b08c', '#d9a37e', '#c08a63', '#a46b47', '#7c4e33', '#55342a'])
    and o ->> 'hair' = any (array['#f1dc9a', '#d7a35a', '#a0662c', '#7a3e22', '#3b2a20', '#1e1611', '#9aa3ad', '#c8402f']);
$$;

alter table public.profiles add column outfit jsonb check (outfit is null or public.outfit_ok(outfit));

-- Your own outfit (null until you save one).
create function public.my_outfit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object('outfit', (select p.outfit from public.profiles p where p.id = auth.uid()));
end;
$$;

-- Saves the whole outfit at once; anything not from the sets is refused and nothing changes. 'null' clears it.
create function public.set_outfit(p_outfit jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if p_outfit is not null and p_outfit <> 'null'::jsonb and not public.outfit_ok(p_outfit) then
    return jsonb_build_object('ok', false, 'why', 'Those colours aren''t all from our set.');
  end if;
  update public.profiles set outfit = nullif(p_outfit, 'null'::jsonb) where id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- A friend's or clubmate's profile now carries their outfit too. The same rules as 0015: anyone else gets {"ok": false}.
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
    'picture', p.picture, 'ring', p.ring_colour, 'charm', p.charm, 'outfit', p.outfit,
    'level', st -> 'level', 'badge_count', jsonb_array_length(st -> 'badges'),
    'badges', coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements_text(st -> 'badges') x limit 4) y), '[]'::jsonb),
    'stamps', (select count(*) from public.rink_stamps s where s.user_id = other),
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;

-- outfit_ok stays callable by everyone: it only compares colours, and the check on profiles runs it on every change to a row.
revoke execute on function public.my_outfit(), public.set_outfit(jsonb) from public, anon;
grant execute on function public.my_outfit(), public.set_outfit(jsonb) to authenticated;
