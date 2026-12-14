-- Sweep 18, the one block kept as a known gap (LOG.md and ROADMAP.md, 2026-12-13): anonymous check_invite has no limit.
-- 3000 guesses in one go are all answered (invite codes are 48 bits, so this is only a cost issue, but nothing slows a
-- loop, and every call is a database read). Inside the database every visitor looks the same, so one limit for everyone
-- would let one stranger stop everyone's sign-ups; the limit belongs to Supabase's or Vercel's own rate limits, or to a
-- server function that sees the visitor's address. Until then this fails on purpose, and CI shows it as a warning only.
\set ON_ERROR_STOP 0

create function pg_temp.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', false);
  perform set_config('request.jwt.claims', '{"role":"anon"}', false);
end; $$;

select pg_temp.act_as_anon();
do $$ declare ans text; n integer := 0; begin
  for i in 1..3000 loop ans := public.check_invite('GUESS' || i, 'x@example.com'); n := n + 1; end loop;
  if n = 3000 then raise exception 'TEST FAILED: BUG: anonymous check_invite answered % guesses with no limit', n; end if;
end $$;
