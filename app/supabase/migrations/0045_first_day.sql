-- The first-day setup (ROADMAP.md, Decided, "A first-day setup", the owner, 2026-12-13: "Approve both"; the plan in
-- LOG.md the same day). The setup itself writes only what its pages already write: Choose my ice (my_ice_choices,
-- 0028), your skates (skates, 0029) and tonight's plan (practice_plans). Those already go to the account, so the
-- owner's choice that rink picks are saved to the account like every other record (2026-12-13) holds without a change.
--
-- What is new is the setup's own record, so a new phone signed in to the same account doesn't offer the setup again or
-- bring back a card the skater put away:
--   seen     the setup was shown once (it is offered only to a skater with nothing set up, and only once);
--   not_now  "Not now" on Home's "One step left" card;
--   level    the level step 3 was last left on, remembered for next time (Practice starts there too). A key from the
--            skill lists, "<list id>/<level id>", like "lts-freeskate/pre-free-skate". A choice, never typed.
-- The phone's copy: js/firstday/model.js (skatelodge.firstday.v1), synced by account/records.js like the settings: one
-- small record an account, the later change wins whole.
--
-- Only the account's own skater reads or writes it, with two-step sign-in passed and the account not paused
-- (account_ready). No coach, friend, club or admin reads it, no function shows it to anyone else, and nothing here
-- feeds a shared view. Deleted with the account (user_id cascades); "Download everything" reads it (account.js).

create table public.first_day (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  seen boolean not null default false,
  not_now boolean not null default false,
  level text constraint first_day_level check (level ~ '^[a-z0-9-]{1,40}/[a-z0-9-]{1,40}$'),
  updated_at timestamptz not null check (updated_at between '2000-01-01' and '2100-01-01'),
  synced_at timestamptz not null default now()
);

create trigger first_day_not_ahead before insert or update on public.first_day for each row execute function public.updated_not_ahead();
create trigger first_day_synced_at before insert or update on public.first_day for each row execute function public.stamp_synced_at();

alter table public.first_day enable row level security;
create policy "own first day" on public.first_day for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ready: first day" on public.first_day as restrictive for all to authenticated using ((select public.account_ready())) with check ((select public.account_ready()));
revoke all on public.first_day from anon, authenticated;
grant select, insert, update, delete on public.first_day to authenticated;
