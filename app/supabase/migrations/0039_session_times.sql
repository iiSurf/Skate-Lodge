-- Session history (the owner, 2026-12-12: "we want a page of finished session history with all of the stats"; start
-- and end times: "Yes, save them"; a session keeps everything recorded in it, journal entries included; the drawing
-- design/session-history.html approved 2026-12-13; the plan in LOG.md the same day).
--
-- 1. A timed session keeps when it started and when it ended. Before this, the moment New ice session was tapped stayed
--    on the phone (0029's choice, by the agent); the owner chose to keep it. These times say when a skater was at a rink,
--    so they are the skater's own and nobody else's: they live in the skater's own practice_sessions rows, under the
--    rules already there (own rows only, two-step sign-in passed, the account not paused). No coach, friend, club or
--    admin reads them. coach_view (0022) names the columns it reads and never these; no function with extra powers
--    returns them; nothing here feeds the rink map, the passport or any shared view. Both or neither, the end after the
--    start and at most 600 minutes later (the longest session the log keeps), in the years 2000 to 2100.
-- 2. A sore spot may say which session it was noted after: an optional "session" in each item of aches (0038).
-- 3. A journal page may say which session it belongs to: session_id, only ever one of the writer's own sessions. One
--    that isn't theirs (or isn't in the account yet) is dropped to none, never refused, so a page is always kept; and
--    deleting the session sets it back to none.
-- Every rule from before stays. Nothing new is granted.

-- ---------- 1. start and end times ----------

alter table public.practice_sessions
  add column started_at timestamptz,
  add column ended_at timestamptz,
  add constraint practice_sessions_times check (
    (started_at is null and ended_at is null)
    or (started_at is not null and ended_at is not null
        and started_at >= '2000-01-01' and ended_at <= '2100-01-01'
        and ended_at > started_at
        and ended_at <= started_at + interval '600 minutes')
  );

-- ---------- 2. a sore spot's session ----------

-- Up to 500 sore spots: exactly { date, spot, side } or { date, session, side, spot }, a real day, a spot and a side
-- from the menu, and the session's id in the phone's own letters (js/practice/aches.js).
create or replace function public.aches_list_ok(a jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
  keys text[];
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 500 then return false; end if;
  for x in select v from jsonb_array_elements(a) v loop
    if jsonb_typeof(x) <> 'object' then return false; end if;
    keys := (select array_agg(k order by k) from jsonb_object_keys(x) k);
    if keys is distinct from array['date', 'side', 'spot'] and keys is distinct from array['date', 'session', 'side', 'spot'] then
      return false;
    end if;
    if not public.skate_day_ok(x -> 'date')
       or jsonb_typeof(x -> 'spot') <> 'string' or (x ->> 'spot') not in ('ankle', 'foot', 'shin', 'knee', 'hip', 'back', 'other')
       or jsonb_typeof(x -> 'side') <> 'string' or (x ->> 'side') not in ('left', 'right', 'both') then
      return false;
    end if;
    if x ? 'session' and (jsonb_typeof(x -> 'session') <> 'string' or (x ->> 'session') !~ '^[A-Za-z0-9_.:-]{1,80}$') then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- ---------- 3. a journal page's session ----------

alter table public.journal_pages
  add column session_id text check (session_id ~ '^[A-Za-z0-9_.:-]{1,80}$'),
  add constraint journal_pages_session foreign key (user_id, session_id)
    references public.practice_sessions (user_id, id) on delete set null (session_id);

-- One of the writer's own sessions, or none. Run with the writer's own rights: the rules on practice_sessions show them
-- their own rows only, and the account is named as well.
create function public.journal_own_session()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.session_id is not null and not exists (
    select 1 from public.practice_sessions s where s.user_id = new.user_id and s.id = new.session_id
  ) then
    new.session_id := null;
  end if;
  return new;
end;
$$;
create trigger journal_own_session before insert or update on public.journal_pages for each row execute function public.journal_own_session();
revoke execute on function public.journal_own_session() from public, anon, authenticated;
