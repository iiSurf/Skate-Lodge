-- How many people use Skate Lodge (the owner, 2026-12-22). Paste into the REAL project's SQL Editor and press Run.
-- It only reads, and it only counts: no names, emails or ages.
--
-- "Used" means signed in and opened: Supabase renews a signed-in phone's sign-in about once an hour while the app is
-- open, and keeps when. So "now" means within the last hour. Not counted: visitors with no account, and
-- anyone whose only use was before signing out (signing out removes that record), so the true number can be higher.
with seen as (
  select u.id, u.created_at as joined,
    greatest(u.last_sign_in_at, max(s.created_at), max(s.refreshed_at at time zone 'utc')) as last_used
  from auth.users u left join auth.sessions s on s.user_id = u.id
  group by u.id
)
select t.what, t.people from (values
  (1, 'Using it now (in the last hour)', (select count(*) from seen where last_used > now() - interval '1 hour')),
  (2, 'Used it in the last day', (select count(*) from seen where last_used > now() - interval '1 day')),
  (3, 'Used it in the last week', (select count(*) from seen where last_used > now() - interval '7 days')),
  (4, 'New accounts in the last week', (select count(*) from seen where joined > now() - interval '7 days')),
  (5, 'All accounts there are now (deleted ones aren''t counted)', (select count(*) from seen)),
  (6, 'Of those, finished signing up (has a username)', (select count(*) from public.profiles))
) as t(n, what, people)
order by t.n;
