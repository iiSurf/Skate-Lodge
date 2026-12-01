-- Profiles (the owner's choices and approved drawing, 2026-11-30, design/profile.html): friends only, choices only (no
-- typed words), a picture from a set we drew, a ring colour from the level road, and an animated charm earned by a level
-- or a badge. The database decides what's unlocked and who may look.

-- ---------- what a skater can choose ----------

create table public.charms (
  id text primary key check (id ~ '^[a-z]{2,20}$'),
  name text not null,
  level integer check (level between 2 and 200),
  badge text,
  check ((level is null) <> (badge is null))
);
insert into public.charms (id, name, level, badge) values
  ('skate', 'Skate', 2, null),
  ('flake', 'Snowflake', 4, null),
  ('star', 'Gold star', 6, null),
  ('bunny', 'Bunny guard', null, 'first-session'),
  ('heart', 'Heart tracing', 8, null),
  ('cocoa', 'Cocoa', null, 'sessions-10'),
  ('mitten', 'Mitten', 10, null),
  ('moon', 'Night skate', 12, null);
alter table public.charms enable row level security;
create policy "anyone reads charms" on public.charms for select to anon, authenticated using (true);
revoke all on public.charms from anon, authenticated;
grant select on public.charms to anon, authenticated;

alter table public.profiles
  add column picture text check (picture in ('rink', 'pond', 'peaks', 'skates', 'flakes', 'lodge')),
  add column ring_colour text check (ring_colour ~ '^#[0-9a-f]{6}$'),
  add column charm text references public.charms on delete set null;

-- ---------- helpers (server functions only) ----------

-- A skater's level and earned badge ids, worked out the same way as everywhere else.
create function public.look_state(p_uid uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  items public.xp_item[] := public.all_items(p_uid);
  st jsonb := public.progress_state(p_uid, items);
begin
  return jsonb_build_object(
    'level', (st ->> 'level')::integer,
    'badges', coalesce((select jsonb_agg(b ->> 'id' order by b ->> 'earned', b ->> 'id')
                        from jsonb_array_elements(public.badges_for(p_uid, items, st)) b where b ->> 'earned' is not null), '[]'::jsonb));
end;
$$;

create function public.charm_unlocked(p_charm text, p_state jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.charms c where c.id = p_charm
    and (c.level <= (p_state ->> 'level')::integer or (c.badge is not null and p_state -> 'badges' ? c.badge)));
$$;

-- ---------- for skaters ----------

-- Your own choices and what's unlocked.
create function public.my_look()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  st jsonb;
  p record;
begin
  perform public.ready_or_stop();
  st := public.look_state(auth.uid());
  select * into p from public.profiles where id = auth.uid();
  return jsonb_build_object(
    'username', p.username, 'colour', p.avatar_colour, 'title', p.title,
    'picture', p.picture, 'ring', p.ring_colour, 'charm', p.charm, 'level', st -> 'level',
    'rings', coalesce((select jsonb_agg(r.value order by r.level) from public.level_rewards r where r.kind = 'colour' and r.level <= (st ->> 'level')::integer), '[]'::jsonb),
    'charms', coalesce((select jsonb_agg(c.id order by c.id) from public.charms c where public.charm_unlocked(c.id, st)), '[]'::jsonb));
end;
$$;

-- Saves one choice at a time (a null leaves that one as it is; 'none' clears it).
create function public.set_profile(p_picture text default null, p_ring text default null, p_charm text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  st jsonb;
begin
  perform public.ready_or_stop();
  if p_picture is not null and p_picture <> 'none' and p_picture not in ('rink', 'pond', 'peaks', 'skates', 'flakes', 'lodge') then
    return jsonb_build_object('ok', false, 'why', 'That picture isn''t one of ours.');
  end if;
  if p_ring is not null or p_charm is not null then
    st := public.look_state(uid);
  end if;
  if p_ring is not null and p_ring <> 'none' and not exists (
      select 1 from public.level_rewards r where r.kind = 'colour' and r.value = p_ring and r.level <= (st ->> 'level')::integer) then
    return jsonb_build_object('ok', false, 'why', 'That colour isn''t unlocked yet.');
  end if;
  if p_charm is not null and p_charm <> 'none' and not public.charm_unlocked(p_charm, st) then
    return jsonb_build_object('ok', false, 'why', 'That charm isn''t unlocked yet.');
  end if;
  update public.profiles set
    picture = case when p_picture is null then picture when p_picture = 'none' then null else p_picture end,
    ring_colour = case when p_ring is null then ring_colour when p_ring = 'none' then null else p_ring end,
    charm = case when p_charm is null then charm when p_charm = 'none' then null else p_charm end
  where id = uid;
  return jsonb_build_object('ok', true);
end;
$$;

-- A friend's profile. Anyone else (not a friend, blocked either way, paused, or no such name) gets the same answer.
create function public.friend_profile(p_username text)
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
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  if other is null or other = me or not public.are_friends(me, other) or public.is_blocked_between(me, other) then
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

-- ---------- who may call what ----------

revoke execute on function public.look_state(uuid), public.charm_unlocked(text, jsonb) from public, anon, authenticated;
revoke execute on function public.my_look(), public.set_profile(text, text, text), public.friend_profile(text) from public, anon;
grant execute on function public.my_look(), public.set_profile(text, text, text), public.friend_profile(text) to authenticated;
