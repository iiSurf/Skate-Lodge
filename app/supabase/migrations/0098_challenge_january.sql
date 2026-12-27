-- The club challenge starts on Monday, January 11, 2027 (the owner, 2026-12-27; it was December 28). Run after 0097. Safe before or after the new
-- pages (the old ones show the bunny for January 11 instead of the teddy bear), and safe to run twice. Until then Home and Club say when it starts, as they already do.
--
-- What could a stranger do with this? Nothing: only the first week moves, and nobody but the database may ask for it.
create or replace function public.challenge_from()
returns date language sql immutable set search_path = '' as $$ select date '2027-01-11' $$;

-- Any week that began counting before that, if this is run after December 28, with what was given for it. XP and practice are never touched.
delete from public.toys_won where week < public.challenge_from();
delete from public.club_weeks where week < public.challenge_from();
update public.profiles set holding = null where holding < public.challenge_from();
update public.profiles set miss_seen = null where miss_seen < public.challenge_from();
