-- A journal for each program (the owner, 2026-12-06: "may be better to have a journal to ask the skater how it went and
-- could be a diary entry"; the drawing design/program-journal.html approved 2026-12-12, "Approve it"; the plan in LOG.md
-- the same day). It takes the place of keeping videos of run-throughs.
--
-- One page per program per day, the skater's own and nobody else's, under the programs' rules (0028): readable and
-- writable only by its own account, with two-step sign-in passed and the account not paused. No coach, friend, club or
-- admin reads a page, and no function with extra powers touches one. A page belongs to one of the account's own
-- programs (the foreign key includes the account), so deleting a program deletes its journal, and deleting the account
-- deletes everything.
--
-- What a page keeps: a face for the day (0 for none, 1 Hard to 5 Great), each element's mark (good, shaky or not today),
-- the skater's words, and a note to next time. The day, never the time or the rink. Words only: no pictures or video.
-- updated_at is the phone's time of the change: when one page is changed on two phones before either syncs, the later
-- change wins whole, as for programs.

-- Each element's mark, keyed by the element's id in its program (js/journal/model.js, cleanPage): at most 30 (a
-- program's most elements, js/program/plan.js).
create function public.journal_marks_ok(m jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select m is not null and jsonb_typeof(m) = 'object'
    and (select count(*) from jsonb_object_keys(m)) <= 30
    and not exists (
      select 1 from jsonb_each(m) e
      where e.key !~ '^[A-Za-z0-9-]{1,64}$' or jsonb_typeof(e.value) <> 'string' or (e.value #>> '{}') not in ('good', 'shaky', 'not')
    );
$$;

create table public.journal_pages (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  program_id text not null check (program_id ~ '^[A-Za-z0-9-]{1,64}$'),
  day date not null check (day between '2000-01-01' and '2100-01-01'),
  feel smallint not null default 0 check (feel between 0 and 5),
  marks jsonb not null default '{}'::jsonb check (public.journal_marks_ok(marks)),
  -- Line breaks are kept; other control characters are not.
  words text not null default '' check (char_length(words) <= 2000 and words !~ '[\x01-\x08\x0b-\x1f\x7f]'),
  next text not null default '' check (char_length(next) <= 120 and next !~ '[[:cntrl:]]'),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now(),
  primary key (user_id, program_id, day),
  foreign key (user_id, program_id) references public.programs (user_id, id) on delete cascade
);

-- 3,000 pages an account: years of a few programs. Changing a page already there is always fine. Counted with the
-- writer's own rights: the rules below already show them their own pages, and only those.
create function public.journal_under_the_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.journal_pages j where j.user_id = new.user_id and j.program_id = new.program_id and j.day = new.day) then
    return new;
  end if;
  if (select count(*) from public.journal_pages j where j.user_id = new.user_id) >= 3000 then
    raise exception 'This account has reached its limit of % here.', 3000 using errcode = '54000';
  end if;
  return new;
end;
$$;
create trigger journal_limit before insert on public.journal_pages for each row execute function public.journal_under_the_limit();
create trigger journal_not_ahead before insert or update on public.journal_pages for each row execute function public.updated_not_ahead();
create trigger journal_synced_at before insert or update on public.journal_pages for each row execute function public.stamp_synced_at();

alter table public.journal_pages enable row level security;
create policy "own journal" on public.journal_pages for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: journal" on public.journal_pages as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));

revoke all on public.journal_pages from anon, authenticated;
grant select, insert, update, delete on public.journal_pages to authenticated;

revoke execute on function public.journal_under_the_limit() from public, anon, authenticated;
-- The shape check has no extra powers and reads nothing: the table's check runs it as whoever writes the row.
