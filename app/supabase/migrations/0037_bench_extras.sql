-- The skate bench's last two parts (the decided item in ROADMAP.md: "when the boots were heat-moulded or punched out,
-- and notes on fit"; the plan in LOG.md, 2026-12-12): boot work and notes on fit, kept with the rest of your skates.
--
-- Two more lists on the same one-row-an-account record as 0029 (public.skates), so they follow its rules unchanged:
-- only the account's own skater reads or writes them, with two-step sign-in passed and the account not paused; no coach,
-- friend, club or admin reads them; they are deleted with the account (the row's user_id cascades); the later change
-- wins whole; and "Download everything" already reads the whole row (account.js). The row's existing lists refuse any
-- key they don't know, so these couldn't be kept in them.
--
-- Each list is checked item by item, exactly as the phone keeps it (js/skates/model.js, cleanWork and cleanNote), with a
-- limit a pair and in all, whatever the page sends. Typed text (who did it, a note) is the skater's own and is only ever
-- shown to them, as text.

-- Up to 60 pieces of boot work, at most 20 a pair, with different ids: heat-moulded or punched out, which boot, the
-- day, who did it (optional, 60 letters), and when it was added. bootId is the boots on the pair then, or empty.
create function public.skates_work_ok(w jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if w is null or jsonb_typeof(w) <> 'array' or jsonb_array_length(w) > 60 then return false; end if;
  for x in select v from jsonb_array_elements(w) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['at', 'bootId', 'day', 'id', 'kind', 'pairId', 'side', 'who']
       or not public.skate_id_ok(x -> 'id') or not public.skate_id_ok(x -> 'pairId')
       or not (x -> 'bootId' = '""'::jsonb or public.skate_id_ok(x -> 'bootId'))
       or jsonb_typeof(x -> 'kind') <> 'string' or (x ->> 'kind') not in ('heat', 'punch')
       or jsonb_typeof(x -> 'side') <> 'string' or (x ->> 'side') not in ('both', 'left', 'right')
       or not public.skate_day_ok(x -> 'day')
       or not public.skate_time_ok(x -> 'at')
       or not public.skate_text_ok(x -> 'who', 60) then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(w) v) = jsonb_array_length(w)
    and coalesce((select max(c) from (select count(*) c from jsonb_array_elements(w) v group by v ->> 'pairId') per), 0) <= 20;
end;
$$;

-- Up to 100 notes on fit, at most 30 a pair, with different ids: 1 to 280 letters, never only spaces, the day written
-- and when last changed.
create function public.skates_notes_ok(n jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  x jsonb;
begin
  if n is null or jsonb_typeof(n) <> 'array' or jsonb_array_length(n) > 100 then return false; end if;
  for x in select v from jsonb_array_elements(n) v loop
    if jsonb_typeof(x) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(x) k) is distinct from array['at', 'bootId', 'day', 'id', 'pairId', 'text']
       or not public.skate_id_ok(x -> 'id') or not public.skate_id_ok(x -> 'pairId')
       or not (x -> 'bootId' = '""'::jsonb or public.skate_id_ok(x -> 'bootId'))
       or not public.skate_day_ok(x -> 'day')
       or not public.skate_time_ok(x -> 'at')
       or not public.skate_text_ok(x -> 'text', 280)
       or btrim(x ->> 'text') = '' then
      return false;
    end if;
  end loop;
  return (select count(distinct v ->> 'id') from jsonb_array_elements(n) v) = jsonb_array_length(n)
    and coalesce((select max(c) from (select count(*) c from jsonb_array_elements(n) v group by v ->> 'pairId') per), 0) <= 30;
end;
$$;

alter table public.skates
  add column boot_work jsonb not null default '[]'::jsonb check (public.skates_work_ok(boot_work)),
  add column fit_notes jsonb not null default '[]'::jsonb check (public.skates_notes_ok(fit_notes)),
  add constraint skates_bench_size check (octet_length(boot_work::text) + octet_length(fit_notes::text) <= 163840);
