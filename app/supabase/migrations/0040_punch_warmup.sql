-- The punch card, and warm-up and cool-down, kept in the account (two decided items in ROADMAP.md, More tools; records
-- are saved to the account, the phone keeps a copy: Decided, Foundations; the plan in LOG.md, 2026-12-13). The phone's
-- copies: js/practice/punch.js (skatelodge.punch.v1) and js/warmup/model.js (skatelodge.warmup.v1).
--
-- One record an account each, like aches and rest (0038): the later change wins whole, so a card or routine removed on one
-- phone is gone from the account at the next sync. The database checks every item exactly as the phone keeps it.
--
-- Only the account's own skater reads or writes either record, with two-step sign-in passed and the account not paused
-- (account_ready). Prices are costs: private, like notes. No coach, friend, club or admin reads them, no function shows
-- them to anyone else, and nothing here feeds a shared view. Both are deleted with the account (user_id cascades), and
-- "Download everything" reads them (account.js). Fixed shapes only; the one typed text is a routine's optional name.

-- Up to 30 cards: exactly { id, rink, kind, punches, used, until, bought, price }. A punch card has 1 to 100 punches and
-- never more used than it has, and may have a last day; a pass has no punches and must have a last day. The rink is an
-- id in the rink list's shape (the list may change, so not a link to it). A price is whole cents, up to $10,000, or null.
create function public.punch_cards_ok(a jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
  n int;
  u int;
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 30 then return false; end if;
  for x in select v from jsonb_array_elements(a) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['bought', 'id', 'kind', 'price', 'punches', 'rink', 'until', 'used']
       or jsonb_typeof(x -> 'id') <> 'string' or (x ->> 'id') !~ '^[A-Za-z0-9-]{1,64}$'
       or jsonb_typeof(x -> 'rink') <> 'string' or (x ->> 'rink') !~ '^[a-z0-9-]{2,40}$'
       or not public.skate_day_ok(x -> 'bought')
       or not (x -> 'until' = '""'::jsonb or public.skate_day_ok(x -> 'until'))
       or not (x -> 'price' = 'null'::jsonb or (jsonb_typeof(x -> 'price') = 'number' and (x ->> 'price') ~ '^\d{1,7}$' and (x ->> 'price')::int <= 1000000))
       or jsonb_typeof(x -> 'punches') <> 'number' or (x ->> 'punches') !~ '^\d{1,3}$'
       or jsonb_typeof(x -> 'used') <> 'number' or (x ->> 'used') !~ '^\d{1,3}$'
       or jsonb_typeof(x -> 'kind') <> 'string' or (x ->> 'kind') not in ('punch', 'pass') then
      return false;
    end if;
    n := (x ->> 'punches')::int;
    u := (x ->> 'used')::int;
    if (x ->> 'kind') = 'punch' and not (n between 1 and 100 and u between 0 and n) then return false; end if;
    if (x ->> 'kind') = 'pass' and not (n = 0 and u = 0 and x -> 'until' <> '""'::jsonb) then return false; end if;
  end loop;
  -- Each card once.
  return (select count(distinct v ->> 'id') from jsonb_array_elements(a) v) = jsonb_array_length(a);
end;
$$;

-- The moves a routine can use: the phone's list (warmup/model.js MOVES), nothing else.
create function public.warmup_move_ok(m jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select m is not null and jsonb_typeof(m) = 'string' and (m #>> '{}') in ('march', 'walk', 'jog', 'jacks', 'high-knees',
    'butt-kicks', 'arm-circles', 'leg-swing-front', 'leg-swing-side', 'hip-circles', 'ankle-circles', 'squats', 'lunges',
    'skater-hops', 'two-foot-hops', 'heel-raises', 'twists', 'balance', 'calf', 'quad', 'hamstring', 'hip-flexor',
    'figure-four', 'butterfly', 'child-pose', 'cat-cow', 'shoulder', 'neck', 'breathe');
$$;

-- Up to 20 routines of the skater's own: exactly { id, name, kind, steps }, 1 to 20 steps of { move, sec }, the seconds
-- from the phone's list. The name may be empty, at most 40 characters, no control characters, no spaces at the ends.
-- Built-in routines' ids start with "b-" and live only in the page.
create function public.warmup_routines_ok(a jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
  s jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 20 then return false; end if;
  for x in select v from jsonb_array_elements(a) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['id', 'kind', 'name', 'steps']
       or jsonb_typeof(x -> 'id') <> 'string' or (x ->> 'id') !~ '^[A-Za-z0-9-]{1,64}$' or (x ->> 'id') like 'b-%'
       or jsonb_typeof(x -> 'kind') <> 'string' or (x ->> 'kind') not in ('warm', 'cool')
       or jsonb_typeof(x -> 'name') <> 'string' or char_length(x ->> 'name') > 40 or (x ->> 'name') ~ '[[:cntrl:]]'
       or (x ->> 'name') <> btrim(x ->> 'name')
       or jsonb_typeof(x -> 'steps') <> 'array' or jsonb_array_length(x -> 'steps') not between 1 and 20 then
      return false;
    end if;
    for s in select v from jsonb_array_elements(x -> 'steps') v loop
      if jsonb_typeof(s) <> 'object'
         or (select array_agg(k order by k) from jsonb_object_keys(s) k) is distinct from array['move', 'sec']
         or not public.warmup_move_ok(s -> 'move')
         or jsonb_typeof(s -> 'sec') <> 'number' or (s ->> 'sec') not in ('15', '20', '30', '45', '60', '90', '120') then
        return false;
      end if;
    end loop;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(a) v) = jsonb_array_length(a);
end;
$$;

-- Up to 1,000 routines finished: exactly { date, kind, routine, sec }, a real day, 1 second to an hour.
create function public.warmup_done_ok(a jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 1000 then return false; end if;
  for x in select v from jsonb_array_elements(a) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['date', 'kind', 'routine', 'sec']
       or not public.skate_day_ok(x -> 'date')
       or jsonb_typeof(x -> 'kind') <> 'string' or (x ->> 'kind') not in ('warm', 'cool')
       or jsonb_typeof(x -> 'routine') <> 'string' or (x ->> 'routine') !~ '^[A-Za-z0-9-]{1,64}$'
       or jsonb_typeof(x -> 'sec') <> 'number' or (x ->> 'sec') !~ '^\d{1,4}$' or (x ->> 'sec')::int not between 1 and 3600 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create table public.punch_cards (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  cards jsonb not null default '[]'::jsonb check (public.punch_cards_ok(cards)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  constraint punch_cards_size check (octet_length(cards::text) <= 65536)
);

create trigger punch_cards_not_ahead before insert or update on public.punch_cards for each row execute function public.updated_not_ahead();
create trigger punch_cards_synced_at before insert or update on public.punch_cards for each row execute function public.stamp_synced_at();

alter table public.punch_cards enable row level security;
create policy "own punch cards" on public.punch_cards for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: punch cards" on public.punch_cards as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.punch_cards from anon, authenticated;
grant select, insert, update, delete on public.punch_cards to authenticated;

create table public.warmups (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  routines jsonb not null default '[]'::jsonb check (public.warmup_routines_ok(routines)),
  done jsonb not null default '[]'::jsonb check (public.warmup_done_ok(done)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  constraint warmups_size check (octet_length(routines::text) + octet_length(done::text) <= 131072)
);

create trigger warmups_not_ahead before insert or update on public.warmups for each row execute function public.updated_not_ahead();
create trigger warmups_synced_at before insert or update on public.warmups for each row execute function public.stamp_synced_at();

alter table public.warmups enable row level security;
create policy "own warmups" on public.warmups for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: warmups" on public.warmups as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.warmups from anon, authenticated;
grant select, insert, update, delete on public.warmups to authenticated;
