-- Your skates, kept in the account (the owner, 2026-12-09: several pairs of skates, each with its own blades, the
-- sharpenings and every pair of boots; the plan in LOG.md, "Yes, build it"). The rule since 2026-12-06 holds: anything
-- important is kept in the account, not only on the phone.
--
-- One record an account, like the settings (0028): the pairs, the boots and the sharpenings, each a list the database
-- checks item by item, exactly as the phone keeps it (js/skates/model.js, cleanSkates). The later change wins whole.
-- Only the account's own skater can read or write it, with two-step sign-in passed and the account not paused
-- (account_ready). No coach, friend, club or admin reads it, and nothing here feeds the rink map. The names typed for
-- boots, blades and shops are seen by their owner only.
--
-- Practice sessions get two fields: the pair a session was skated in, and whether New ice session timed it. A timed
-- session keeps its day and minutes, like every session. (When this was written the tap that started it stayed on the
-- phone. The owner chose on 2026-12-12 to keep a timed session's start and end too: 0039 adds them. They say when a
-- skater was at the rink the session names, so they are the skater's own: only the skater reads their own sessions,
-- and a coach sees days and totals only (0022), never the times. This comment changed on 2026-12-13; the SQL did not.)

-- ---------- shapes ----------

-- Text a skater typed: a string of 0 to max letters, no control characters. Empty is fine (the names are optional).
create function public.skate_text_ok(v jsonb, max integer)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return v is not null and jsonb_typeof(v) = 'string' and char_length(v #>> '{}') <= max and (v #>> '{}') !~ '[[:cntrl:]]';
end;
$$;

create function public.skate_id_ok(v jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return v is not null and jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^[A-Za-z0-9-]{1,64}$';
end;
$$;

-- A whole number from lo to hi.
create function public.skate_int_ok(v jsonb, lo integer, hi integer)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return v is not null and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric = trunc((v #>> '{}')::numeric)
    and (v #>> '{}')::numeric between lo and hi;
end;
$$;

-- A time from 2000 to 2100, written as the phone writes it (an ISO time).
create function public.skate_time_ok(v jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if v is null or jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 40 or (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}T' then
    return false;
  end if;
  return (v #>> '{}')::timestamptz between '2000-01-01' and '2100-01-01';
exception when others then
  return false;
end;
$$;

-- A day, YYYY-MM-DD, that exists, from 2000-01-02 to 2099-12-31.
create function public.skate_day_ok(v jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if v is null or jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then
    return false;
  end if;
  return to_char((v #>> '{}')::date, 'YYYY-MM-DD') = (v #>> '{}') and (v #>> '{}')::date between '2000-01-02' and '2099-12-31';
exception when others then
  return false;
end;
$$;

-- When a count starts: exactly { at, day }.
create function public.skate_cut_ok(v jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return v is not null and jsonb_typeof(v) = 'object'
    and (select array_agg(k order by k) from jsonb_object_keys(v) k) is not distinct from array['at', 'day']
    and public.skate_time_ok(v -> 'at') and public.skate_day_ok(v -> 'day');
end;
$$;

-- Up to 10 pairs, each exactly as the phone keeps it, with different ids.
create function public.skates_pairs_ok(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 10 then return false; end if;
  for x in select v from jsonb_array_elements(p) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['alerted', 'blades', 'id', 'kind', 'limitMin', 'remindAt', 'since', 'startMin']
       or not public.skate_id_ok(x -> 'id')
       or jsonb_typeof(x -> 'kind') <> 'string' or (x ->> 'kind') not in ('classic', 'frame')
       or not public.skate_text_ok(x -> 'blades', 40)
       or not public.skate_int_ok(x -> 'limitMin', 600, 3600)
       or not public.skate_cut_ok(x -> 'since')
       or not public.skate_int_ok(x -> 'startMin', 0, 6000)
       or not (x -> 'alerted' = '""'::jsonb or public.skate_time_ok(x -> 'alerted'))
       or not public.skate_int_ok(x -> 'remindAt', 0, 6600) then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(p) v) = jsonb_array_length(p);
end;
$$;

-- Up to 60 pairs of boots, each exactly as the phone keeps it, with different ids.
create function public.skates_boots_ok(b jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if b is null or jsonb_typeof(b) <> 'array' or jsonb_array_length(b) > 60 then return false; end if;
  for x in select v from jsonb_array_elements(b) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['color', 'from', 'id', 'name', 'pairId', 'since', 'startMin', 'until']
       or not public.skate_id_ok(x -> 'id') or not public.skate_id_ok(x -> 'pairId')
       or not public.skate_text_ok(x -> 'name', 40)
       or jsonb_typeof(x -> 'color') <> 'string' or (x ->> 'color') not in ('white', 'black', 'tan', 'navy', 'lilac', 'teal')
       or not public.skate_cut_ok(x -> 'since')
       or not (jsonb_typeof(x -> 'until') = 'null' or public.skate_cut_ok(x -> 'until'))
       or not public.skate_int_ok(x -> 'startMin', 0, 300000)
       or jsonb_typeof(x -> 'from') <> 'string' or (x ->> 'from') !~ '^(19|20)\d{2}-(0[1-9]|1[0-2])$' then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(b) v) = jsonb_array_length(b);
end;
$$;

-- Up to 300 sharpenings, each exactly as the phone keeps it, with different ids. The hollow is from the list, or empty.
create function public.skates_sharpenings_ok(s jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'array' or jsonb_array_length(s) > 300 then return false; end if;
  for x in select v from jsonb_array_elements(s) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['at', 'day', 'hollow', 'id', 'min', 'pairId', 'shop']
       or not public.skate_id_ok(x -> 'id') or not public.skate_id_ok(x -> 'pairId')
       or not public.skate_time_ok(x -> 'at') or not public.skate_day_ok(x -> 'day')
       or not public.skate_int_ok(x -> 'min', 0, 6000)
       or not public.skate_text_ok(x -> 'shop', 60)
       or jsonb_typeof(x -> 'hollow') <> 'string' or (x ->> 'hollow') not in ('', '3/8', '7/16', '1/2', '9/16', '5/8', '11/16', '3/4', '7/8', '1') then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(s) v) = jsonb_array_length(s);
end;
$$;

-- ---------- the record ----------

create table public.skates (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  current_pair text not null default '' check (current_pair = '' or current_pair ~ '^[A-Za-z0-9-]{1,64}$'),
  pairs jsonb not null default '[]'::jsonb check (public.skates_pairs_ok(pairs)),
  boots jsonb not null default '[]'::jsonb check (public.skates_boots_ok(boots)),
  sharpenings jsonb not null default '[]'::jsonb check (public.skates_sharpenings_ok(sharpenings)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  check (octet_length(pairs::text) + octet_length(boots::text) + octet_length(sharpenings::text) <= 131072)
);

create trigger skates_not_ahead before insert or update on public.skates for each row execute function public.updated_not_ahead();
create trigger skates_synced_at before insert or update on public.skates for each row execute function public.stamp_synced_at();

alter table public.skates enable row level security;
create policy "own skates" on public.skates for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: skates" on public.skates as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.skates from anon, authenticated;
grant select, insert, update, delete on public.skates to authenticated;

-- ---------- practice sessions: the pair, and whether it was timed ----------

alter table public.practice_sessions
  add column skates_id text check (skates_id ~ '^[A-Za-z0-9-]{1,64}$'),
  add column timed boolean not null default false;
