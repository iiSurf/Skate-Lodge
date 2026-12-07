-- A skater's records that were kept on the phone only, now kept in their account too, so a lost phone loses nothing
-- (the owner, 2026-12-06: "Any important details in the entire application can not be stored in the phone browser, it
-- has to be stored safely in supabase"; the plan in LOG.md was approved the same day, "Yes, build it").
--
-- Five tables, each the skater's own and nobody else's: planned programs, starred calendar sessions, Choose my ice
-- choices, ticked drills, and two settings. Shaped like the practice log (0003): the account is the signed-in one, rows
-- go with the account when it is deleted, and every row is readable and writable only by its own account, with two-step
-- sign-in passed and the account not paused (account_ready). No coach, friend, club or admin can read any of it, and
-- nothing here feeds the rink map.
--
-- Stays on the phone on purpose: Jump Lab's videos, the music file and its shape (the loudness bars), the last rink
-- picked, the half-written practice log and the under-13 marker.
--
-- Every field has a shape and a length the database checks, whatever the page sends (SECURITY.md section 4), and each
-- account has a limit of rows. updated_at is the phone's time of the change: when one program is changed on two phones
-- before either syncs, the later change wins whole (the owner, 2026-12-06). synced_at is the server's own clock.

-- ---------- shapes ----------

-- A drawn path: no points, or 2 to 400 points of [x, y] on the 200 by 100 rink.
create function public.program_path_ok(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  q jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 400 or jsonb_array_length(p) = 1 then
    return false;
  end if;
  for q in select v from jsonb_array_elements(p) v loop
    if jsonb_typeof(q) <> 'array' or jsonb_array_length(q) <> 2
       or jsonb_typeof(q -> 0) <> 'number' or jsonb_typeof(q -> 1) <> 'number' then
      return false;
    end if;
    if (q ->> 0)::numeric not between 0 and 200 or (q ->> 1)::numeric not between 0 and 100 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- A number in a range, or (when may_be_null) JSON null or missing.
create function public.json_number_in(v jsonb, lo numeric, hi numeric, may_be_null boolean)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if v is null or jsonb_typeof(v) = 'null' then
    return may_be_null;
  end if;
  return jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between lo and hi;
end;
$$;

-- Words a skater typed: a string of 1 to max characters with no control characters.
create function public.json_words(v jsonb, max integer)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return v is not null and jsonb_typeof(v) = 'string' and char_length(v #>> '{}') between 1 and max
    and (v #>> '{}') !~ '[[:cntrl:]]';
end;
$$;

-- At most 30 elements, each exactly as the planner keeps it (js/program/plan.js, cleanElement), with different ids.
create function public.program_elements_ok(e jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
  c jsonb;
begin
  if e is null or jsonb_typeof(e) <> 'array' or jsonb_array_length(e) > 30 then
    return false;
  end if;
  for x in select v from jsonb_array_elements(e) v loop
    if jsonb_typeof(x) <> 'object' then
      return false;
    end if;
    if exists (select 1 from jsonb_object_keys(x) k where k not in ('id', 'name', 'type', 'codes', 'skillId', 'x', 'y', 'at', 'dur')) then
      return false;
    end if;
    if jsonb_typeof(x -> 'id') is distinct from 'string' or (x ->> 'id') !~ '^[A-Za-z0-9-]{1,64}$' then
      return false;
    end if;
    if not public.json_words(x -> 'name', 60) then
      return false;
    end if;
    if jsonb_typeof(x -> 'type') is distinct from 'string' or (x ->> 'type') not in ('jump', 'spin', 'steps', 'move') then
      return false;
    end if;
    if x ? 'codes' then
      if jsonb_typeof(x -> 'codes') <> 'array' or jsonb_array_length(x -> 'codes') > 3 then
        return false;
      end if;
      for c in select v from jsonb_array_elements(x -> 'codes') v loop
        if jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^[0-9A-Za-z]{1,6}$' then
          return false;
        end if;
      end loop;
    end if;
    if x ? 'skillId' and (jsonb_typeof(x -> 'skillId') <> 'string' or (x ->> 'skillId') !~ '^[a-z0-9.-]{0,80}$') then
      return false;
    end if;
    -- Placed on the rink (both x and y) or not yet (neither).
    if not public.json_number_in(x -> 'x', 0, 200, true) or not public.json_number_in(x -> 'y', 0, 100, true)
       or ((x -> 'x') is null or jsonb_typeof(x -> 'x') = 'null') <> ((x -> 'y') is null or jsonb_typeof(x -> 'y') = 'null') then
      return false;
    end if;
    if not public.json_number_in(x -> 'at', 0, 600, true) or not public.json_number_in(x -> 'dur', 1, 60, false) then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(e) v) = jsonb_array_length(e);
end;
$$;

-- At most 20 moments in the music: an id, a time and a few words.
create function public.program_moments_ok(m jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if m is null or jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 20 then
    return false;
  end if;
  for x in select v from jsonb_array_elements(m) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['at', 'id', 'text'] then
      return false;
    end if;
    if jsonb_typeof(x -> 'id') <> 'string' or (x ->> 'id') !~ '^[A-Za-z0-9-]{1,64}$'
       or not public.json_number_in(x -> 'at', 0, 600, false) or not public.json_words(x -> 'text', 30) then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(m) v) = jsonb_array_length(m);
end;
$$;

-- A starred calendar session, as the Ice page keys it: rink|day|start|end|kind. (Stars on shared sessions are already
-- the account's own, 0017.)
create function public.ice_pick_keys_ok(keys text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select keys is not null and cardinality(keys) <= 500 and array_position(keys, null) is null and coalesce(bool_and(
    k ~ '^[a-z0-9-]{2,40}\|[0-9]{4}-[0-9]{2}-[0-9]{2}\|([01][0-9]|2[0-3]):[0-5][0-9]\|([01][0-9]|2[0-3]):[0-5][0-9]\|(freestyle|public|collegiate|stick|learn|adult|other)$'
  ), true)
  from unnest(keys) k;
$$;

-- Choose my ice: rink|kind.
create function public.my_ice_keys_ok(keys text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select keys is not null and cardinality(keys) <= 200 and array_position(keys, null) is null and coalesce(bool_and(
    k ~ '^[a-z0-9-]{2,40}\|(freestyle|public|collegiate|stick|learn|adult|other)$'
  ), true)
  from unnest(keys) k;
$$;

-- Ticked drills on one skill page: the drill numbers, each once.
create function public.drill_numbers_ok(done smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select done is not null and cardinality(done) <= 40
    and array_position(done, null) is null and coalesce(bool_and(d between 0 and 39), true)
    and (select count(distinct d) from unnest(done) d) = cardinality(done)
  from unnest(done) d;
$$;

-- ---------- tables ----------

create table public.programs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9-]{1,64}$'),
  name text not null check (char_length(name) between 1 and 60 and name !~ '[[:cntrl:]]'),
  kind text not null check (kind in ('free', 'short', 'showcase', 'exhibition', 'rhythm', 'freedance', 'pairs', 'other')),
  length_sec integer not null check (length_sec between 20 and 600),
  event text not null default '' check (char_length(event) <= 60 and event !~ '[[:cntrl:]]'),
  event_date date check (event_date between '2000-01-01' and '2100-01-01'),
  path jsonb not null default '[]'::jsonb check (public.program_path_ok(path)),
  elements jsonb not null default '[]'::jsonb check (public.program_elements_ok(elements)),
  moments jsonb not null default '[]'::jsonb check (public.program_moments_ok(moments)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  primary key (user_id, id),
  check (octet_length(path::text) + octet_length(elements::text) + octet_length(moments::text) <= 65536)
);

create table public.ice_picks (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  keys text[] not null default '{}' check (public.ice_pick_keys_ok(keys)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now()
);

create table public.my_ice_choices (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  choices text[] not null default '{}' check (public.my_ice_keys_ok(choices)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now()
);

create table public.skill_drills (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  skill_id text not null check (skill_id ~ '^[a-z0-9.-]{1,120}$'),
  done smallint[] not null default '{}' check (public.drill_numbers_ok(done)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  primary key (user_id, skill_id)
);

-- The colour theme (account/look.js's list) and My ice or All ice on the Ice page. Choices, never typed.
create table public.phone_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  look text check (look in ('aurora', 'cabin', 'sunrise', 'snowglobe', 'evergreen', 'bold', 'iceberry', 'purplegold', 'seattle', 'nightice', 'journal')),
  ice_view text check (ice_view in ('mine', 'all')),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now()
);

-- ---------- limits, and the server's clock ----------

-- 40 programs (as on the phone) and 500 skill pages of drills an account. Changing a row already there is always fine.
create function public.records_under_the_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
  cap integer;
begin
  if tg_table_name = 'programs' then
    cap := 40;
    if exists (select 1 from public.programs p where p.user_id = new.user_id and p.id = new.id) then return new; end if;
    select count(*) into n from public.programs p where p.user_id = new.user_id;
  elsif tg_table_name = 'skill_drills' then
    cap := 500;
    if exists (select 1 from public.skill_drills d where d.user_id = new.user_id and d.skill_id = new.skill_id) then return new; end if;
    select count(*) into n from public.skill_drills d where d.user_id = new.user_id;
  else
    return new;
  end if;
  if n >= cap then
    raise exception 'This account has reached its limit of % here.', cap using errcode = '54000';
  end if;
  return new;
end;
$$;
create trigger programs_limit before insert on public.programs for each row execute function public.records_under_the_limit();
create trigger drills_limit before insert on public.skill_drills for each row execute function public.records_under_the_limit();

-- A phone whose clock runs ahead would otherwise win every later change until its clock's date: a change's time is never
-- later than the server's clock (the separate review, 2026-12-06).
create function public.updated_not_ahead()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := least(new.updated_at, now() + interval '5 minutes');
  return new;
end;
$$;
create trigger programs_not_ahead before insert or update on public.programs for each row execute function public.updated_not_ahead();
create trigger ice_picks_not_ahead before insert or update on public.ice_picks for each row execute function public.updated_not_ahead();
create trigger my_ice_not_ahead before insert or update on public.my_ice_choices for each row execute function public.updated_not_ahead();
create trigger drills_not_ahead before insert or update on public.skill_drills for each row execute function public.updated_not_ahead();
create trigger settings_not_ahead before insert or update on public.phone_settings for each row execute function public.updated_not_ahead();

create trigger programs_synced_at before insert or update on public.programs for each row execute function public.stamp_synced_at();
create trigger ice_picks_synced_at before insert or update on public.ice_picks for each row execute function public.stamp_synced_at();
create trigger my_ice_synced_at before insert or update on public.my_ice_choices for each row execute function public.stamp_synced_at();
create trigger drills_synced_at before insert or update on public.skill_drills for each row execute function public.stamp_synced_at();
create trigger settings_synced_at before insert or update on public.phone_settings for each row execute function public.stamp_synced_at();

-- ---------- who may read and change what ----------

alter table public.programs enable row level security;
alter table public.ice_picks enable row level security;
alter table public.my_ice_choices enable row level security;
alter table public.skill_drills enable row level security;
alter table public.phone_settings enable row level security;

create policy "own programs" on public.programs for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own ice picks" on public.ice_picks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own my ice" on public.my_ice_choices for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own drills" on public.skill_drills for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own settings" on public.phone_settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "ready: programs" on public.programs as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: ice picks" on public.ice_picks as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: my ice" on public.my_ice_choices as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: drills" on public.skill_drills as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
create policy "ready: settings" on public.phone_settings as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));

revoke all on public.programs, public.ice_picks, public.my_ice_choices, public.skill_drills, public.phone_settings from anon, authenticated;
grant select, insert, update, delete on public.programs, public.ice_picks, public.my_ice_choices, public.skill_drills, public.phone_settings to authenticated;

revoke execute on function public.records_under_the_limit() from public, anon, authenticated;
revoke execute on function public.updated_not_ahead() from public, anon, authenticated;
-- The shape checks have no extra powers and read nothing: the table checks run them as whoever writes the row.
