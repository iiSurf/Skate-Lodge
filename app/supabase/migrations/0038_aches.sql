-- Aches and rest, kept in the account (the decided item in ROADMAP.md; the owner, 2026-12-12: "things like this need to
-- be in the database so that they are saved"; the plan in LOG.md). The phone keeps a copy for when there is no signal
-- (js/practice/aches.js, skatelodge.aches.v1).
--
-- One record an account, like the settings (0028) and your skates (0029): the sore spots noted and the rest days planned,
-- two lists the database checks item by item, exactly as the phone keeps them (cleanAches). The later change wins whole,
-- so a note removed or a rest day taken off on one phone is gone from the account at the next sync.
--
-- These are health details. Only the account's own skater can read or write the record, with two-step sign-in passed
-- and the account not paused (account_ready). No coach, friend, club or admin reads it, no function shows it to anyone
-- else, and nothing here feeds the streak, the rink map or any shared view. It is deleted with the account (user_id
-- cascades), and "Download everything" reads it (account.js). Fixed choices only: no typed text at all.

-- Up to 500 sore spots: exactly { date, spot, side }, a real day, a spot and a side from the menu.
create function public.aches_list_ok(a jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 500 then return false; end if;
  for x in select v from jsonb_array_elements(a) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['date', 'side', 'spot']
       or not public.skate_day_ok(x -> 'date')
       or jsonb_typeof(x -> 'spot') <> 'string' or (x ->> 'spot') not in ('ankle', 'foot', 'shin', 'knee', 'hip', 'back', 'other')
       or jsonb_typeof(x -> 'side') <> 'string' or (x ->> 'side') not in ('left', 'right', 'both') then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Up to 200 planned rest days: real days, each once.
create function public.aches_rest_ok(r jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if r is null or jsonb_typeof(r) <> 'array' or jsonb_array_length(r) > 200 then return false; end if;
  for x in select v from jsonb_array_elements(r) v loop
    if not public.skate_day_ok(x) then return false; end if;
  end loop;
  return (select count(distinct v #>> '{}') from jsonb_array_elements(r) v) = jsonb_array_length(r);
end;
$$;

create table public.aches (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  aches jsonb not null default '[]'::jsonb check (public.aches_list_ok(aches)),
  rest jsonb not null default '[]'::jsonb check (public.aches_rest_ok(rest)),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  constraint aches_size check (octet_length(aches::text) + octet_length(rest::text) <= 65536)
);

create trigger aches_not_ahead before insert or update on public.aches for each row execute function public.updated_not_ahead();
create trigger aches_synced_at before insert or update on public.aches for each row execute function public.stamp_synced_at();

alter table public.aches enable row level security;
create policy "own aches" on public.aches for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: aches" on public.aches as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.aches from anon, authenticated;
grant select, insert, update, delete on public.aches to authenticated;
